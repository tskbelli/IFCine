import { extname } from 'node:path';

export function tipoCapa(nome, buffer) {
    const tipos = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
    const tipo = tipos[extname(nome).toLowerCase()];
    if (!Buffer.isBuffer(buffer) || !tipo) return null;
    const valida = (tipo === 'image/jpeg' && buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255])))
        || (tipo === 'image/png' && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
        || (tipo === 'image/webp' && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP');
    return valida ? tipo : null;
}
