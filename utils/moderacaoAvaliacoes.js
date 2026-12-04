import { blacklistAvaliacoes, mascarasAvaliacoes } from '../config/blacklistAvaliacoes.js';

export const MENSAGEM_MODERACAO = 'Não foi possível publicar sua avaliação, pois ela contém termos inadequados. Revise seu texto e tente novamente.';

// A normalização é usada somente para a comparação, nunca para alterar o comentário.
const semelhantes = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', і: 'i', ј: 'j', ѕ: 's', α: 'a', ο: 'o', ρ: 'p', ι: 'i' };
const substituicoes = { a: '4@', e: '3€', i: '1!|', l: '1|', o: '0', s: '5$', t: '7+', b: '8', g: '69', z: '2', u: 'μ' };

function normalizar(texto) {
    return texto.normalize('NFKD').toLowerCase()
        .replace(/[\p{M}\p{Cf}]/gu, '')
        .replace(/[аеорсхуіјѕαορι]/gu, (letra) => semelhantes[letra]);
}

function escapar(texto) {
    return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Separadores internos limitados para reconhecer "p.u.t.a", "p u t a" e números
// intercalados, sem juntar fragmentos de palavras normais nem usar padrões ilimitados.
const intervalo = '[^\\p{L}]{0,8}';

function padraoLetra(letra) {
    const literal = escapar(letra);
    const alternativas = substituicoes[letra];
    return alternativas ? `(?:${literal}+|[${alternativas}])` : `${literal}+`;
}

function compilarTermo(termo) {
    const partes = normalizar(termo).split(/\s+/u).filter(Boolean);
    const padrao = partes.map((parte) => [...parte].map(padraoLetra).join(intervalo)).join(intervalo);
    return new RegExp(`(?<!\\p{L})${padrao}(?!\\p{L})`, 'u');
}

function compilarMascara(termo) {
    const padrao = [...normalizar(termo)].map((letra) => letra === '*' ? '[*#•●×_]{1,8}' : padraoLetra(letra)).join('');
    return new RegExp(`(?<!\\p{L})${padrao}(?!\\p{L})`, 'u');
}

const padroes = [...new Set(blacklistAvaliacoes.map(normalizar))].map(compilarTermo)
    .concat(mascarasAvaliacoes.map(compilarMascara));

export function contemTermosInadequados(comentario) {
    if (typeof comentario !== 'string' || !comentario.trim()) return false;
    const texto = normalizar(comentario);
    return padroes.some((padrao) => padrao.test(texto));
}
