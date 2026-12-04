import express from 'express';
import multer from 'multer';
import UsuarioController from '../controllers/UsuarioController.js';
import { somenteAutenticado, somenteUsuario } from '../middlewares/auth.js';
import { LIMITE_IMAGEM, tokenValido } from '../utils/perfil.js';

import { comunidade, listaSocial, amizade, pedidos } from '../controllers/SocialController.js';

import { curtir, marcarAssistido, notificacoes, totalNotificacoes, lerNotificacoes } from '../controllers/AtividadeController.js';

const router = express.Router();
const controle = new UsuarioController();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: LIMITE_IMAGEM, files: 2, fields: 25, fieldSize: 2048, parts: 27 } }).fields([{ name: 'fotoPerfil', maxCount: 1 }, { name: 'fotoCapa', maxCount: 1 }]);
function verificarToken(req, res, next) {
    if (!tokenValido(req.session, req.body?.csrfPerfil)) return res.status(403).render('erro', { titulo: 'Sessão expirada', texto: 'Atualize a página e tente novamente.' });
    next();
}
function receberImagens(req, res, next) {
    upload(req, res, erro => {
        if (!erro) return next();
        req.session.mensagem = { tipo: 'danger', texto: 'Envie uma imagem JPG, PNG ou WebP de até 2 MB.' };
        res.redirect('/perfil/editar');
    });
}
router.get('/perfil', somenteAutenticado, controle.perfil);
router.get('/perfil/editar', somenteUsuario, controle.editar);
router.post('/perfil/editar', somenteUsuario, receberImagens, verificarToken, controle.salvar);
router.post('/perfil/senha', somenteAutenticado, verificarToken, controle.senha);
router.post('/perfil/lista/:id', somenteUsuario, verificarToken, controle.lista);
router.get('/perfil/imagem/:id/:tipo', controle.imagem);
router.get('/u/:apelido', controle.publico);
router.get('/perfil/usuario/:id', controle.publico);
router.get('/perfil/usuario/:id/amigos', listaSocial);
router.get('/comunidade', comunidade);
router.get('/perfil/amigos', somenteUsuario, listaSocial);
router.get('/perfil/solicitacoes', somenteUsuario, pedidos);
router.get('/u/:apelido/amigos', listaSocial);
router.post('/perfil/amizade/:id', somenteUsuario, verificarToken, amizade);
router.post('/reviews/:id/curtida', somenteUsuario, verificarToken, curtir);
router.post('/perfil/assistido/:id', somenteUsuario, verificarToken, marcarAssistido);
router.get('/notificacoes', somenteUsuario, notificacoes);
router.get('/notificacoes/total', somenteUsuario, totalNotificacoes);
router.post('/notificacoes/ler', somenteUsuario, verificarToken, lerNotificacoes);
export default router;
