import bcrypt from 'bcryptjs';
import Usuario from '../models/usuario.js';
import { enderecoEmailValido, configuracaoEmail, enviarCodigo, enviarSenhaAlterada } from '../services/email.js';
import { gerarCodigo, hashCodigo, filtroCodigo, codigoValido, senhaValida, novoSegredo, validade, intervalo } from '../utils/codigosAuth.js';
import { permitir } from '../utils/limitesAuth.js';

const texto = valor => typeof valor === 'string' ? valor : '';
const emailNormalizado = valor => texto(valor).trim().toLowerCase();
const erroCodigo = 'Código incorreto, expirado ou limite de tentativas atingido. Solicite outro código.';
const avisoRecuperacao = 'Se o endereço estiver cadastrado e apto, enviaremos um código. Confira sua caixa de entrada e o spam.';
const avisoReenvio = 'Aguarde pelo menos 60 segundos entre envios. Confira sua caixa de entrada e o spam.';
const falha = 'Não foi possível concluir a operação. Tente novamente mais tarde.';
const mensagem = (req, tipo, texto) => { req.session.mensagem = { tipo, texto }; };
const render = (res, pagina, dados = {}, status = 200, msg) => res.status(status).render('auth/' + pagina, { dados, ...(msg ? { mensagem: { tipo: 'danger', texto: msg } } : {}) });
const ip = req => req.socket.remoteAddress || 'desconhecido';
const hora = 3600_000;
const limiteIp = (req, tipo, limite, janela = hora) => permitir(tipo, ip(req), limite, janela);
const limiteEnvio = (email, finalidade) => permitir('envio-' + finalidade, email, 5, hora);
const limparLegado = { tokenEmailHash: '', tokenEmailExpira: '', emailEnviadoEm: '' };
const renovarSessao = req => new Promise((resolve, reject) => req.session.regenerate(erro => erro ? reject(erro) : resolve()));
function registrarFalha(erro) { console.error('Autenticação/Envio:',  /^(OAuth Google: |Gmail API: HTTP |Configure )/.test(erro?.message || '') ? erro.message : erro?.name || 'Falha no serviço'); }

async function solicitarCodigo(email, finalidade, idioma, enviar = enviarCodigo) {
    if (!await limiteEnvio(email, finalidade)) return false;
    const campo = finalidade === 'email' ? 'codigoEmail' : 'codigoRecuperacao';
    const novo = gerarCodigo(finalidade, email);
    const campoEnvio = finalidade === 'email' ? `${campo}.enviado` : 'recuperacaoEnviadaEm';
    const filtro = { email, ativo: true, ...(finalidade === 'email' ? { emailVerificado: false } : {}),
        $or: [{ [campoEnvio]: { $exists: false } }, { [campoEnvio]: { $lte: new Date(Date.now() - intervalo) } }] };
    if (finalidade === 'recuperacao') filtro.$and = [{ $or: [{ 'permissaoRedefinicao.expira': { $exists: false } }, { 'permissaoRedefinicao.expira': { $lte: new Date() } }] }];
    const resultado = await Usuario.updateOne(filtro, { $set: { [campo]: novo.dados, ...(finalidade === 'recuperacao' ? { recuperacaoEnviadaEm: novo.dados.enviado } : {}) }, $unset: finalidade === 'email' ? limparLegado : { permissaoRedefinicao: '' } });
    if (resultado.modifiedCount !== 1) return false;
    await enviar(email, novo.codigo, finalidade, idioma);
    return true;
}

// As operações condicionais no MongoDB impedem consumo duplo e tentativas concorrentes ilimitadas.
async function consumirCodigo(email, finalidade, codigo, permissao) {
    if (!codigoValido(codigo)) return false;
    const campo = finalidade === 'email' ? 'codigoEmail' : 'codigoRecuperacao';
    const base = { email, ativo: true, ...(finalidade === 'email' ? { emailVerificado: false } : {}) };
    const usuario = await Usuario.findOne(base).select('+' + campo);
    const desafio = usuario?.[campo];
    if (!desafio) return false;
    const hash = hashCodigo(finalidade, email, desafio.id, codigo);
    const filtro = { ...base, _id: usuario._id, ...filtroCodigo(campo, desafio.id) };
    const update = finalidade === 'email' ? { $set: { emailVerificado: true }, $unset: { [campo]: '', ...limparLegado } } :
        { $set: { permissaoRedefinicao: permissao }, $unset: { [campo]: '' } };
    const resultado = await Usuario.updateOne({ ...filtro, [`${campo}.hash`]: hash }, update);
    if (resultado.modifiedCount === 1) return true;
    await Usuario.updateOne({ ...filtro, [`${campo}.hash`]: { $ne: hash } }, { $inc: { [`${campo}.tentativas`]: 1 } });
    return false;
}

export default class AuthController {
    constructor({ enviar = enviarCodigo, configurar = configuracaoEmail } = {}) {
        this.abrirLogin = (req, res) => res.render('auth/login', { administrativo: false, dados: {} });
        this.abrirLoginAdmin = (req, res) => res.render('auth/login', { administrativo: true, dados: {} });
        this.abrirCadastro = (req, res) => render(res, 'cadastro');
        this.cadastrar = async (req, res) => {
            const nome = texto(req.body.nome).trim(), email = emailNormalizado(req.body.email), senha = texto(req.body.senha);
            try {
                if (!await limiteIp(req, 'cadastro', 15)) return render(res, 'cadastro', { nome, email }, 429, avisoReenvio);
                if (nome.length < 2 || nome.length > 80 || !enderecoEmailValido(email) || !senhaValida(senha) || senha !== req.body.confirmarSenha) return render(res, 'cadastro', { nome, email }, 400, 'A senha deve ter pelo menos 6 caracteres, até 72 bytes, e as duas senhas devem ser iguais. Confira os dados.');
                if (await Usuario.exists({ email })) return render(res, 'cadastro', { nome, email }, 400, 'Já existe uma conta com esse e-mail.');
                configurar();
                const novo = gerarCodigo('email', email);
                await Usuario.create({ nome, email, senha: await bcrypt.hash(senha, 12), emailVerificado: false, codigoEmail: novo.dados });
                await renovarSessao(req);
                req.session.emailPendente = email;
                try { await enviar(email, novo.codigo, 'email', res.locals.idioma); mensagem(req, 'success', 'Cadastro realizado! Digite o código recebido por e-mail.'); }
                catch (erro) { registrarFalha(erro); mensagem(req, 'warning', 'Não foi possível enviar o código. Solicite o reenvio em um minuto.'); }
                return res.redirect('/verificar-email');
            } catch (erro) { registrarFalha(erro); return render(res, 'cadastro', { nome, email }, 503, falha); }
        };
        this.entrar = async (req, res) => {
            const email = emailNormalizado(req.body.email), senha = texto(req.body.senha), administrativo = req.path.startsWith('/adm');
            const login = (status, msg) => res.status(status).render('auth/login', { administrativo, dados: { email }, mensagem: { tipo: 'danger', texto: msg } });
            try {
                if (!await limiteIp(req, 'login', 50, 15 * 60_000) || !await permitir('login-conta', JSON.stringify([ip(req), email]), 12, 15 * 60_000)) return login(429, 'Muitas tentativas. Aguarde e tente novamente.');
                const usuario = enderecoEmailValido(email) && senha && Buffer.byteLength(senha) <= 1024 ? await Usuario.findOne({ email }).select('+senha') : null;
                if (!usuario || !await bcrypt.compare(senha, usuario.senha) || !usuario.ativo) return login(401, 'E-mail ou senha inválidos, ou conta desativada.');
                if (administrativo && usuario.tipo !== 'admin') return login(403, 'Esta conta não possui acesso administrativo.');
                await renovarSessao(req);
                if (usuario.emailVerificado === false) {
                    req.session.emailPendente = email;
                    mensagem(req, 'warning', 'Confirme seu e-mail antes de entrar. Se necessário, reenvie o código.');
                    return res.redirect('/verificar-email');
                }
                req.session.usuario = { id: usuario.id, nome: usuario.nome, email: usuario.email, tipo: usuario.tipo, temFoto: Boolean(usuario.fotoPerfilTipo), versaoSessao: usuario.versaoSessao || 0 };
                mensagem(req, 'success', `Bem-vindo(a), ${usuario.nome}!`);
                return res.redirect(usuario.tipo === 'admin' ? '/adm' : '/');
            } catch (erro) { registrarFalha(erro); return login(503, falha); }
        };
        this.abrirVerificacao = (req, res) => req.session.emailPendente ? render(res, 'verificar-email', { email: req.session.emailPendente }) : res.redirect('/reenviar-email');
        this.verificar = async (req, res) => {
            const email = req.session.emailPendente;
            if (!email) return res.redirect('/reenviar-email');
            try {
                if (!await limiteIp(req, 'verificacao', 60) || !await consumirCodigo(email, 'email', req.body.codigo)) return render(res, 'verificar-email', { email }, 400, erroCodigo);
                delete req.session.emailPendente;
                mensagem(req, 'success', 'E-mail confirmado com sucesso! Agora você pode entrar.');
                return res.redirect('/login');
            } catch (erro) { registrarFalha(erro); return render(res, 'verificar-email', { email }, 503, falha); }
        };
        this.abrirReenvio = (req, res) => req.session.emailPendente ? res.redirect('/verificar-email') : render(res, 'reenviar-email');
        this.reenviar = async (req, res) => {
            let email = req.session.emailPendente;
            try {
                if (!await limiteIp(req, 'reenvio', 20)) return render(res, email ? 'verificar-email' : 'reenviar-email', { email }, 429, avisoReenvio);
                if (!email) {
                    email = emailNormalizado(req.body.email);
                    const senha = texto(req.body.senha);
                    const usuario = enderecoEmailValido(email) && senha && Buffer.byteLength(senha) <= 1024 ? await Usuario.findOne({ email, emailVerificado: false, ativo: true }).select('+senha') : null;
                    if (!usuario || !await bcrypt.compare(senha, usuario.senha)) return render(res, 'reenviar-email', { email }, 400, 'Confira os dados do cadastro pendente.');
                    await renovarSessao(req);
                    req.session.emailPendente = email;
                }
                const enviado = await solicitarCodigo(email, 'email', res.locals.idioma, enviar);
                mensagem(req, enviado ? 'success' : 'warning', enviado ? 'Novo código enviado.' : avisoReenvio);
            } catch (erro) { registrarFalha(erro); mensagem(req, 'warning', 'Não foi possível enviar o código. Solicite o reenvio em um minuto.'); }
            return res.redirect(req.session.emailPendente ? '/verificar-email' : '/reenviar-email');
        };
        this.abrirRecuperacao = (req, res) => render(res, 'recuperar-senha');
        this.recuperar = async (req, res) => {
            if (req.session.permissaoRedefinicao && !req.body.email) return res.redirect('/redefinir-senha');
            const email = emailNormalizado(req.body.email || req.session.emailRecuperacao);
            if (!enderecoEmailValido(email)) return render(res, 'recuperar-senha', { email }, 400, 'Informe um e-mail válido.');
            try {
                const permitido = await limiteIp(req, 'recuperacao', 20);
                delete req.session.permissaoRedefinicao;
                req.session.emailRecuperacao = email;
                if (permitido) await solicitarCodigo(email, 'recuperacao', res.locals.idioma, enviar);
            } catch (erro) { registrarFalha(erro); }
            // A resposta é idêntica para endereços inexistentes, desativados ou limitados.
            mensagem(req, 'success', avisoRecuperacao);
            return res.redirect('/recuperar-senha/codigo');
        };
        this.abrirCodigoRecuperacao = (req, res) => req.session.emailRecuperacao ? render(res, 'codigo-recuperacao', { email: req.session.emailRecuperacao }) : res.redirect('/recuperar-senha');
        this.validarRecuperacao = async (req, res) => {
            const email = req.session.emailRecuperacao;
            if (!email) return res.redirect('/recuperar-senha');
            try {
                const segredo = novoSegredo();
                const permissao = { hash: hashCodigo('permissao', email, '', segredo), expira: new Date(Date.now() + validade) };
                if (!await limiteIp(req, 'codigo-recuperacao', 60) || !await consumirCodigo(email, 'recuperacao', req.body.codigo, permissao)) return render(res, 'codigo-recuperacao', { email }, 400, erroCodigo);
                await renovarSessao(req);
                req.session.emailRecuperacao = email;
                req.session.permissaoRedefinicao = segredo;
                return res.redirect('/redefinir-senha');
            } catch (erro) { registrarFalha(erro); return render(res, 'codigo-recuperacao', { email }, 503, falha); }
        };
        this.abrirRedefinicao = (req, res) => req.session.permissaoRedefinicao ? render(res, 'redefinir-senha') : res.redirect('/recuperar-senha');
        this.redefinir = async (req, res) => {
            const email = req.session.emailRecuperacao, segredo = req.session.permissaoRedefinicao, senha = req.body.senha;
            if (!email || !segredo) return res.redirect('/recuperar-senha');
            if (!senhaValida(senha) || senha !== req.body.confirmarSenha) return render(res, 'redefinir-senha', {}, 400, 'A senha deve ter pelo menos 6 caracteres, até 72 bytes, e as duas senhas devem ser iguais. Confira os dados.');
            try {
                if (!await limiteIp(req, 'redefinir', 20)) return render(res, 'redefinir-senha', {}, 429, 'Muitas tentativas. Aguarde e tente novamente.');
                const filtro = { email, ativo: true, 'permissaoRedefinicao.hash': hashCodigo('permissao', email, '', segredo), 'permissaoRedefinicao.expira': { $gt: new Date() } };
                const senhaHash = await bcrypt.hash(senha, 12);
                filtro['permissaoRedefinicao.expira'] = { $gt: new Date() };
                const resultado = await Usuario.updateOne(filtro, { $set: { senha: senhaHash }, $inc: { versaoSessao: 1 }, $unset: { permissaoRedefinicao: '', codigoRecuperacao: '' } });
                delete req.session.permissaoRedefinicao;
                delete req.session.emailRecuperacao;
                if (!resultado.modifiedCount) { mensagem(req, 'warning', erroCodigo); return res.redirect('/recuperar-senha'); }
                try { await enviarSenhaAlterada(email, res.locals.idioma); } catch (erro) { registrarFalha(erro); mensagem(req, 'warning', 'A senha foi alterada, mas não foi possível enviar o aviso por e-mail.'); }
                req.session.senhaAlterada = true;
                return res.redirect('/senha-alterada');
            } catch (erro) { registrarFalha(erro); return render(res, 'redefinir-senha', {}, 503, falha); }
        };
        this.abrirSenhaAlterada = (req, res) => {
            if (!req.session.senhaAlterada) return res.redirect('/login');
            delete req.session.senhaAlterada;
            return render(res, 'senha-alterada');
        };
        this.sair = (req, res) => req.session.destroy(() => { res.clearCookie('ifcine.sid'); res.redirect('/'); });
    }
}
