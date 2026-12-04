import express from 'express';
import multer from 'multer';
import { tipoCapa } from '../utils/capa.js';
import FilmeController from '../controllers/FilmeController.js';
import { somenteAdmin } from '../middlewares/auth.js';

const router = express.Router();
const controle = new FilmeController();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }
});

function validarImagem(req, res, next) {
    if (!req.file) return next();
    const tipo = tipoCapa(req.file.originalname, req.file.buffer);
    if (!tipo) return next(new Error('O arquivo enviado não corresponde a uma imagem JPG, PNG ou WebP.'));
    req.file.mimetype = tipo;
    next();
}

router.get('/adm/filme/add', somenteAdmin, controle.openAdd);
router.post('/adm/filme/add', somenteAdmin, upload.single('capa'), validarImagem, controle.add);
router.get('/adm/filme/lst', somenteAdmin, controle.list);
router.get('/adm/filme/edt/:id', somenteAdmin, controle.openEdt);
router.post('/adm/filme/edt/:id', somenteAdmin, upload.single('capa'), validarImagem, controle.edt);
router.post('/adm/filme/ativo/:id', somenteAdmin, controle.alternar);
router.post('/adm/filme/del/:id', somenteAdmin, controle.del);

export default router;
