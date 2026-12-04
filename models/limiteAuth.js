import conexao from '../config/conexao.js';
const schema = new conexao.Schema({ _id: String, total: Number, expira: { type: Date, expires: 0 } }, { versionKey: false });
export default conexao.model('LimiteAuth', schema);
