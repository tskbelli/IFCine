export const perfilPublico = { tipo: 'usuario', ativo: true, emailVerificado: { $ne: false }, privacidade: 'publico', apelido: { $type: 'string' } };
export const contaSocial = { tipo: 'usuario', ativo: true, emailVerificado: { $ne: false } };
export function caminhoPerfil(pessoa) {
    return pessoa.apelido ? `/u/${pessoa.apelido}` : `/perfil/usuario/${pessoa._id || pessoa.id}`;
}
export const camposSociais = 'nome apelido privacidade fotoPerfilTipo tipo ativo emailVerificado';
export function chaveAmizade(a, b) { return [String(a).toLowerCase(), String(b).toLowerCase()].sort().join(':'); }
export function podeSolicitar(origem, destino) {
    return Boolean(origem?.ativo && origem.tipo === 'usuario' && origem.emailVerificado !== false &&
        destino?.ativo && destino.tipo === 'usuario' && destino.emailVerificado !== false &&
        destino.privacidade === 'publico' && destino.apelido && String(origem._id) !== String(destino._id));
}
export function estadoAmizade(vinculo, id) {
    if (!vinculo) return 'nenhuma';
    if (vinculo.estado === 'aceita') return 'amigos';
    return String(vinculo.origem) === String(id) ? 'enviada' : 'recebida';
}
export function filtroAcaoAmizade(acao, id, outro) {
    const _id = chaveAmizade(id, outro);
    if (acao === 'aceitar' || acao === 'recusar') return { _id, origem: outro, destino: id, estado: 'pendente' };
    if (acao === 'cancelar') return { _id, origem: id, destino: outro, estado: 'pendente' };
    if (acao === 'desfazer') return { _id, estado: 'aceita' };
    return null;
}
export function paginaSocial(valor) {
    const n = Number(valor);
    return Number.isSafeInteger(n) && n > 0 ? Math.min(n, 10000) : 1;
}
export function ordenarReviews(lista, ordem) {
    return [...lista].sort((a,b) => (ordem === 'curtidas' ? (b.totalCurtidas || 0) - (a.totalCurtidas || 0) : 0) ||
        new Date(b.createdAt || b.updatedAt || 0) - new Date(a.createdAt || a.updatedAt || 0) || String(b._id || b.id).localeCompare(String(a._id || a.id)));
}
