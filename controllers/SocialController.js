import Usuario from '../models/usuario.js';
import conexao from '../config/conexao.js';
import Amizade from '../models/amizade.js';
import { escaparRegex, idValido } from '../utils/validacao.js';
import { podeVerPerfil } from '../utils/perfil.js';
import { perfilPublico, contaSocial, camposSociais, podeSolicitar, paginaSocial, chaveAmizade, estadoAmizade, filtroAcaoAmizade, caminhoPerfil } from '../utils/social.js';

const limite = 24;
const indisponivel = res => res.status(404).render('erro', { titulo: 'Perfil indisponível', texto: 'Este perfil não está disponível.' });
const proteger = res => res.set('Cache-Control', 'private, no-store');
export const vinculosUsuario = id => ({ $or: [{ origem: id }, { destino: id }] });
export async function idsAmigos(id) {
    const vinculos = await Amizade.find({ ...vinculosUsuario(id), estado: 'aceita' }).select('origem destino').lean();
    return vinculos.map(v => String(v.origem) === String(id) ? v.destino : v.origem);
}
export async function amigosDoVisitante(visitante) {
    return visitante?.tipo === 'usuario' ? idsAmigos(visitante.id) : [];
}
function pipeline(perfil, proprio, amigosVisitante = [], visitanteId = null) {
    return [
        { $match: { ...vinculosUsuario(perfil._id), estado: 'aceita' } },
        { $project: { pessoa: { $cond: [{ $eq: ['$origem', perfil._id] }, '$destino', '$origem'] } } },
        { $lookup: { from: Usuario.collection.name, localField: 'pessoa', foreignField: '_id', as: 'pessoa' } },
        { $unwind: '$pessoa' }, { $replaceRoot: { newRoot: '$pessoa' } },
        { $match: proprio ? contaSocial : { ...contaSocial, $or: [{ privacidade: 'publico', apelido: { $type: 'string' } }, { _id: { $in: [...amigosVisitante, ...(visitanteId ? [new conexao.Types.ObjectId(visitanteId)] : [])] } }] } },
        { $project: { nome: 1, apelido: 1, privacidade: 1, fotoPerfilTipo: 1 } }
    ];
}
export async function resumoSocial(perfil, visitante, proprio, amigosVisitante = []) {
    const [amigos, vinculo] = await Promise.all([
        Amizade.aggregate([...pipeline(perfil, proprio, amigosVisitante, visitante?.tipo === 'usuario' ? visitante.id : null), { $count: 'total' }]),
        visitante?.tipo === 'usuario' && !proprio ? Amizade.findById(chaveAmizade(visitante.id, perfil._id)).lean() : null
    ]);
    return { amigos: amigos[0]?.total || 0, estado: estadoAmizade(vinculo, visitante?.id) };
}
export async function comunidade(req, res, next) {
    proteger(res);
    try {
        const busca = typeof req.query.busca === 'string' ? req.query.busca.trim().slice(0, 80) : '';
        const pagina = paginaSocial(req.query.pagina);
        const filtro = { ...perfilPublico, ...(busca ? { $or: ['nome','apelido'].map(campo => ({ [campo]: { $regex: escaparRegex(busca.replace(/^@/, '')), $options: 'i' } })) } : {}) };
        const [pessoas,total] = await Promise.all([Usuario.find(filtro).select(camposSociais).sort({ nome: 1, _id: 1 }).skip((pagina - 1)*limite).limit(limite).lean(), Usuario.countDocuments(filtro)]);
        res.render('usuario/comunidade', { pessoas,busca,pagina,total,limite,tituloLista:'Comunidade',caminho:'/comunidade',proprio:false });
    } catch (erro) { next(erro); }
}
export async function listaSocial(req,res,next) {
    proteger(res);
    try {
        const proprio = !req.params.apelido && !req.params.id;
        const visitante = req.session.usuario;
        if (req.params.id && !idValido(req.params.id)) return indisponivel(res);
        const filtro = proprio ? { _id: visitante.id } : req.params.id ? { _id: req.params.id } : { apelido: req.params.apelido.toLowerCase() };
        const perfil = await Usuario.findOne({ ...contaSocial, ...filtro }).select(camposSociais);
        const amigosVisitante = await amigosDoVisitante(visitante);
        if (!podeVerPerfil(perfil, visitante?.id, amigosVisitante)) return indisponivel(res);
        if (!proprio && String(perfil._id) === visitante?.id) return res.redirect('/perfil/amigos');
        const pagina = paginaSocial(req.query.pagina);
        const [resultado] = await Amizade.aggregate([...pipeline(perfil,proprio,amigosVisitante,visitante?.tipo === 'usuario' ? visitante.id : null), { $facet: { pessoas:[{$sort:{nome:1,_id:1}},{$skip:(pagina-1)*limite},{$limit:limite}], total:[{$count:'n'}] } }]);
        res.render('usuario/comunidade',{ pessoas:resultado.pessoas,total:resultado.total[0]?.n||0,pagina,limite,busca:'',tituloLista:'Amigos',caminho:proprio?'/perfil/amigos':`${caminhoPerfil(perfil)}/amigos`,perfil,proprio });
    } catch(erro){next(erro);}
}
export async function pedidos(req,res,next) {
    proteger(res);
    try {
        const id=req.session.usuario.id;
        const vinculos=await Amizade.find({...vinculosUsuario(id),estado:'pendente'}).populate('origem destino',camposSociais).sort({createdAt:-1}).lean();
        const pedidos=vinculos.filter(v=>v.origem?.ativo && v.destino?.ativo && v.origem.tipo==='usuario' && v.destino.tipo==='usuario' && v.origem.emailVerificado!==false && v.destino.emailVerificado!==false).map(v=>({ pessoa:String(v.origem._id)===id?v.destino:v.origem, estado:estadoAmizade({...v,origem:v.origem._id},id) }));
        res.render('usuario/pedidos',{pedidos});
    } catch(erro){next(erro);}
}
export async function amizade(req,res,next) {
    proteger(res);
    try {
        const id=req.session.usuario.id, outro=req.params.id.toLowerCase(), acao=req.body.acao;
        if (!idValido(outro) || !['solicitar','aceitar','recusar','cancelar','desfazer'].includes(acao)) return res.sendStatus(400);
        if (id===outro) return res.sendStatus(403);
        const [origem,destino]=await Promise.all([Usuario.findOne({...contaSocial,_id:id}).select(camposSociais),Usuario.findOne({_id:outro}).select(camposSociais)]);
        if (!origem) return res.sendStatus(403);
        if (destino?.tipo === 'admin') return indisponivel(res);
        const chave=chaveAmizade(id,outro);
        if (acao==='solicitar') {
            if (!podeSolicitar(origem,destino)) return indisponivel(res);
            try { await Amizade.create({_id:chave,origem:id,destino:outro,estado:'pendente'}); } catch(erro){if(erro.code!==11000) throw erro;}
        } else {
            const filtro=filtroAcaoAmizade(acao,id,outro);
            if (acao==='aceitar') {
                if (!destino?.ativo || destino.tipo!=='usuario' || destino.emailVerificado===false) return indisponivel(res);
                await Amizade.updateOne(filtro,{$set:{estado:'aceita',aceitaEm:new Date()}});
            } else await Amizade.deleteOne(filtro);
        }
        if (['solicitar','aceitar'].includes(acao)) {
            const n=await Usuario.countDocuments({...contaSocial,_id:{$in:[id,outro]}});
            if(n!==2){await Amizade.deleteOne({_id:chave});return indisponivel(res);}
        }
        const voltar=req.body.origem;
        return res.redirect(voltar==='notificacoes'?'/notificacoes':voltar==='pedidos'?'/perfil/solicitacoes':voltar==='lista'?'/perfil/amigos':destino && (destino.privacidade==='publico' || acao==='aceitar') ? caminhoPerfil(destino) : '/perfil/solicitacoes');
    } catch(erro){next(erro);}
}
