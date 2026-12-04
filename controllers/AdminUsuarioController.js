import Usuario from '../models/usuario.js';
import Avaliacao from '../models/avaliacao.js';
import { limparUsuario, retirarParticipacaoSocial } from './AtividadeController.js';
import { escaparRegex, idValido } from '../utils/validacao.js';

export default class AdminUsuarioController {
    constructor(caminhoBase = 'adm/usuario/') {
        this.list = async (req, res) => {
            try {
                const filtro = typeof req.query.filtro === 'string' ? req.query.filtro.trim().slice(0, 100) : '';
                const consulta = filtro ? {
                    $or: [
                        { nome: { $regex: escaparRegex(filtro), $options: 'i' } },
                        { email: { $regex: escaparRegex(filtro), $options: 'i' } }
                    ]
                } : {};
                const usuarios = await Usuario.find(consulta).sort({ dataCadastro: -1 });
                res.render(caminhoBase + 'lst', { usuarios, filtro });
            } catch (erro) {
                console.error(erro);
                res.status(500).render('erro', { titulo: 'Erro nos usuários', texto: 'Não foi possível carregar a lista.' });
            }
        };

        this.alternarTipo = async (req, res) => {
            try {
                if (req.params.id.toLowerCase() === req.session.usuario.id) {
                    req.session.mensagem = { tipo: 'warning', texto: 'Você não pode alterar o próprio nível de acesso.' };
                    return res.redirect('/adm/usuario/lst');
                }

                const usuario = await Usuario.findOne({ _id: req.params.id, excluindo: { $ne: true } });
                if (usuario) {
                    usuario.tipo = usuario.tipo === 'admin' ? 'usuario' : 'admin';
                    const resultado = await Usuario.updateOne({ _id: usuario._id, excluindo: { $ne: true } }, { $set: { tipo: usuario.tipo } });
                    if (resultado.modifiedCount && usuario.tipo === 'admin') await retirarParticipacaoSocial(usuario._id);
                    req.session.mensagem = { tipo: 'success', texto: 'Nível de acesso atualizado.' };
                }
            } catch (erro) {
                console.error(erro);
                req.session.mensagem = { tipo: 'danger', texto: 'Não foi possível alterar o nível de acesso.' };
            }
            res.redirect('/adm/usuario/lst');
        };
        this.excluir = async (req, res) => {
            const id = req.params.id;
            const voltar = '/adm/usuario/lst';
            if (!idValido(id) || id.toLowerCase() === req.session.usuario.id) return res.sendStatus(403);
            try {
                // Desativa antes de limpar vínculos. Se a limpeza falhar, a operação pode ser repetida.
                const conta = await Usuario.findOneAndUpdate({ _id: id, tipo: 'usuario' }, { $set: { ativo: false, excluindo: true } }, { new: true });
                if (!conta) {
                    req.session.mensagem = { tipo: 'warning', texto: 'Não é permitido excluir contas administrativas.' };
                    return res.redirect(voltar);
                }
                await limparUsuario(conta._id);
                await Avaliacao.deleteMany({ usuario: conta._id });
                await Usuario.deleteOne({ _id: conta._id, tipo: 'usuario', excluindo: true });
                req.session.mensagem = { tipo: 'success', texto: 'Usuário excluído com sucesso.' };
            } catch (erro) {
                console.error(erro);
                req.session.mensagem = { tipo: 'danger', texto: 'Não foi possível concluir a exclusão. Tente novamente.' };
            }
            return res.redirect(voltar);
        };
    }
}
