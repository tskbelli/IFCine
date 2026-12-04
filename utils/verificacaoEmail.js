import { randomBytes, createHash } from 'node:crypto';

export const intervaloReenvio = 60_000;
export function hashToken(token) {
    return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) ? createHash('sha256').update(token).digest('hex') : null;
}
export function novaVerificacao(agora = Date.now()) {
    const token = randomBytes(32).toString('hex');
    return { token, campos: { tokenEmailHash: hashToken(token), tokenEmailExpira: new Date(agora + 24 * 60 * 60 * 1000), emailEnviadoEm: new Date(agora) } };
}
export function exigeVerificacao(usuario) {
    return usuario.emailVerificado === false;
}
export function filtroToken(token, agora = new Date()) {
    const hash = hashToken(token);
    return hash ? { tokenEmailHash: hash, tokenEmailExpira: { $gt: agora }, emailVerificado: false, ativo: true } : null;
}
