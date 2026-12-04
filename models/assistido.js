import conexao from '../config/conexao.js';
const schema = new conexao.Schema({
    _id: String,
    usuario: { type: conexao.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    filme: { type: conexao.Schema.Types.ObjectId, ref: 'Filme', required: true }
}, { timestamps: true });
schema.index({ usuario: 1, createdAt: -1 });
schema.index({ filme: 1 });
export default conexao.model('Assistido', schema);
