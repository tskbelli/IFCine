import test from 'node:test';
import assert from 'node:assert/strict';
import ejs from 'ejs';
import { resolve } from 'path';
import { formatarDuracao, separarDuracao } from '../utils/duracao.js';
import { criarTradutor, criarTradutorMensagem, dicionarioParaCliente } from '../utils/i18n.js';
import { GENEROS } from '../utils/validacao.js';
import { formatarNota, preenchimentoEstrelas } from '../utils/notas.js';

const views = resolve('views');
const filme = {
    id: '507f1f77bcf86cd799439011',
    titulo: 'Filme de Teste',
    sinopse: 'Sinopse utilizada para validar a página do filme.',
    genero: 'Drama',
    ano: 2026,
    duracaoSegundos: 287,
    diretor: 'Equipe',
    edicao: 'Gincana 2026',
    link: 'https://example.com',
    capaSrc: null,
    ativo: true
};
const usuario = { id: '507f1f77bcf86cd799439012', nome: 'Usuária', email: 'usuario@example.com', tipo: 'admin' };
const avaliacao = { id: '1', nota: 5, comentario: 'Ótimo filme.', ativo: true, updatedAt: new Date(), usuario, filme };

async function renderizar(nome, dados = {}) {
    return ejs.renderFile(resolve(views, nome), {
        usuarioLogado: usuario,
        idioma: "pt-BR", t: criarTradutor("pt-BR"), traduzirMensagem: criarTradutorMensagem("pt-BR"), dicionarioCliente: dicionarioParaCliente("pt-BR"), csrfPerfil: "a".repeat(64), csrfAuth: "a".repeat(64),
        mensagem: null,
        formatarDuracao, separarDuracao, generosPermitidos: GENEROS,
        formatarNota, preenchimentoEstrelas,
        ...dados
    });
}

test('renderiza as páginas do catálogo, autenticação e perfil', async () => {
    const paginas = await Promise.all([
        renderizar('catalogo/index.ejs', { filmes: [filme], generos: ['Drama'], anos: [2026], busca: '', genero: '', ano: '', avaliacoes: {} }),
        renderizar('catalogo/detalhes.ejs', { filme, avaliacoes: [avaliacao], avaliacaoUsuario: avaliacao, media: 5, quantidade: 1 }),
        renderizar('auth/login.ejs', { administrativo: false, dados: {} }),
        renderizar('auth/cadastro.ejs', { dados: {} }),
        renderizar('auth/reenviar-email.ejs', { dados: {} }),
        renderizar('auth/verificar-email.ejs', { dados: { email: usuario.email } }),
        renderizar('auth/recuperar-senha.ejs', { dados: {} }),
        renderizar('auth/codigo-recuperacao.ejs', { dados: { email: usuario.email } }),
        renderizar('auth/redefinir-senha.ejs', { dados: {} }),
        renderizar('auth/senha-alterada.ejs', { dados: {} }),
        renderizar('usuario/perfil.ejs', { perfil: { ...usuario, dataCadastro: new Date() }, avaliacoes: [avaliacao] }),
        renderizar('erro.ejs', { titulo: 'Erro', texto: 'Mensagem de teste.' })
    ]);
    paginas.forEach((html) => assert.match(html, /IFCine/));
});

test('renderiza todas as páginas administrativas', async () => {
    const paginas = await Promise.all([
        renderizar('adm/index.ejs', { totais: { filmes: 1, filmesAtivos: 1, usuarios: 1, avaliacoes: 1 } }),
        renderizar('adm/filme/add.ejs', { filme: { ativo: true } }),
        renderizar('adm/filme/edt.ejs', { filme }),
        renderizar('adm/filme/lst.ejs', { filmes: [filme], filtro: '' }),
        renderizar('adm/usuario/lst.ejs', { usuarios: [{ ...usuario, ativo: true, dataCadastro: new Date() }], filtro: '' }),
        renderizar('adm/avaliacao/lst.ejs', { avaliacoes: [avaliacao] }),
        renderizar('adm/gincana/add.ejs', { edicao: { ano: 2026 }, filmes: [] }),
        renderizar('adm/gincana/edt.ejs', { edicao: { id: 'edicao', ano: 2026, primeiro: filme.id }, filmes: [filme] }),
        renderizar('adm/gincana/lst.ejs', { edicoes: [{ id: 'edicao', ano: 2026, primeiro: filme, segundo: filme, terceiro: null }] })
    ]);
    paginas.forEach((html) => assert.match(html, /Admin IFCine/));
});

test('Destaques renderiza ranking vazio, incompleto e com três posições', async () => {
    const colocados = [1, 2, 3].map((posicao) => ({ posicao, filme, media: 4.5, quantidade: 2 }));
    for (const quantidade of [0, 1, 2, 3]) {
        const html = await renderizar('catalogo/destaques.ejs', {
            ranking: colocados.slice(0, quantidade), ganhadores: [], anos: [], ano: null, edicao: null
        });
        assert.match(html, /Ganhadores da Gincana/);
        assert.equal((html.match(/data-posicao=/g) || []).length, quantidade);
        if (quantidade) assert.match(html, /4min47s/);
    }
    const html = await renderizar('catalogo/destaques.ejs', {
        ranking: [], ganhadores: [{ posicao: 1, filme }, { posicao: 2, filme: null }, { posicao: 3, filme }],
        anos: [2026], ano: 2026, edicao: { ano: 2026 }
    });
    assert.match(html, /Filme indisponível/);
    assert.equal((html.match(/data-posicao=/g) || []).length, 3);
});

test('formulário mantém a prévia e não oferece entrada para URL da capa', async () => {
    const html = await renderizar('adm/filme/edt.ejs', { filme: { ...filme, capaSrc: 'https://example.com/antiga.jpg' } });
    assert.match(html, /name="capa"/);
    assert.doesNotMatch(html, /name="capa(?:Url|Externa)"/);
    assert.match(html, /id="minutos"[^>]+value="4"/);
    assert.match(html, /id="segundos"[^>]+value="47"/);
    assert.match(html, /https:\/\/example.com\/antiga.jpg/);
});

test('catálogo mostra somente Filmes em cartaz no título, mesmo ao filtrar', async () => {
    const html = await renderizar('catalogo/index.ejs', { filmes: [filme], generos: ['Drama'], anos: [2026], busca: 'Teste', genero: 'Drama', ano: '2026', avaliacoes: {} });
    assert.match(html, /<h2[^>]*>Filmes em cartaz<\/h2>/);
    assert.doesNotMatch(html, /filmes? encontrados?|>Em cartaz</i);
    assert.match(html, /Limpar filtros/);
});

test('formulário de avaliação tem dez radios e recupera a nota 4,5 existente', async () => {
    const html = await renderizar('catalogo/detalhes.ejs', { usuarioLogado: {...usuario,tipo:'usuario'}, filme, avaliacoes: [{ ...avaliacao, nota: 4.5 }], avaliacaoUsuario: { ...avaliacao, nota: 4.5 }, media: 4.5, quantidade: 1 });
    assert.equal((html.match(/name="nota"/g) || []).length, 10);
    assert.match(html, /name="nota" value="4.5"[^>]*checked/);
    assert.match(html, /Você já avaliou este filme/);
    assert.match(html, /Atualizar avaliação/);
    assert.match(html, /width: 50%/);
    assert.match(html, /4,5 de 5 estrelas/);
});

test('catálogo, pódio, perfil e moderação mostram frações e números decimais', async () => {
    const nota = { ...avaliacao, nota: 3.5 };
    const paginas = await Promise.all([
        renderizar('catalogo/index.ejs', { filmes: [filme], generos: ['Drama'], anos: [2026], busca: '', genero: '', ano: '', avaliacoes: { [filme.id]: { media: 3.5, quantidade: 1 } } }),
        renderizar('partials/podio.ejs', { colocados: [{ posicao: 1, filme, media: 3.5, quantidade: 1 }], mostrarAvaliacoes: true }),
        renderizar('usuario/perfil.ejs', { perfil: { ...usuario, dataCadastro: new Date() }, avaliacoes: [nota] }),
        renderizar('adm/avaliacao/lst.ejs', { avaliacoes: [nota] })
    ]);
    paginas.forEach((html) => {
        assert.match(html, /3,5 de 5 estrelas/);
        assert.match(html, /width: 50%/);
    });
    const media = await renderizar('partials/estrelas.ejs', { valor: 4.2 });
    assert.match(media, /width: 20%/);
    assert.match(media, /4,2 \/ 5/);
});

test('erro de moderação mantém nota e texto escapado apenas no formulário', async () => {
    const html = await renderizar('catalogo/detalhes.ejs', {
        usuarioLogado: {...usuario,tipo:'usuario'}, filme, avaliacoes: [avaliacao], avaliacaoUsuario: avaliacao, media: 5, quantidade: 1,
        rascunhoAvaliacao: { nota: 2.5, comentario: '  M3RD@ <script>alert(1)</script>  ' },
        mensagem: { tipo: 'danger', texto: 'Não foi possível publicar sua avaliação, pois ela contém termos inadequados.' }
    });
    assert.match(html, /alert-danger/);
    assert.match(html, /termos inadequados/);
    assert.match(html, /name="nota" value="2.5"[^>]*checked/);
    assert.match(html, /aria-invalid="true"/);
    assert.match(html, /M3RD@ &lt;script&gt;alert\(1\)&lt;\/script&gt;  <\/textarea>/);
    assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
    assert.equal((html.match(/M3RD@/g) || []).length, 1);
    assert.match(html, /Ótimo filme/);
});


test('perfil público não exibe e-mail, lista privada ou ações de edição', async () => {
    const html = await renderizar('usuario/perfil.ejs', { usuarioLogado: null, proprio: false, perfil: { ...usuario, dataCadastro: new Date(), apelido: 'cine', emailVerificado: true, privacidade: 'publico', bio: '<script>texto</script>' }, avaliacoes: [avaliacao], favoritos: [filme], listaInteresses: [filme], stats: { quantidade: 1, media: 5 } });
    assert.match(html, /E-mail verificado/);
    assert.match(html, /&lt;script&gt;texto&lt;\/script&gt;/);
    assert.doesNotMatch(html, /usuario@example.com|Quero assistir|href="\/perfil\/editar/);
});

test('editor de perfil tem quatro espaços de favoritos, upload e tradução', async () => {
    const html = await renderizar('usuario/editar.ejs', { perfil: { ...usuario, favoritos: [filme.id], generos: ['Drama'] }, filmes: [filme], idioma: 'en', t: criarTradutor('en'), traduzirMensagem: criarTradutorMensagem('en'), dicionarioCliente: dicionarioParaCliente('en') });
    assert.match(html, /Edit profile/);
    assert.match(html, /Change password/);
    assert.equal((html.match(/name="favoritos"/g) || []).length, 4);
    assert.match(html, /enctype="multipart\/form-data"/);
});

test('novas telas sociais exibem ações e referências reais das rotas', async () => {
    const pessoa = { ...usuario, _id: usuario.id, tipo: 'usuario', ativo: true, apelido: 'cine', privacidade: 'publico' };
    const outro = { ...pessoa, _id: '507f1f77bcf86cd799439013', apelido: 'amigo', nome: 'Amigo' };
    const review = { ...avaliacao, _id: '507f1f77bcf86cd799439014', usuario: outro._id, totalCurtidas: 2, curtidaMinha: false };
    const dados = { usuarioLogado: pessoa };
    const html = await renderizar('usuario/pedidos.ejs', { ...dados, pedidos:[{pessoa:outro,estado:'recebida'}] });
    assert.match(html, /value="aceitar"/); assert.match(html, /value="recusar"/);
    const notificacoes = await renderizar('usuario/notificacoes.ejs', { ...dados, ate: new Date().toISOString(), notificacoes:[{ ator:outro,tipo:'curtida',data:new Date(),lida:false,filme:filme.id,avaliacao:review._id }] });
    assert.match(notificacoes, /#review-507f1f77bcf86cd799439014/);
    const feed = await renderizar('catalogo/index.ejs', { ...dados, filmes:[],generos:[],anos:[],busca:'',genero:'',ano:'',avaliacoes:{},feed:{temAmigos:true,atividades:[{pessoa:outro,filme,review,data:new Date()}]} });
    assert.match(feed, /Atividades dos amigos/); assert.match(feed,/data-curtida-form/);
    assert.ok(feed.indexOf('Filmes em cartaz') < feed.indexOf('Atividades dos amigos'));
    assert.match(feed, /\/reviews\/507f1f77bcf86cd799439014\/curtida/);
});
