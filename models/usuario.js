import conexao from '../config/conexao.js';

const Codigo = new conexao.Schema({
    id: String, hash: String, expira: Date, enviado: Date, tentativas: Number
}, { _id: false });
const Permissao = new conexao.Schema({ hash: String, expira: Date }, { _id: false });

const Usuario = conexao.Schema({
    nome: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    senha: { type: String, required: true, select: false },
    emailVerificado: { type: Boolean },
    tokenEmailHash: { type: String, select: false, index: true, sparse: true },
    tokenEmailExpira: { type: Date, select: false },
    emailEnviadoEm: { type: Date, select: false },
    codigoEmail: { type: Codigo, select: false },
    codigoRecuperacao: { type: Codigo, select: false },
    recuperacaoEnviadaEm: { type: Date, select: false },
    permissaoRedefinicao: { type: Permissao, select: false },
    notificacoesLidasEm: Date,
    versaoSessao: { type: Number, default: 0 },
    apelido: { type: String, trim: true, lowercase: true, unique: true, sparse: true, match: /^[a-z0-9_]{3,24}$/ },
    bio: { type: String, trim: true, maxlength: 300, default: '' },
    generos: { type: [String], default: [] },
    favoritos: [{ type: conexao.Schema.Types.ObjectId, ref: 'Filme' }],
    listaInteresses: [{ type: conexao.Schema.Types.ObjectId, ref: 'Filme' }],
    privacidade: { type: String, enum: ['publico', 'privado'], default: 'privado' },
    fotoPerfil: { type: Buffer, select: false },
    fotoPerfilTipo: String,
    fotoCapa: { type: Buffer, select: false },
    fotoCapaTipo: String,
    tipo: { type: String, enum: ['usuario', 'admin'], default: 'usuario' },
    excluindo: { type: Boolean, default: false },
    ativo: { type: Boolean, default: true },
    dataCadastro: { type: Date, default: Date.now }
});

export default conexao.model('Usuario', Usuario);
