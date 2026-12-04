import { createHash } from 'node:crypto';
import Limite from '../models/limiteAuth.js';

export async function permitir(tipo, chave, limite, janela, agora = Date.now()) {
    const inicio = Math.floor(agora / janela) * janela;
    const id = createHash('sha256').update(JSON.stringify([tipo, chave, inicio])).digest('hex');
    const incremento = { $inc: { total: 1 }, $setOnInsert: { expira: new Date(inicio + janela) } };
    let registro;
    try { registro = await Limite.findOneAndUpdate({ _id: id }, incremento, { upsert: true, new: true }); }
    catch (erro) {
        if (erro.code !== 11000) throw erro;
        registro = await Limite.findOneAndUpdate({ _id: id }, incremento, { new: true });
    }
    return registro.total <= limite;
}
