import conexao from '../config/conexao.js';
const schema = new conexao.Schema({
    _id: String,
    origem: { type: conexao.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    destino: { type: conexao.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    estado: { type: String, enum: ['pendente', 'aceita'], default: 'pendente' },
    aceitaEm: Date
}, { timestamps: true });
schema.index({ origem: 1, estado: 1 });
schema.index({ destino: 1, estado: 1 });
export default conexao.model('Amizade', schema);
