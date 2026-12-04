import { randomBytes, timingSafeEqual } from 'node:crypto';
import { GENEROS, idValido, textoCampo } from './validacao.js';
import { contemTermosInadequados } from './moderacaoAvaliacoes.js';

export const LIMITE_LISTA = 200;
export const LIMITE_IMAGEM = 2 * 1024 * 1024;
export function tokenPerfil(session) {
    if (!session.csrfPerfil) session.csrfPerfil = randomBytes(32).toString('hex');
    return session.csrfPerfil;
}
export function tokenValido(session, token) {
    return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) &&
        typeof session.csrfPerfil === 'string' && /^[a-f0-9]{64}$/.test(session.csrfPerfil) &&
        timingSafeEqual(Buffer.from(token), Buffer.from(session.csrfPerfil));
}
const lista = valor => valor == null ? [] : Array.isArray(valor) ? valor : [valor];
export function validarPerfil(body) {
    const nome = textoCampo(body.nome);
    const apelido = textoCampo(body.apelido).toLowerCase();
    const bio = textoCampo(body.bio);
    const generos = [...new Set(lista(body.generos))];
    const favoritos = [...new Set(lista(body.favoritos).filter(v => v !== '').map(v => typeof v === 'string' ? v.toLowerCase() : v))];
    const privacidade = body.privacidade;
    if (nome.length < 2 || nome.length > 80 || bio.length > 300 ||
        (apelido && !/^[a-z0-9_]{3,24}$/.test(apelido)) ||
        !['publico', 'privado'].includes(privacidade) || (privacidade === 'publico' && !apelido) ||
        !generos.every(g => GENEROS.includes(g)) || favoritos.length > 4 || !favoritos.every(idValido)) {
        throw new Error('Confira os dados do perfil.');
    }
    if ([nome, apelido, bio].some(contemTermosInadequados)) throw new Error('O perfil contém termos inadequados. Revise o texto.');
    return { nome, apelido, bio, generos, favoritos, privacidade };
}
export function tipoImagem(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12 || buffer.length > LIMITE_IMAGEM) return null;
    if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255 && buffer.at(-2) === 255 && buffer.at(-1) === 217) return 'image/jpeg';
    if (buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && buffer.subarray(12,16).toString() === 'IHDR' && buffer.subarray(-8,-4).toString() === 'IEND') return 'image/png';
    if (buffer.toString('ascii',0,4) === 'RIFF' && buffer.toString('ascii',8,12) === 'WEBP' && buffer.readUInt32LE(4) + 8 === buffer.length && ['VP8 ', 'VP8L', 'VP8X'].includes(buffer.toString('ascii',12,16))) return 'image/webp';
    return null;
}
export function podeVerPerfil(usuario, visitanteId, amigosAceitos = []) {
    if (!usuario?.ativo || usuario.tipo !== 'usuario' || usuario.emailVerificado === false) return false;
    const id = String(usuario._id || usuario.id);
    return usuario.privacidade === 'publico' || Boolean(visitanteId &&
        (id === String(visitanteId) || amigosAceitos.some(amigo => String(amigo) === id)));
}
export function estatisticas(avaliacoes) {
    const notas = avaliacoes.filter(a => a.ativo && Number.isFinite(a.nota) && a.nota >= 0.5 && a.nota <= 5 && Number.isInteger(a.nota * 2));
    return { quantidade: notas.length, media: notas.length ? notas.reduce((s,a) => s + a.nota, 0) / notas.length : 0 };
}
