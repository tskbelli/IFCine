import conexao from '../config/conexao.js';
const schema = new conexao.Schema({
    _id: String,
    usuario: { type: conexao.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    avaliacao: { type: conexao.Schema.Types.ObjectId, ref: 'Avaliacao', required: true },
    autor: { type: conexao.Schema.Types.ObjectId, ref: 'Usuario', required: true }
}, { timestamps: true });
schema.index({ avaliacao: 1 });
schema.index({ autor: 1, createdAt: -1 });
schema.index({ usuario: 1 });
export default conexao.model('Curtida', schema);
