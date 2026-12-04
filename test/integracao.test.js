import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

// Opcional: usa um banco descartável próprio, sem acessar o banco do .env.
test('fluxos HTTP e persistência no MongoDB', { skip: !process.env.IFCINE_TEST_MONGODB_URI, timeout: 60000 }, async (t) => {
    const uri = new URL(process.env.IFCINE_TEST_MONGODB_URI);
    uri.pathname = '/ifcine_test_' + randomUUID().replaceAll('-', '');
    process.env.MONGODB_URI = uri.toString();
    process.env.NODE_ENV = 'test';
    Object.assign(process.env, { GMAIL_CLIENT_ID: 'teste', GMAIL_CLIENT_SECRET: 'teste', GMAIL_REFRESH_TOKEN: 'teste', GMAIL_USER: 'ifcine@example.test', APP_URL: 'http://localhost:3001' });
    const fetchOriginal = globalThis.fetch;
    let tokenEmail, totalEmails = 0, totalAvisos = 0;
    globalThis.fetch = async (url, opcoes) => {
        if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'teste' });
        if (url === 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send') {
            const mime = Buffer.from(JSON.parse(opcoes.body).raw, 'base64url').toString();
            const parte = mime.match(/Content-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)\r\n--IFCine-/);
            const texto = Buffer.from(parte[1], 'base64').toString();
            const codigo = texto.match(/\b\d{6}\b/);
            if (codigo) { tokenEmail = codigo[0]; totalEmails++; } else totalAvisos++;
            return Response.json({ id: 'teste' });
        }
        return fetchOriginal(url, opcoes);
    };
    t.after(() => { globalThis.fetch = fetchOriginal; });

    const { default: app } = await import('../index.js');
    const { default: mongoose } = await import('../config/conexao.js');
    const { default: Filme } = await import('../models/filme.js');
    const { default: Usuario } = await import('../models/usuario.js');
    const { default: Avaliacao } = await import('../models/avaliacao.js');
    const { default: Edicao } = await import('../models/edicaoGincana.js');
    const { default: bcrypt } = await import('bcryptjs');
    const { resumirAvaliacoes } = await import('../utils/avaliacoes.js');
    await Promise.all([Filme.init(), Usuario.init(), Avaliacao.init(), Edicao.init()]);
    const servidor = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => servidor.once('listening', resolve));
    const base = `http://127.0.0.1:${servidor.address().port}`;
    t.after(async () => {
        await new Promise((resolve) => servidor.close(resolve));
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    });

    function cliente() {
        let cookie = '';
        const requisitar = async (caminho, dados, arquivo) => {
            const opcoes = { redirect: 'manual', headers: { cookie } };
            if (dados) {
                opcoes.method = 'POST';
                if (dados instanceof FormData) {
                    opcoes.body = dados;
                } else if (arquivo) {
                    const form = new FormData();
                    for (const [nome, valor] of Object.entries(dados)) form.set(nome, String(valor));
                    form.set('capa', new Blob([arquivo.buffer], { type: arquivo.tipo }), arquivo.nome);
                    opcoes.body = form;
                } else {
                    opcoes.body = new URLSearchParams(dados);
                }
            }
            const resposta = await fetch(base + caminho, opcoes);
            const novaSessao = resposta.headers.getSetCookie().find((item) => item.startsWith('ifcine.sid='));
            if (novaSessao) cookie = novaSessao.split(';')[0];
            return { status: resposta.status, local: resposta.headers.get('location'), html: await resposta.text() };
        };
        return async (caminho, dados, arquivo) => {
            if (dados && ['/login','/adm/login','/cadastro','/verificar-email','/reenviar-email','/recuperar-senha','/recuperar-senha/codigo','/redefinir-senha'].includes(caminho)) {
                let pagina = await requisitar(caminho);
                for (let i = 0; pagina.local && i < 3; i++) pagina = await requisitar(pagina.local);
                const token = pagina.html.match(/name="csrfAuth" value="([a-f0-9]{64})"/)?.[1];
                dados = { ...dados, csrfAuth: token || '' };
            }
            return requisitar(caminho, dados, arquivo);
        };
    }

    const visitante = cliente();
    const aluno = cliente();
    const admin = cliente();
    const ano = new Date().getFullYear();
    const senha = randomUUID();
    const administrador = await Usuario.create({ nome: 'Admin Teste', email: 'admin@example.test', senha: await bcrypt.hash(senha, 4), tipo: 'admin' });
    const baseFilme = { titulo: 'Aurora', sinopse: 'Uma produção acadêmica usada somente nos testes.', genero: 'Drama', ano: String(ano), minutos: '4', segundos: '47', link: 'https://example.com/curta', ativo: 'on' };
    let principal, segundo, terceiro, inativo, semNotas, alunoCadastrado, edicao;

    await t.test('cadastro, login, sessão, perfil e proteção administrativa', async () => {
        let resposta = await aluno('/cadastro', { nome: 'Aluno Teste', email: 'aluno@example.test', senha, confirmarSenha: senha });
        assert.equal(resposta.local, '/verificar-email');
        assert.equal(totalEmails, 1);
        const primeiroToken = tokenEmail;
        assert.equal((await aluno('/login', { email: 'aluno@example.test', senha })).local, '/verificar-email');
        assert.equal((await aluno('/verificar-email')).status, 200);
        assert.equal((await Usuario.findOne({ email: 'aluno@example.test' })).emailVerificado, false);
        const errado = primeiroToken === '111111' ? '222222' : '111111';
        for (let i = 0; i < 5; i++) assert.equal((await aluno('/verificar-email', { codigo: errado })).status, 400);
        assert.equal((await aluno('/verificar-email', { codigo: primeiroToken })).status, 400);
        await aluno('/reenviar-email', {});
        assert.equal(totalEmails, 1);
        await Usuario.updateOne({ email: 'aluno@example.test' }, { $set: { 'codigoEmail.expira': new Date(0), 'codigoEmail.enviado': new Date(0) } });
        assert.equal((await aluno('/verificar-email', { codigo: primeiroToken })).status, 400);
        await aluno('/reenviar-email', {});
        assert.equal(totalEmails, 2);
        assert.equal((await aluno('/verificar-email', { codigo: tokenEmail })).local, '/login');
        assert.equal((await aluno('/verificar-email', { codigo: tokenEmail })).local, '/reenviar-email');
        resposta = await aluno('/login', { email: 'aluno@example.test', senha });
        assert.equal(resposta.local, '/');
        alunoCadastrado = await Usuario.findOne({ email: 'aluno@example.test' });
        assert.equal((await aluno('/perfil')).status, 200);
        for (const rota of ['/adm/gincana/lst', '/adm/gincana/add', '/adm/gincana/filmes?ano=' + ano, '/adm/gincana/edt/507f1f77bcf86cd799439011']) {
            assert.equal((await visitante(rota)).local, '/adm/login');
            assert.equal((await aluno(rota)).local, '/');
        }
        for (const rota of ['/adm/gincana/add', '/adm/gincana/edt/507f1f77bcf86cd799439011', '/adm/gincana/del/507f1f77bcf86cd799439011']) {
            assert.equal((await visitante(rota, { ano })).local, '/adm/login');
            assert.equal((await aluno(rota, { ano })).local, '/');
        }
        assert.equal((await admin('/adm/login', { email: administrador.email, senha })).local, '/adm');
    });

    await t.test('recuperação, validade, tentativas, consumo único e revogação de sessão', async () => {
        const recuperador = cliente(), desconhecido = cliente();
        const email = 'aluno@example.test';
        const anteriores = totalEmails;
        const inexistente = await desconhecido('/recuperar-senha', { email: 'ausente@example.test' });
        assert.equal(inexistente.local, '/recuperar-senha/codigo');
        assert.equal(totalEmails, anteriores);
        assert.equal((await recuperador('/recuperar-senha', { email })).local, inexistente.local);
        assert.equal(totalEmails, anteriores + 1);
        const codigo = tokenEmail, errado = codigo === '111111' ? '222222' : '111111';
        await recuperador('/recuperar-senha', {});
        assert.equal(totalEmails, anteriores + 1);
        for (let i = 0; i < 5; i++) assert.equal((await recuperador('/recuperar-senha/codigo', { codigo: errado })).status, 400);
        assert.equal((await recuperador('/recuperar-senha/codigo', { codigo })).status, 400);
        await Usuario.updateOne({ email }, { $set: { 'codigoRecuperacao.expira': new Date(0), 'codigoRecuperacao.enviado': new Date(0), recuperacaoEnviadaEm: new Date(0) } });
        assert.equal((await recuperador('/recuperar-senha/codigo', { codigo })).status, 400);
        await recuperador('/recuperar-senha', {});
        assert.equal(totalEmails, anteriores + 2);
        assert.equal((await recuperador('/recuperar-senha/codigo', { codigo: tokenEmail })).local, '/redefinir-senha');
        assert.equal((await recuperador('/recuperar-senha/codigo', { codigo: tokenEmail })).status, 400);
        assert.equal((await recuperador('/redefinir-senha', { senha: 'novaSenha123', confirmarSenha: 'outra' })).status, 400);
        assert.equal((await recuperador('/redefinir-senha', { senha: 'novaSenha123', confirmarSenha: 'novaSenha123' })).local, '/senha-alterada');
        assert.equal(totalAvisos, 1);
        assert.equal((await recuperador('/senha-alterada')).status, 200);
        assert.equal((await recuperador('/redefinir-senha', { senha, confirmarSenha: senha })).local, '/recuperar-senha');
        assert.equal((await aluno('/perfil')).local, '/login');
        assert.equal((await aluno('/login', { email, senha })).status, 401);
        assert.equal((await aluno('/login', { email, senha: 'novaSenha123' })).local, '/');
        const pagina = await aluno('/perfil/editar');
        const csrfPerfil = pagina.html.match(/name="csrfPerfil" value="([a-f0-9]{64})"/)[1];
        await aluno('/perfil/senha', { csrfPerfil, senhaAtual: 'novaSenha123', novaSenha: senha, confirmarSenha: senha });
        assert.ok(await bcrypt.compare(senha, (await Usuario.findOne({ email }).select('+senha')).senha));
        assert.equal((await admin('/adm')).status, 200);
    });

    await t.test('upload, duração exata e rejeição dos limites inválidos', async () => {
        const capa = { buffer: await readFile(new URL('../public/img/logo-principal.jpg', import.meta.url)), tipo: 'image/jpeg', nome: 'capa.jpeg' };
        assert.equal((await admin('/adm/filme/add', baseFilme, capa)).local, '/adm/filme/lst');
        principal = await Filme.findOne({ titulo: 'Aurora' });
        assert.equal(principal.duracaoSegundos, 287);
        assert.equal(principal.capaTipo, 'image/jpeg');
        assert.ok(principal.capa.equals(capa.buffer));
        for (const alteracao of [{ minutos: '5', segundos: '1' }, { minutos: '0', segundos: '0' }, { segundos: '60' }, { minutos: '-1' }, { segundos: '1.5' }, { ano: String(ano + 1) }]) {
            assert.equal((await admin('/adm/filme/add', { ...baseFilme, ...alteracao })).status, 400);
        }
        assert.equal(await Filme.countDocuments(), 1);
        await admin('/adm/filme/add', { ...baseFilme, titulo: 'Sem notas', capaExterna: 'https://example.com/nao-permitida.jpg', capaUrl: 'https://example.com/nao-permitida.jpg' });
        semNotas = await Filme.findOne({ titulo: 'Sem notas' });
        assert.equal(semNotas.capaSrc, null);
        assert.equal(semNotas.capaExterna, undefined);
        const invalida = { buffer: Buffer.from('arquivo de texto'), tipo: 'image/jpeg', nome: 'falsa.jpg' };
        await admin('/adm/filme/add', { ...baseFilme, titulo: 'Imagem inválida' }, invalida);
        await admin('/adm/filme/add', { ...baseFilme, titulo: 'Imagem inválida' }, { ...invalida, nome: 'arquivo.svg', tipo: 'image/svg+xml' });
        await admin('/adm/filme/add', { ...baseFilme, titulo: 'Imagem inválida' }, { ...capa, buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
        assert.equal(await Filme.countDocuments({ titulo: 'Imagem inválida' }), 0);
        const alteracao = await admin(`/adm/filme/edt/${principal.id}`, { ...baseFilme, minutos: '3', segundos: '15', capaExterna: 'https://example.com/troca.jpg' });
        assert.equal(alteracao.local, '/adm/filme/lst');
        principal = await Filme.findById(principal.id);
        assert.equal(principal.duracaoSegundos, 195);
        assert.ok(principal.capa.equals(capa.buffer));
        assert.equal(principal.capaExterna, undefined);
    });

    await t.test('perfil personalizado, fotos, privacidade, lista e senha', async () => {
        const pagina = await aluno('/perfil/editar');
        assert.equal(pagina.status, 200);
        const csrfPerfil = pagina.html.match(/name="csrfPerfil" value="([a-f0-9]{64})"/)[1];
        const dados = { csrfPerfil, nome: 'Aluno Teste', apelido: 'alunocine', bio: 'Cinema e histórias.', generos: 'Drama', favoritos: principal.id, privacidade: 'privado' };
        assert.equal((await aluno('/perfil/editar', { ...dados, csrfPerfil: 'invalido' })).status, 403);
        assert.equal((await visitante('/perfil/editar')).local, '/login');
        const form = new FormData();
        for (const [chave, valor] of Object.entries(dados)) form.set(chave, valor);
        const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR9sAAAAASUVORK5CYII=', 'base64');
        form.set('fotoPerfil', new Blob([png], { type: 'image/png' }), 'avatar.png');
        form.set('fotoCapa', new Blob([png], { type: 'image/png' }), 'capa.png');
        assert.equal((await aluno('/perfil/editar', form)).local, '/perfil');
        let perfil = await Usuario.findById(alunoCadastrado.id).select('+fotoPerfil +fotoCapa');
        assert.equal(perfil.apelido, 'alunocine');
        assert.equal(perfil.emailVerificado, true);
        assert.equal(perfil.favoritos[0].toString(), principal.id);
        assert.ok(perfil.fotoPerfil.equals(png));
        assert.ok(perfil.fotoCapa.equals(png));
        assert.equal((await visitante('/u/alunocine')).status, 404);
        const foto = `/perfil/imagem/${alunoCadastrado.id}/avatar`;
        assert.equal((await visitante(foto)).status, 404);
        assert.equal((await aluno(foto)).status, 200);
        assert.equal((await aluno('/perfil/editar', { ...dados, privacidade: 'publico' })).local, '/perfil');
        let publico = await visitante('/u/alunocine');
        assert.equal(publico.status, 200);
        assert.match(publico.html, /Cinema e histórias/);
        assert.doesNotMatch(publico.html, /aluno@example.test/);
        assert.equal((await visitante(foto)).status, 200);
        await aluno(`/perfil/lista/${principal.id}`, { csrfPerfil, acao: 'adicionar' });
        await aluno(`/perfil/lista/${principal.id}`, { csrfPerfil, acao: 'adicionar' });
        perfil = await Usuario.findById(alunoCadastrado.id);
        assert.equal(perfil.listaInteresses.length, 1);
        assert.match((await aluno('/perfil')).html, /Quero assistir/);
        assert.match((await aluno(`/filmes/${principal.id}`)).html, /Remover da lista/);
        publico = await visitante('/u/alunocine');
        assert.doesNotMatch(publico.html, /Quero assistir/);
        await aluno(`/perfil/lista/${principal.id}`, { csrfPerfil, acao: 'remover' });
        assert.equal((await Usuario.findById(alunoCadastrado.id)).listaInteresses.length, 0);
        await aluno('/perfil/editar', { ...dados, removerfotoPerfil: '1', removerfotoCapa: '1' });
        assert.equal((await visitante('/u/alunocine')).status, 404);
        assert.equal((await aluno(foto)).status, 404);
        await aluno('/perfil/senha', { csrfPerfil, senhaAtual: 'errada', novaSenha: 'senha-nova', confirmarSenha: 'senha-nova' });
        assert.ok(await bcrypt.compare(senha, (await Usuario.findById(alunoCadastrado.id).select('+senha')).senha));
        await aluno('/perfil/senha', { csrfPerfil, senhaAtual: senha, novaSenha: 'senha-nova', confirmarSenha: 'senha-nova' });
        assert.ok(await bcrypt.compare('senha-nova', (await Usuario.findById(alunoCadastrado.id).select('+senha')).senha));
        await aluno('/perfil/senha', { csrfPerfil, senhaAtual: 'senha-nova', novaSenha: senha, confirmarSenha: senha });
    });

    await t.test('filme antigo mantém capa e converte minutos na edição; substituição por arquivo', async () => {
        const legado = await Filme.collection.insertOne({ titulo: 'Legado', sinopse: baseFilme.sinopse, genero: 'Drama', ano: ano - 1, duracao: 4, link: baseFilme.link, ativo: true, capaExterna: 'https://example.com/legado.jpg' });
        let resposta = await admin(`/adm/filme/edt/${legado.insertedId}`);
        assert.match(resposta.html, /id="minutos"[^>]+value="4"/);
        assert.match(resposta.html, /https:\/\/example.com\/legado.jpg/);
        resposta = await admin(`/adm/filme/edt/${legado.insertedId}`, { ...baseFilme, titulo: 'Legado', minutos: '4', segundos: '0' });
        assert.equal(resposta.local, '/adm/filme/lst');
        let filme = await Filme.findById(legado.insertedId);
        assert.equal(filme.duracaoSegundos, 240);
        assert.equal(filme.duracao, undefined);
        assert.equal(filme.capaSrc, 'https://example.com/legado.jpg');
        const png = { buffer: await readFile(new URL('../public/img/logo-cabecalho.png', import.meta.url)), tipo: 'image/png', nome: 'nova.PNG' };
        await admin(`/adm/filme/edt/${filme.id}`, { ...baseFilme, titulo: 'Legado', minutos: '5', segundos: '0' }, png);
        filme = await Filme.findById(filme.id);
        assert.equal(filme.capaTipo, 'image/png');
        assert.equal(filme.capaExterna, undefined);
        assert.equal(filme.duracaoSegundos, 300);
        assert.ok(filme.capa.equals(png.buffer));
        segundo = filme;
        await admin('/adm/filme/add', { ...baseFilme, titulo: 'Caminhos', ano: String(ano - 1), genero: 'Comédia' });
        terceiro = await Filme.findOne({ titulo: 'Caminhos' });
        await admin('/adm/filme/add', { ...baseFilme, titulo: 'Inativo', ativo: '' });
        inativo = await Filme.findOne({ titulo: 'Inativo' });
    });

    await t.test('catálogo combina título, gênero e ano e conserva duração e botão Assistir', async () => {
        let resposta = await visitante(`/?busca=Caminhos&genero=Com%C3%A9dia&ano=${ano - 1}`);
        assert.equal(resposta.status, 200);
        assert.match(resposta.html, /Filmes em cartaz/);
        assert.doesNotMatch(resposta.html, /filmes? encontrados?/);
        assert.match(resposta.html, /4min47s/);
        resposta = await visitante(`/?busca=Caminhos&ano=${ano}`);
        assert.match(resposta.html, /Nenhum filme encontrado/);
        resposta = await visitante(`/filmes/${principal.id}`);
        assert.match(resposta.html, /3min15s/);
        assert.match(resposta.html, /href="https:\/\/example.com\/curta"/);
        assert.equal((await visitante(`/filmes/${inativo.id}`)).status, 404);
    });

    await t.test('avaliações, resenhas, média, desempate, moderação e filmes sem notas', async () => {
        assert.match((await visitante('/destaques')).html, /O ranking começa com a primeira avaliação/);
        await Usuario.updateOne({_id:alunoCadastrado._id},{$set:{privacidade:'publico'}});
        const caminho = `/filmes/${principal.id}/avaliar`;
        assert.equal((await visitante(caminho, { nota: '5' })).local, '/login');
        let bloqueio = await aluno(caminho, { nota: '2.5', comentario: 'M3RD@ <script>alert(1)</script>' });
        assert.equal(bloqueio.status, 422);
        assert.match(bloqueio.html, /termos inadequados/);
        assert.match(bloqueio.html, /M3RD@ &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
        assert.match(bloqueio.html, /name="nota" value="2.5"[^>]*checked/);
        assert.equal(await Avaliacao.countDocuments({ filme: principal._id }), 0);
        assert.doesNotMatch((await visitante(`/filmes/${principal.id}`)).html, /M3RD@/);
        await aluno(caminho, { nota: '5', comentario: 'Resenha de teste.' });
        bloqueio = await aluno(caminho, { nota: '1', comentario: 'p.u.t.a' });
        assert.equal(bloqueio.status, 422);
        assert.match(bloqueio.html, /p\.u\.t\.a/);
        assert.equal((await Avaliacao.findOne({ filme: principal._id })).comentario, 'Resenha de teste.');
        assert.equal((await Avaliacao.findOne({ filme: principal._id })).nota, 5);
        assert.doesNotMatch((await visitante(`/filmes/${principal.id}`)).html, /p\.u\.t\.a/);

        assert.equal(await Avaliacao.countDocuments({ filme: principal._id }), 1);
        assert.match((await visitante(`/filmes/${principal.id}`)).html, /Resenha de teste/);
        await aluno(caminho, { nota: '4.5', comentario: 'Resenha atualizada.' });
        await aluno(caminho, { nota: '4.7' });
        assert.equal(await Avaliacao.countDocuments({ filme: principal._id }), 1);
        assert.equal((await Avaliacao.findOne({ filme: principal._id })).nota, 4.5);
        assert.match((await visitante(`/filmes/${principal.id}`)).html, /4,5 de 5 estrelas/);
        await aluno(caminho, { nota: '4', comentario: 'Resenha atualizada.' });
        let html = (await visitante('/destaques')).html;
        assert.equal((html.match(/data-posicao=/g) || []).length, 1);
        await Avaliacao.create([
            { usuario: administrador._id, filme: principal._id, nota: 5 },
            { usuario: administrador._id, filme: segundo._id, nota: 5 },
            { usuario: alunoCadastrado._id, filme: segundo._id, nota: 5 },
            { usuario: administrador._id, filme: terceiro._id, nota: 5 },
            { usuario: administrador._id, filme: inativo._id, nota: 5 }
        ]);
        html = (await visitante('/destaques')).html;
        const podio = html.split('<section id="gincana"')[0];
        assert.ok(podio.indexOf(`href="/filmes/${segundo.id}"`) < podio.indexOf(`href="/filmes/${terceiro.id}"`));
        assert.ok(podio.indexOf(`href="/filmes/${terceiro.id}"`) < podio.indexOf(`href="/filmes/${principal.id}"`));
        assert.match(podio, /4,5 \/ 5/);
        assert.match(podio, /2 avaliações/);
        assert.doesNotMatch(podio, /Sem notas|Inativo/);
        const nota = await Avaliacao.findOne({ filme: terceiro._id });
        await admin(`/adm/avaliacao/ativo/${nota.id}`, {});
        assert.doesNotMatch((await visitante('/destaques')).html, /Caminhos/);
        await admin(`/adm/avaliacao/ativo/${nota.id}`, {});
    });

    await t.test('média preserva casas decimais e atualizações mantêm um único registro', async () => {
        const terceiroUsuario = await Usuario.create({ nome: 'Terceiro Teste', email: 'terceiro@example.test', senha: await bcrypt.hash(senha, 4) });
        await Avaliacao.create([
            { usuario: administrador._id, filme: semNotas._id, nota: 4.5 },
            { usuario: alunoCadastrado._id, filme: semNotas._id, nota: 5 },
            { usuario: terceiroUsuario._id, filme: semNotas._id, nota: 4 }
        ]);
        let resumo = (await resumirAvaliacoes([semNotas._id]))[0];
        assert.equal(resumo.media, 4.5);
        assert.equal(resumo.quantidade, 3);
        await aluno(`/filmes/${semNotas.id}/avaliar`, { nota: '3.5' });
        resumo = (await resumirAvaliacoes([semNotas._id]))[0];
        assert.equal(resumo.media, 4);
        assert.equal(resumo.quantidade, 3);
        assert.equal(await Avaliacao.countDocuments({ usuario: alunoCadastrado._id, filme: semNotas._id, duplicadaDe: null }), 1);
        await assert.rejects(Avaliacao.create({ usuario: alunoCadastrado._id, filme: semNotas._id, nota: 5 }), (erro) => erro.code === 11000);
    });

    await t.test('edições exigem três referências válidas e ano único, inclusive no índice MongoDB', async () => {
        const lista = JSON.parse((await admin(`/adm/gincana/filmes?ano=${ano}`)).html).filmes;
        assert.ok(lista.every((filme) => filme.ano === ano));
        assert.ok(!lista.some((filme) => filme.id === terceiro.id));
        const dados = { ano: String(ano), primeiro: principal.id, segundo: segundo.id, terceiro: terceiro.id };
        for (const alteracao of [{ ano: '' }, { ano: String(ano + 1) }, { primeiro: '' }, { terceiro: principal.id }, { segundo: '507f1f77bcf86cd799439099' }, { segundo: 'inválido' }]) {
            assert.equal((await admin('/adm/gincana/add', { ...dados, ...alteracao })).status, 400);
        }
        assert.equal((await admin('/adm/gincana/add', dados)).status, 400);
        await admin(`/adm/filme/edt/${terceiro.id}`, { ...baseFilme, titulo: 'Caminhos', ano: String(ano) });
        assert.equal(await Edicao.countDocuments(), 0);
        assert.equal((await admin('/adm/gincana/add', dados)).local, '/adm/gincana/lst');
        edicao = await Edicao.findOne({ ano });
        assert.equal((await admin('/adm/gincana/add', dados)).status, 400);
        await assert.rejects(Edicao.create(dados), (erro) => erro.code === 11000);
        assert.equal(await Edicao.countDocuments(), 1);
        assert.match((await admin('/adm/gincana/lst')).html, /Aurora/);
        assert.match((await admin(`/adm/gincana/edt/${edicao.id}`)).html, new RegExp(`value="${principal.id}" selected`));
        let html = (await visitante(`/destaques?ano=${ano}`)).html;
        assert.equal((html.split('<section id="gincana"')[1].match(/data-posicao=/g) || []).length, 3);
        const filmesAnteriores = await Filme.create([1, 2, 3].map((numero) => ({
            titulo: 'Anterior ' + numero, sinopse: baseFilme.sinopse, genero: 'Drama', ano: ano - 1,
            duracaoSegundos: 287, link: baseFilme.link
        })));
        await admin('/adm/gincana/add', { ano: String(ano - 1), primeiro: filmesAnteriores[0].id, segundo: filmesAnteriores[1].id, terceiro: filmesAnteriores[2].id });
        assert.equal((await admin(`/adm/gincana/edt/${edicao.id}`, { ...dados, ano: String(ano - 1) })).status, 400);
        assert.equal((await admin(`/adm/gincana/edt/${edicao.id}`, { ...dados, primeiro: segundo.id, segundo: principal.id })).status, 302);
        html = (await visitante(`/destaques?ano=${ano - 1}`)).html.split('<section id="gincana"')[1];
        assert.ok(html.indexOf(`href="/filmes/${filmesAnteriores[0].id}"`) < html.indexOf(`href="/filmes/${filmesAnteriores[1].id}"`));
        assert.doesNotMatch(html, new RegExp(`href="/filmes/${principal.id}"`));
        assert.match((await visitante(`/destaques?ano=${ano - 2}`)).html, /Nenhuma edição encontrada/);
    });

    await t.test('protege filmes premiados; desativação não quebra o pódio; edição pode ser excluída', async () => {
        await admin(`/adm/filme/del/${principal.id}`, {});
        assert.ok(await Filme.exists({ _id: principal._id }));
        assert.equal(await Avaliacao.countDocuments({ filme: principal._id }), 2);
        await admin(`/adm/filme/ativo/${principal.id}`, {});
        assert.match((await visitante('/destaques')).html, /Filme indisponível/);
        await admin(`/adm/filme/ativo/${principal.id}`, {});
        assert.equal((await admin(`/adm/gincana/del/${edicao.id}`, {})).local, '/adm/gincana/lst');
        assert.equal(await Edicao.countDocuments({ _id: edicao._id }), 0);
        assert.ok(await Filme.exists({ _id: principal._id }));
        await admin(`/adm/filme/del/${semNotas.id}`, {});
        assert.equal(await Filme.countDocuments({ _id: semNotas._id }), 0);
        assert.equal((await aluno('/logout', {})).local, '/');
        assert.equal((await aluno('/perfil')).local, '/login');
    });

    await t.test('duplicatas antigas são preservadas e não afetam médias ou o índice novo', async () => {
        const { prepararAvaliacoes } = await import('../config/avaliacoes.js');
        // Exclusivamente neste banco temporário criado pelo teste.
        await Avaliacao.collection.dropIndex('usuario_filme_unico');
        const antigo = await Avaliacao.collection.insertOne({ usuario: alunoCadastrado._id, filme: principal._id, nota: 5, comentario: 'Comentário legado preservado.', ativo: true, createdAt: new Date(0), updatedAt: new Date(0) });
        const resumoAntes = (await resumirAvaliacoes([principal._id]))[0];
        assert.equal(resumoAntes.quantidade, 2);
        assert.equal(resumoAntes.media, 4.5);
        const totalAntes = await Avaliacao.countDocuments();
        const preparo = await prepararAvaliacoes();
        assert.equal(preparo.preservadas, 1);
        assert.equal(await Avaliacao.countDocuments(), totalAntes);
        const preservado = await Avaliacao.findById(antigo.insertedId);
        assert.ok(preservado.duplicadaDe);
        assert.equal(preservado.comentario, 'Comentário legado preservado.');
        assert.equal((await resumirAvaliacoes([principal._id]))[0].media, 4.5);
        assert.equal((await prepararAvaliacoes()).preservadas, 0);
        await assert.rejects(Avaliacao.create({ usuario: alunoCadastrado._id, filme: principal._id, nota: 4.5 }), (erro) => erro.code === 11000);
    });
    await t.test('amizades, curtidas, assistidos, notificações e exclusão em cascata', async () => {
        const { default: Amizade } = await import('../models/amizade.js');
        const { default: Curtida } = await import('../models/curtida.js');
        const { default: Assistido } = await import('../models/assistido.js');
        const seg = cliente();
        const pessoa = await Usuario.create({ nome:'Perfil Público', apelido:'publicocine', privacidade:'publico', email:'social@example.test', senha:await bcrypt.hash(senha,4), emailVerificado:true });
        await Usuario.updateOne({_id:alunoCadastrado._id},{$set:{privacidade:'publico'}});
        assert.match((await visitante('/comunidade?busca=publicocine')).html,/publicocine/);
        assert.equal((await seg('/login',{email:pessoa.email,senha})).status,302);
        assert.equal((await aluno('/login',{email:alunoCadastrado.email,senha})).status,302);
        const token=(await seg('/u/alunocine')).html.match(/name="csrfPerfil" value="([a-f0-9]{64})"/)[1];
        const tokenAluno=(await aluno('/u/publicocine')).html.match(/name="csrfPerfil" value="([a-f0-9]{64})"/)[1];
        const rota=`/perfil/amizade/${alunoCadastrado.id}`, volta=`/perfil/amizade/${pessoa.id}`;
        assert.equal((await seg(rota,{acao:'solicitar',csrfPerfil:'inválido'})).status,403);
        assert.equal((await seg(volta,{acao:'solicitar',csrfPerfil:token})).status,403);
        await Promise.all([seg(rota,{acao:'solicitar',csrfPerfil:token}),seg(rota,{acao:'solicitar',csrfPerfil:token})]);
        await aluno(volta,{acao:'solicitar',csrfPerfil:tokenAluno});
        assert.equal(await Amizade.countDocuments(),1);
        await seg(rota,{acao:'aceitar',csrfPerfil:token});
        assert.equal(await Amizade.countDocuments({estado:'aceita'}),0);
        assert.match((await aluno('/notificacoes')).html,/publicocine/);
        await aluno(volta,{acao:'recusar',csrfPerfil:tokenAluno});assert.equal(await Amizade.countDocuments(),0);
        await seg(rota,{acao:'solicitar',csrfPerfil:token});await seg(rota,{acao:'cancelar',csrfPerfil:token});assert.equal(await Amizade.countDocuments(),0);
        await seg(rota,{acao:'solicitar',csrfPerfil:token});await aluno(volta,{acao:'aceitar',csrfPerfil:tokenAluno});
        assert.equal(await Amizade.countDocuments({estado:'aceita'}),1);
        assert.match((await visitante('/u/alunocine/amigos')).html,/publicocine/);
        assert.match((await seg('/notificacoes')).html,/Aceitou sua solicitação/);
        const review=await Avaliacao.findOne({usuario:alunoCadastrado._id,filme:principal._id,duplicadaDe:null,ativo:true});
        assert.ok(review);
        const curtir=`/reviews/${review.id}/curtida`;
        assert.equal((await aluno(curtir,{acao:'curtir',csrfPerfil:tokenAluno})).status,403);
        await Promise.all([seg(curtir,{acao:'curtir',csrfPerfil:token}),seg(curtir,{acao:'curtir',csrfPerfil:token})]);
        assert.equal(await Curtida.countDocuments({avaliacao:review._id}),1);
        assert.match((await aluno('/notificacoes')).html,/Curtiu sua review/);
        assert.ok(JSON.parse((await aluno('/notificacoes/total')).html).total>0);
        assert.match((await seg('/filmes/'+principal.id+'?ordem=curtidas')).html,/Mais curtidas/);
        await seg(curtir,{acao:'descurtir',csrfPerfil:token});assert.equal(await Curtida.countDocuments({avaliacao:review._id}),0);
        await seg(curtir,{acao:'curtir',csrfPerfil:token});
        await seg(`/perfil/assistido/${principal.id}`,{acao:'marcar',csrfPerfil:token});
        assert.equal(await Assistido.countDocuments({usuario:pessoa._id}),1);
        assert.match((await aluno('/')).html,/Marcou como assistido/);
        await Usuario.updateOne({_id:pessoa._id},{$set:{privacidade:'privado'}});
        assert.equal((await visitante('/u/publicocine')).status,404);
        assert.equal((await aluno('/u/publicocine')).status,200);
        assert.equal((await aluno('/u/publicocine/amigos')).status,200);
        assert.equal((await visitante('/u/publicocine/amigos')).status,404);
        assert.match((await aluno('/')).html,/Marcou como assistido/);
        const inicio = await aluno('/');
        assert.ok(inicio.html.indexOf('Filmes em cartaz') < inicio.html.indexOf('Atividades dos amigos'));
        assert.doesNotMatch((await admin('/')).html,/Atividades dos amigos/);
        const fotoPrivada=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC0lEQVR42mP8/x8AAwMCAO+jR9sAAAAASUVORK5CYII=', 'base64');
        // A assinatura PNG usada pelo projeto é suficiente para a validação do endpoint.
        await Usuario.updateOne({_id:pessoa._id},{$set:{fotoPerfil:fotoPrivada,fotoPerfilTipo:'image/png'}});
        const fotoUrl=`/perfil/imagem/${pessoa.id}/avatar`;
        assert.equal((await aluno(fotoUrl)).status,200);
        assert.equal((await visitante(fotoUrl)).status,404);
        const reviewPrivada=await Avaliacao.create({usuario:pessoa._id,filme:principal._id,nota:3,comentario:'Review privada de teste.'});
        assert.match((await aluno(`/filmes/${principal.id}`)).html,/Review privada de teste/);
        assert.doesNotMatch((await visitante(`/filmes/${principal.id}`)).html,/Review privada de teste/);
        const curtirPrivada=`/reviews/${reviewPrivada.id}/curtida`;
        assert.equal((await aluno(curtirPrivada,{acao:'curtir',csrfPerfil:tokenAluno})).status,302);
        await seg(rota,{acao:'desfazer',csrfPerfil:token});assert.equal(await Amizade.countDocuments(),0);
        assert.doesNotMatch((await aluno('/')).html,/Marcou como assistido/);
        assert.equal((await aluno('/u/publicocine')).status,404);
        assert.equal((await aluno(fotoUrl)).status,404);
        assert.equal((await aluno(curtirPrivada,{acao:'curtir',csrfPerfil:tokenAluno})).status,404);
        await seg(rota,{acao:'solicitar',csrfPerfil:token});
        assert.equal((await aluno('/u/publicocine')).status,404);
        assert.equal((await aluno(fotoUrl)).status,404);
        assert.doesNotMatch((await aluno(`/filmes/${principal.id}`)).html,/Review privada de teste/);
        await aluno(volta,{acao:'aceitar',csrfPerfil:tokenAluno});
        assert.equal((await aluno('/u/publicocine')).status,200);
        assert.equal((await aluno(fotoUrl)).status,200);
        await Usuario.updateOne({_id:pessoa._id},{$unset:{apelido:1}});
        assert.equal((await aluno(`/perfil/usuario/${pessoa.id}`)).status,200);
        assert.equal((await visitante(`/perfil/usuario/${pessoa.id}`)).status,404);
        await Usuario.updateOne({_id:pessoa._id},{$set:{apelido:'publicocine',privacidade:'publico'}});
        assert.equal((await admin('/perfil/editar')).status,403);
        assert.equal((await admin(rota,{acao:'solicitar',csrfPerfil:token})).status,403);
        assert.equal((await admin(curtir,{acao:'curtir',csrfPerfil:token})).status,403);
        assert.equal((await admin(`/perfil/assistido/${principal.id}`,{acao:'marcar',csrfPerfil:token})).status,403);
        assert.equal((await admin(`/filmes/${principal.id}/avaliar`,{nota:'5'})).status,403);
        assert.equal((await seg(`/perfil/amizade/${administrador.id}`,{acao:'solicitar',csrfPerfil:token})).status,404);
        assert.match((await admin('/perfil')).html,/Perfil institucional/);
        const paginaAdm=await admin('/adm/usuario/lst');
        assert.doesNotMatch(paginaAdm.html,/\/adm\/usuario\/ativo\//);
        const tokenAdm=paginaAdm.html.match(/name="csrfPerfil" value="([a-f0-9]{64})"/)[1];
        assert.equal((await admin(`/adm/usuario/ativo/${pessoa.id}`,{csrfPerfil:tokenAdm})).status,404);
        const excluir=`/adm/usuario/del/${pessoa.id}`;
        assert.equal((await seg(excluir,{csrfPerfil:token})).local,'/');
        assert.equal((await admin(excluir,{csrfPerfil:'errado'})).status,403);
        assert.equal((await admin(`/adm/usuario/del/${administrador.id}`,{csrfPerfil:tokenAdm})).status,403);
        assert.equal((await admin(excluir,{csrfPerfil:tokenAdm})).local,'/adm/usuario/lst');
        assert.equal(await Usuario.exists({_id:pessoa._id}),null);
        assert.equal(await Avaliacao.countDocuments({usuario:pessoa._id}),0);
        assert.equal(await Amizade.countDocuments({$or:[{origem:pessoa._id},{destino:pessoa._id}]}),0);
        assert.equal(await Curtida.countDocuments({usuario:pessoa._id}),0);
        assert.equal(await Assistido.countDocuments({usuario:pessoa._id}),0);
        assert.equal((await seg('/perfil')).local,'/login');
        assert.equal((await admin('/adm')).status,200);
    });
});
