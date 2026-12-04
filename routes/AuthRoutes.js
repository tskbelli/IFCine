import express from 'express';
import AuthController from '../controllers/AuthController.js';
import { somenteVisitante } from '../middlewares/auth.js';

import { protegerAuth } from '../middlewares/segurancaAuth.js';

const router = express.Router();
const controle = new AuthController();

router.get('/login', somenteVisitante, protegerAuth, controle.abrirLogin);
router.post('/login', somenteVisitante, protegerAuth, controle.entrar);
router.get('/cadastro', somenteVisitante, protegerAuth, controle.abrirCadastro);
router.post('/cadastro', somenteVisitante, protegerAuth, controle.cadastrar);
router.get('/adm/login', somenteVisitante, protegerAuth, controle.abrirLoginAdmin);
router.post('/adm/login', somenteVisitante, protegerAuth, controle.entrar);
router.get('/verificar-email', somenteVisitante, protegerAuth, controle.abrirVerificacao);
router.post('/verificar-email', somenteVisitante, protegerAuth, controle.verificar);
router.get('/reenviar-email', somenteVisitante, protegerAuth, controle.abrirReenvio);
router.post('/reenviar-email', somenteVisitante, protegerAuth, controle.reenviar);
router.get('/recuperar-senha', somenteVisitante, protegerAuth, controle.abrirRecuperacao);
router.post('/recuperar-senha', somenteVisitante, protegerAuth, controle.recuperar);
router.get('/recuperar-senha/codigo', somenteVisitante, protegerAuth, controle.abrirCodigoRecuperacao);
router.post('/recuperar-senha/codigo', somenteVisitante, protegerAuth, controle.validarRecuperacao);
router.get('/redefinir-senha', somenteVisitante, protegerAuth, controle.abrirRedefinicao);
router.post('/redefinir-senha', somenteVisitante, protegerAuth, controle.redefinir);
router.get('/senha-alterada', somenteVisitante, protegerAuth, controle.abrirSenhaAlterada);
router.post('/logout', controle.sair);

export default router;
