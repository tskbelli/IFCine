import { dadosCurtidas, historicoAssistidos } from './AtividadeController.js';
import { resumoSocial, amigosDoVisitante } from './SocialController.js';
import { enviarSenhaAlterada } from '../services/email.js';
import bcrypt from 'bcryptjs';
import Usuario from '../models/usuario.js';
import Filme from '../models/filme.js';
import Avaliacao from '../models/avaliacao.js';
import { avaliacoesUnicas, ordemAvaliacoes } from '../utils/avaliacoes.js';
import { idValido } from '../utils/validacao.js';
import { validarPerfil, tipoImagem, podeVerPerfil, estatisticas, LIMITE_LISTA } from '../utils/perfil.js';

const mensagem = (req, res, tipo, texto, destino = '/perfil') => {
    req.session.mensagem = { tipo, texto };
    return res.redirect(destino);
};
const naoEncontrado = res => res.status(404).render('erro', { titulo: 'Perfil indisponível', texto: 'Este perfil não está disponível.' });
const falha = res => res.status(500).render('erro', { titulo: 'Erro no perfil', texto: 'Não foi possível concluir a operação.' });
const proteger = res => res.set('Cache-Control', 'private, no-store');
const filmesAtivos = ids => Filme.find({ _id: { $in: ids }, ativo: true }).select('titulo capa capaTipo capaExterna genero ano ativo');

async function mostrar(req, res, usuario, proprio) {
    proteger(res);
    const amigosVisitante = await amigosDoVisitante(req.session.usuario);
    if (!podeVerPerfil(usuario, req.session.usuario?.id, amigosVisitante)) return naoEncontrado(res);
    const [historico, filmesFavoritos, lista, social] = await Promise.all([
        Avaliacao.find({ usuario: usuario._id, duplicadaDe: null, ...(proprio ? {} : { ativo: true }) }).populate('filme').sort(ordemAvaliacoes),
        filmesAtivos(usuario.favoritos || []),
        proprio ? filmesAtivos(usuario.listaInteresses || []) : [],
        resumoSocial(usuario, req.session.usuario, proprio, amigosVisitante)
    ]);
    const avaliacoes = avaliacoesUnicas(historico).filter(a => a.filme && (proprio || a.filme.ativo));
    await dadosCurtidas(avaliacoes, req.session.usuario?.id);
    const assistidos = await historicoAssistidos(usuario._id);
    const ordenados = (ids, filmes) => (ids || []).map(id => filmes.find(f => String(f._id) === String(id))).filter(Boolean);
    if (proprio) req.session.usuario.temFoto = Boolean(usuario.fotoPerfilTipo);
    return res.render('usuario/perfil', {
        perfil: usuario, proprio, avaliacoes, social, assistidos,
        favoritos: ordenados(usuario.favoritos, filmesFavoritos),
        listaInteresses: ordenados(usuario.listaInteresses, lista),
        stats: estatisticas(avaliacoes.filter(a => a.filme.ativo))
    });
}

export default class UsuarioController {
    constructor() {
        this.perfil = async (req, res) => {
            try {
                const usuario = await Usuario.findById(req.session.usuario.id);
                if (!usuario?.ativo) return req.session.destroy(() => res.redirect('/login'));
                if (usuario.tipo === 'admin') return res.render('usuario/admin', {});
                return await mostrar(req, res, usuario, true);
            } catch (erro) { console.error(erro); return falha(res); }
        };
        this.publico = async (req, res) => {
            proteger(res);
            try {
                const apelido = req.params.apelido?.toLowerCase();
                const id = req.params.id;
                if (id ? !idValido(id) : !/^[a-z0-9_]{3,24}$/.test(apelido || '')) return naoEncontrado(res);
                const usuario = await Usuario.findOne({ ...(id ? { _id: id } : { apelido }), ativo: true, tipo: 'usuario', emailVerificado: { $ne: false } });
                if (!usuario) return naoEncontrado(res);
                if (String(usuario._id) === req.session.usuario?.id) return res.redirect('/perfil');
                return await mostrar(req, res, usuario, false);
            } catch (erro) { console.error(erro); return falha(res); }
        };
        this.editar = async (req, res) => {
            proteger(res);
            try {
                const [perfil, filmes] = await Promise.all([
                    Usuario.findOne({ _id: req.session.usuario.id, ativo: true, tipo: 'usuario' }),
                    Filme.find({ ativo: true }).select('titulo ano').sort({ titulo: 1 })
                ]);
                if (!perfil) return req.session.destroy(() => res.redirect('/login'));
                return res.render('usuario/editar', { perfil, filmes });
            } catch (erro) { console.error(erro); return falha(res); }
        };
        this.salvar = async (req, res) => {
            let dados;
            try { dados = validarPerfil(req.body); }
            catch (erro) { return mensagem(req, res, 'danger', erro.message, '/perfil/editar'); }
            try {
                if (await Filme.countDocuments({ _id: { $in: dados.favoritos }, ativo: true }) !== dados.favoritos.length) {
                    return mensagem(req, res, 'warning', 'Selecione filmes disponíveis no catálogo.', '/perfil/editar');
                }
                const { apelido, ...set } = dados;
                const unset = {};
                if (apelido) set.apelido = apelido; else unset.apelido = 1;
                for (const campo of ['fotoPerfil', 'fotoCapa']) {
                    const arquivo = req.files?.[campo]?.[0];
                    if (arquivo) {
                        const tipo = tipoImagem(arquivo.buffer);
                        if (!tipo) return mensagem(req, res, 'danger', 'Envie uma imagem JPG, PNG ou WebP de até 2 MB.', '/perfil/editar');
                        set[campo] = arquivo.buffer;
                        set[`${campo}Tipo`] = tipo;
                    } else if (req.body[`remover${campo}`] === '1') {
                        unset[campo] = 1;
                        unset[`${campo}Tipo`] = 1;
                    }
                }
                const usuario = await Usuario.findOneAndUpdate({ _id: req.session.usuario.id, ativo: true, tipo: 'usuario' }, { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) }, { new: true, runValidators: true });
                if (!usuario) return req.session.destroy(() => res.redirect('/login'));
                req.session.usuario.nome = usuario.nome;
                req.session.usuario.temFoto = Boolean(usuario.fotoPerfilTipo);
                return mensagem(req, res, 'success', 'Perfil atualizado com sucesso!');
            } catch (erro) {
                if (erro.code === 11000) return mensagem(req, res, 'warning', 'Este nome de usuário já está em uso.', '/perfil/editar');
                console.error(erro);
                return mensagem(req, res, 'danger', 'Não foi possível salvar o perfil.', '/perfil/editar');
            }
        };
        this.imagem = async (req, res) => {
            proteger(res);
            const { id, tipo } = req.params;
            const campo = tipo === 'avatar' ? 'fotoPerfil' : tipo === 'capa' ? 'fotoCapa' : null;
            if (!campo || !idValido(id)) return res.sendStatus(404);
            try {
                const usuario = await Usuario.findById(id).select(`ativo tipo emailVerificado privacidade ${campo}Tipo +${campo}`);
                if (usuario?.tipo !== 'usuario' || usuario.emailVerificado === false || !podeVerPerfil(usuario, req.session.usuario?.id, await amigosDoVisitante(req.session.usuario)) || !usuario[campo]) return res.sendStatus(404);
                const mime = tipoImagem(usuario[campo]);
                if (!mime) return res.sendStatus(404);
                return res.set('X-Content-Type-Options', 'nosniff').type(mime).send(usuario[campo]);
            } catch (erro) { console.error(erro); return res.sendStatus(500); }
        };
        this.lista = async (req, res) => {
            const id = req.params.id;
            const destino = req.body.origem === 'perfil' ? '/perfil' : `/filmes/${idValido(id) ? id : ''}`;
            if (!idValido(id) || !['adicionar', 'remover'].includes(req.body.acao)) return mensagem(req, res, 'danger', 'Selecione filmes disponíveis no catálogo.', '/perfil');
            try {
                const filtro = { _id: req.session.usuario.id, ativo: true, tipo: 'usuario' };
                if (req.body.acao === 'remover') {
                    await Usuario.updateOne(filtro, { $pull: { listaInteresses: id } });
                    return mensagem(req, res, 'success', 'Filme removido da sua lista.', destino);
                }
                if (!await Filme.exists({ _id: id, ativo: true })) return mensagem(req, res, 'warning', 'Selecione filmes disponíveis no catálogo.', '/perfil');
                const resultado = await Usuario.updateOne({ ...filtro, $expr: { $lt: [{ $size: { $ifNull: ['$listaInteresses', []] } }, LIMITE_LISTA] } }, { $addToSet: { listaInteresses: id } });
                return mensagem(req, res, resultado.matchedCount ? 'success' : 'warning', resultado.matchedCount ? 'Filme salvo na sua lista.' : 'Sua lista está cheia (200 filmes).', destino);
            } catch (erro) { console.error(erro); return mensagem(req, res, 'danger', 'Não foi possível concluir a operação.', destino); }
        };
        this.senha = async (req, res) => {
            const destinoErro = req.session.usuario.tipo === 'admin' ? '/perfil#senha' : '/perfil/editar#senha';
            const { senhaAtual, novaSenha, confirmarSenha } = req.body;
            if (typeof senhaAtual !== 'string' || typeof novaSenha !== 'string' || novaSenha.length < 6 || Buffer.byteLength(novaSenha) > 72 || novaSenha !== confirmarSenha) {
                return mensagem(req, res, 'warning', 'A nova senha deve ter pelo menos 6 caracteres, até 72 bytes, e as duas senhas devem ser iguais.', destinoErro);
            }
            try {
                const usuario = await Usuario.findOne({ _id: req.session.usuario.id, ativo: true, tipo: req.session.usuario.tipo }).select('+senha');
                if (!usuario || !await bcrypt.compare(senhaAtual, usuario.senha)) return mensagem(req, res, 'danger', 'Senha atual incorreta.', destinoErro);
                const resultado = await Usuario.updateOne({ _id: usuario._id, senha: usuario.senha, ativo: true, tipo: req.session.usuario.tipo }, { $set: { senha: await bcrypt.hash(novaSenha, 12) }, $inc: { versaoSessao: 1 }, $unset: { permissaoRedefinicao: '', codigoRecuperacao: '' } });
                if (!resultado.modifiedCount) return mensagem(req, res, 'warning', 'Não foi possível concluir a operação.', destinoErro);
                req.session.usuario.versaoSessao = (usuario.versaoSessao || 0) + 1;
                try { await enviarSenhaAlterada(usuario.email, res.locals.idioma); } catch { return mensagem(req, res, 'warning', 'A senha foi alterada, mas não foi possível enviar o aviso por e-mail.'); }
                return mensagem(req, res, 'success', 'Senha alterada com sucesso!');
            } catch (erro) { console.error(erro); return mensagem(req, res, 'danger', 'Não foi possível concluir a operação.', destinoErro); }
        };
    }
}
