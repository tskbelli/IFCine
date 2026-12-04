import { tokenPerfil } from '../utils/perfil.js';
import { formatarDuracao, separarDuracao } from '../utils/duracao.js';
import { GENEROS } from '../utils/validacao.js';
import { obterIdioma, criarTradutor, criarTradutorMensagem, dicionarioParaCliente } from '../utils/i18n.js';
import { formatarNota, preenchimentoEstrelas } from '../utils/notas.js';

export default function variaveisLocais(req, res, next) {
    const idioma = obterIdioma(req.headers.cookie);
    res.locals.idioma = idioma;
    res.locals.t = criarTradutor(idioma);
    res.locals.traduzirMensagem = criarTradutorMensagem(idioma);
    res.locals.dicionarioCliente = dicionarioParaCliente(idioma);
    res.locals.formatarNota = nota => idioma === 'pt-BR' ? formatarNota(nota) :
        typeof nota === 'number' && Number.isFinite(nota) && nota > 0 ? nota.toLocaleString(idioma, { maximumFractionDigits: 1 }) : '—';
    res.locals.preenchimentoEstrelas = preenchimentoEstrelas;
    res.locals.formatarDuracao = formatarDuracao;
    res.locals.separarDuracao = separarDuracao;
    res.locals.generosPermitidos = GENEROS;
    res.locals.csrfPerfil = req.session.usuario ? tokenPerfil(req.session) : '';
    res.locals.usuarioLogado = req.session.usuario || null;
    res.locals.mensagem = req.session.mensagem || null;
    if (req.path !== '/notificacoes/total') delete req.session.mensagem;
    next();
}
