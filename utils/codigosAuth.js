import { randomInt, randomBytes, createHmac, timingSafeEqual } from 'node:crypto';

export const validade = 10 * 60_000;
export const intervalo = 60_000;
export const maxTentativas = 5;
export const senhaValida = senha => typeof senha === 'string' && senha.length >= 6 && Buffer.byteLength(senha) <= 72;
export const codigoValido = codigo => typeof codigo === 'string' && /^\d{6}$/.test(codigo);
export const novoSegredo = () => randomBytes(32).toString('hex');
export function hashCodigo(finalidade, email, id, codigo, chave = process.env.AUTH_CODE_SECRET || process.env.GMAIL_CLIENT_SECRET) {
    if (!chave) throw new Error('Configure AUTH_CODE_SECRET ou GMAIL_CLIENT_SECRET.');
    return createHmac('sha256', chave).update(JSON.stringify([finalidade, email, id, codigo])).digest('hex');
}
export function gerarCodigo(finalidade, email, agora = Date.now(), chave) {
    const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const id = novoSegredo();
    return { codigo, dados: { id, hash: hashCodigo(finalidade, email, id, codigo, chave), expira: new Date(agora + validade), enviado: new Date(agora), tentativas: 0 } };
}
export function filtroCodigo(campo, id, agora = new Date()) {
    return { [`${campo}.id`]: id, [`${campo}.expira`]: { $gt: agora }, [`${campo}.tentativas`]: { $lt: maxTentativas } };
}
export function igualSeguro(a, b) {
    return typeof a === 'string' && typeof b === 'string' && /^[a-f0-9]{64}$/.test(a) && /^[a-f0-9]{64}$/.test(b) && timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}
