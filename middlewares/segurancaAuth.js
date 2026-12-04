import { novoSegredo, igualSeguro } from '../utils/codigosAuth.js';
import Usuario from '../models/usuario.js';

export function protegerAuth(req, res, next) {
    res.set('Cache-Control', 'no-store');
    res.set('Referrer-Policy', 'no-referrer');
    if (req.method === 'POST' && !igualSeguro(req.body?.csrfAuth, req.session.csrfAuth)) {
        return res.status(403).render('erro', { titulo: 'Sessão expirada', texto: 'Atualize a página e tente novamente.' });
    }
    req.session.csrfAuth ||= novoSegredo();
    res.locals.csrfAuth = req.session.csrfAuth;
    next();
}
export async function validarSessao(req, res, next) {
    if (!req.session.usuario) return next();
    try {
        const sessao = req.session.usuario;
        const usuario = await Usuario.findById(sessao.id).select('ativo tipo emailVerificado versaoSessao');
        if (!usuario?.ativo || usuario.emailVerificado === false || usuario.tipo !== sessao.tipo || (usuario.versaoSessao || 0) !== (sessao.versaoSessao || 0)) {
            return req.session.regenerate(erro => erro ? next(erro) : next());
        }
        next();
    } catch (erro) { next(erro); }
}
