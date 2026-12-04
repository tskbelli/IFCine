import Usuario from '../models/usuario.js';
import Filme from '../models/filme.js';
import Avaliacao from '../models/avaliacao.js';
import Curtida from '../models/curtida.js';
import Assistido from '../models/assistido.js';
import Amizade from '../models/amizade.js';
import { idsAmigos, vinculosUsuario, amigosDoVisitante } from './SocialController.js';
import { podeVerPerfil } from '../utils/perfil.js';
import { contaSocial, camposSociais } from '../utils/social.js';
import { idValido } from '../utils/validacao.js';
import conexao from '../config/conexao.js';

const obj = id => new conexao.Types.ObjectId(id);
const proteger = res => res.set('Cache-Control','private, no-store');
const reviewsAtivas = { ativo:true, duplicadaDe:null };
const atorAtivo = { 'ator.ativo':true,'ator.tipo':'usuario','ator.emailVerificado':{$ne:false} };
function lookupAtor(campo) { return [{$lookup:{from:Usuario.collection.name,localField:campo,foreignField:'_id',as:'ator'}},{$unwind:'$ator'},{$match:atorAtivo}]; }
export async function dadosCurtidas(reviews, visitante) {
    if (!reviews.length) return;
    const ids = reviews.map(a=>a._id);
    const resultados=await Curtida.aggregate([{$match:{avaliacao:{$in:ids}}},...lookupAtor('usuario'),{$group:{_id:'$avaliacao',total:{$sum:1},minha:{$max:{$eq:['$usuario',visitante?obj(visitante):null]}}}}]);
    const mapa=new Map(resultados.map(a=>[String(a._id),a]));
    for(const a of reviews){const r=mapa.get(String(a._id));a.totalCurtidas=r?.total||0;a.curtidaMinha=Boolean(r?.minha);}
}
export async function curtir(req,res,next){
    proteger(res);
    try{
        const id=req.session.usuario.id, review=req.params.id.toLowerCase(), acao=req.body.acao;
        if(!idValido(review)||!['curtir','descurtir'].includes(acao))return res.sendStatus(400);
        const a=await Avaliacao.findOne({_id:review,...reviewsAtivas}).select('usuario filme');
        if (!await Usuario.exists({...contaSocial,_id:id})) return res.sendStatus(403);
        if(!a || !await Filme.exists({_id:a.filme,ativo:true})) return res.sendStatus(404);
        const autorPerfil = await Usuario.findOne({...contaSocial,_id:a.usuario}).select(camposSociais);
        if (!podeVerPerfil(autorPerfil,id,await amigosDoVisitante(req.session.usuario))) return res.sendStatus(404);
        if(String(a.usuario)===id)return res.sendStatus(403);
        const chave=`${id}:${review}`;
        if(acao==='curtir'){
            try{await Curtida.create({_id:chave,usuario:id,avaliacao:review,autor:a.usuario});}catch(erro){if(erro.code!==11000)throw erro;}
            const [usuario,avaliacao,filme,autor]=await Promise.all([Usuario.exists({...contaSocial,_id:id}),Avaliacao.exists({_id:review,...reviewsAtivas}),Filme.exists({_id:a.filme,ativo:true}),Usuario.findOne({...contaSocial,_id:a.usuario}).select(camposSociais)]);
            if(!usuario||!avaliacao||!filme||!podeVerPerfil(autor,id,await amigosDoVisitante(req.session.usuario))){await Curtida.deleteOne({_id:chave});return res.sendStatus(404);}
        }else await Curtida.deleteOne({_id:chave});
        const resumo={_id:a._id};await dadosCurtidas([resumo],id);
        if(req.get('Accept')?.includes('application/json'))return res.json({total:resumo.totalCurtidas,curtida:resumo.curtidaMinha});
        return res.redirect(req.body.origem==='feed'?'/':req.body.origem==='perfil'?'/perfil':`/filmes/${a.filme}#review-${review}`);
    }catch(erro){next(erro);}
}
export async function marcarAssistido(req,res,next){
    proteger(res);
    try{
        const id=req.session.usuario.id,filme=req.params.id.toLowerCase(),acao=req.body.acao;
        if(!idValido(filme)||!['marcar','remover'].includes(acao))return res.sendStatus(400);
        const chave=`${id}:${filme}`;
        if(acao==='marcar'){
            if(!await Filme.exists({_id:filme,ativo:true}))return res.sendStatus(404);
            try{await Assistido.create({_id:chave,usuario:id,filme});}catch(erro){if(erro.code!==11000)throw erro;}
            if(!await Usuario.exists({...contaSocial,_id:id})||!await Filme.exists({_id:filme,ativo:true})){await Assistido.deleteOne({_id:chave});return res.sendStatus(404);}
        }else await Assistido.deleteOne({_id:chave});
        res.redirect(`/filmes/${filme}`);
    }catch(erro){next(erro);}
}
export async function feedAmigos(visitante){
    if(visitante?.tipo!=='usuario')return null;
    const ids=await idsAmigos(visitante.id);
    const pessoas=await Usuario.find({...contaSocial,_id:{$in:ids}}).select(camposSociais).lean();
    const amigos=pessoas.map(p=>p._id);
    const mapa=new Map(pessoas.map(p=>[String(p._id),p]));
    const [reviews,assistidos]=await Promise.all([
        Avaliacao.find({usuario:{$in:amigos},...reviewsAtivas}).sort({updatedAt:-1,_id:-1}).populate({path:'filme',match:{ativo:true}}).limit(100),
        Assistido.find({usuario:{$in:amigos}}).sort({createdAt:-1,_id:-1}).populate({path:'filme',match:{ativo:true}}).limit(100)
    ]);
    const visiveis=reviews.filter(a=>a.filme&&mapa.has(String(a.usuario)));
    await dadosCurtidas(visiveis,visitante.id);
    const pares=new Map(visiveis.map(a=>[`${a.usuario}:${a.filme._id}`,new Date(a.updatedAt||a.createdAt)]));
    const atividades=[...visiveis.map(a=>({review:a,filme:a.filme,pessoa:mapa.get(String(a.usuario)),data:a.updatedAt||a.createdAt})),...assistidos.filter(a=>a.filme&&mapa.has(String(a.usuario))&&(!pares.has(`${a.usuario}:${a.filme._id}`)||pares.get(`${a.usuario}:${a.filme._id}`)<new Date(a.createdAt))).map(a=>({filme:a.filme,pessoa:mapa.get(String(a.usuario)),data:a.createdAt}))];
    return {temAmigos:pessoas.length>0,atividades:atividades.sort((a,b)=>new Date(b.data)-new Date(a.data)).slice(0,30)};
}
export async function historicoAssistidos(id){
    return (await Assistido.find({usuario:id}).sort({createdAt:-1}).populate({path:'filme',match:{ativo:true}}).limit(100)).filter(a=>a.filme);
}
// Notificações derivadas dos vínculos e curtidas reais: cancelamento, recusa e descurtida removem eventos obsoletos.
async function eventos(id,lidasEm,contar=false){
    const uid=obj(id), depois=lidasEm||new Date(0);
    const final=contar?[{$match:{data:{$gt:depois}}},{$count:'total'}]:[{$sort:{data:-1,_id:-1}},{$limit:50},{$project:{data:1,tipo:1,filme:1,avaliacao:1,'ator._id':1,'ator.nome':1,'ator.apelido':1,'ator.privacidade':1,'ator.fotoPerfilTipo':1}}];
    const amizade=[{$match:{$or:[{destino:uid,estado:'pendente'},{origem:uid,estado:'aceita'}]}},{$set:{atorId:{$cond:[{$eq:['$estado','pendente']},'$origem','$destino']},tipo:{$cond:[{$eq:['$estado','pendente']},'pedido','aceita']},data:{$cond:[{$eq:['$estado','pendente']},'$createdAt','$aceitaEm']}}},...lookupAtor('atorId')];
    const likes=[{$match:{autor:uid}},...lookupAtor('usuario'),{$lookup:{from:Avaliacao.collection.name,localField:'avaliacao',foreignField:'_id',as:'review'}},{$unwind:'$review'},{$match:{'review.ativo':true,'review.duplicadaDe':null,'review.usuario':uid}},{$lookup:{from:Filme.collection.name,localField:'review.filme',foreignField:'_id',as:'filmeDoc'}},{$unwind:'$filmeDoc'},{$match:{'filmeDoc.ativo':true}},{$set:{tipo:'curtida',data:'$createdAt',filme:'$review.filme'}}];
    const [a,b]=await Promise.all([Amizade.aggregate([...amizade,...final]),Curtida.aggregate([...likes,...final])]);
    if(contar)return (a[0]?.total||0)+(b[0]?.total||0);
    return [...a,...b].sort((x,y)=>new Date(y.data)-new Date(x.data)).slice(0,50).map(n=>({...n,lida:new Date(n.data)<=depois}));
}
export async function notificacoes(req,res,next){
    proteger(res);
    try{const u=await Usuario.findById(req.session.usuario.id).select('notificacoesLidasEm');const agora=new Date();const lista=await eventos(u._id,u.notificacoesLidasEm);const amigos=await amigosDoVisitante(req.session.usuario);const ids=new Set(amigos.map(String));for(const n of lista)n.perfilVisivel=n.ator.privacidade==='publico'||ids.has(String(n.ator._id));res.render('usuario/notificacoes',{notificacoes:lista,ate:agora.toISOString()});}catch(erro){next(erro);}
}
export async function totalNotificacoes(req,res,next){
    proteger(res);
    try{const u=await Usuario.findById(req.session.usuario.id).select('notificacoesLidasEm');if(!u)return res.sendStatus(403);res.json({total:await eventos(u._id,u.notificacoesLidasEm,true)});}catch(erro){next(erro);}
}
export async function lerNotificacoes(req,res,next){
    proteger(res);
    try{const data=typeof req.body.ate==='string'?new Date(req.body.ate):new Date(NaN);if(!Number.isFinite(+data)||data>new Date())return res.sendStatus(400);await Usuario.updateOne({_id:req.session.usuario.id},{$max:{notificacoesLidasEm:data}});res.redirect('/notificacoes');}catch(erro){next(erro);}
}
export async function limparUsuario(id){
    const reviews=await Avaliacao.find({usuario:id}).distinct('_id');
    await Promise.all([Amizade.deleteMany(vinculosUsuario(id)),Curtida.deleteMany({$or:[{usuario:id},{autor:id},{avaliacao:{$in:reviews}}]}),Assistido.deleteMany({usuario:id})]);
}
export async function limparFilme(id){const reviews=await Avaliacao.find({filme:id}).distinct('_id');await Promise.all([Curtida.deleteMany({avaliacao:{$in:reviews}}),Assistido.deleteMany({filme:id})]);}

export async function retirarParticipacaoSocial(id){await Promise.all([Amizade.deleteMany(vinculosUsuario(id)),Curtida.deleteMany({usuario:id})]);}
