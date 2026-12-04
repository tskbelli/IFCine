import test from 'node:test';
import assert from 'node:assert/strict';
import { validarPerfil, tipoImagem, podeVerPerfil, estatisticas, tokenPerfil, tokenValido, LIMITE_IMAGEM } from '../utils/perfil.js';
import { criarTradutor } from '../utils/i18n.js';

const id = '507f1f77bcf86cd799439011';
const dados = { nome: 'Maria Silva', apelido: 'MariaCine', bio: 'Adoro cinema', generos: ['Drama'], favoritos: [id,'','',''], privacidade: 'publico' };
test('perfil normaliza apelido e ignora espaços vazios dos quatro favoritos', () => {
    assert.deepEqual(validarPerfil(dados), { ...dados, apelido: 'mariacine', favoritos: [id] });
    assert.deepEqual(validarPerfil({ ...dados, favoritos: [id,id] }).favoritos, [id]);
    assert.deepEqual(validarPerfil({ ...dados, privacidade: 'privado', apelido: '', favoritos: undefined }).favoritos, []);
});
test('validação impede nomes, bios, gêneros, favoritos e privacidade inválidos', () => {
    for (const alteracao of [{ nome: 'x' }, { bio: 'a'.repeat(301) }, { apelido: '<script>' }, { apelido: '' }, { generos: ['inválido'] }, { favoritos: ['x'] }, { favoritos: [1] }, { favoritos: Array.from({length:5},(_,i)=>String(i).repeat(24)) }, { privacidade: 'admin' }]) assert.throws(()=>validarPerfil({...dados,...alteracao}), /Confira/);
    assert.throws(()=>validarPerfil({...dados,bio:'vai tomar no cu'}), /inadequados/);
});
test('imagem aceita assinaturas JPG, PNG e WebP, não SVG nem arquivo excedente', () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR9sAAAAASUVORK5CYII=','base64');
    assert.equal(tipoImagem(png),'image/png');
    assert.equal(tipoImagem(Buffer.from([255,216,255,0,0,0,0,0,0,0,255,217])), 'image/jpeg');
    const webp = Buffer.alloc(20); webp.write('RIFF'); webp.writeUInt32LE(12,4); webp.write('WEBPVP8 ',8);
    assert.equal(tipoImagem(webp), 'image/webp');
    assert.equal(tipoImagem(Buffer.from('<svg onload="alert(1)"></svg>')), null);
    assert.equal(tipoImagem(Buffer.alloc(LIMITE_IMAGEM+1)), null);
    assert.equal(tipoImagem(png.subarray(0,20)), null);
});
test('perfil privado e fotos só acessíveis pelo dono; conta desativada indisponível', () => {
    const perfil = {_id:id, ativo:true, tipo:'usuario', privacidade:'privado'};
    assert.equal(podeVerPerfil(perfil,id),true);
    assert.equal(podeVerPerfil(perfil,'outro'),false);
    assert.equal(podeVerPerfil(perfil,'outro',[id]),true);
    assert.equal(podeVerPerfil(perfil,undefined,[id]),false);
    assert.equal(podeVerPerfil({...perfil,tipo:'admin',privacidade:'publico'},'outro',[id]),false);
    assert.equal(podeVerPerfil({...perfil,emailVerificado:false},'outro',[id]),false);
    assert.equal(podeVerPerfil({...perfil,ativo:false},'outro',[id]),false);
    assert.equal(podeVerPerfil({...perfil,privacidade:'publico'},undefined),true);
    assert.equal(podeVerPerfil({...perfil,ativo:false,privacidade:'publico'},id),false);
    assert.equal(podeVerPerfil({_id:id,ativo:true},'outro'),false);
});
test('estatísticas consideram avaliações publicadas com notas válidas', () => {
    assert.deepEqual(estatisticas([{ativo:true,nota:5},{ativo:true,nota:3.5},{ativo:false,nota:1},{ativo:true,nota:4.7}]),{quantidade:2,media:4.25});
    assert.deepEqual(estatisticas([]),{quantidade:0,media:0});
});
test('token de edição é vinculado à sessão', () => {
    const sessao = {}, outra = {};
    const token = tokenPerfil(sessao);
    assert.equal(tokenPerfil(sessao),token);
    assert.equal(tokenValido(sessao,token),true);
    tokenPerfil(outra);
    assert.equal(tokenValido(outra,token),false);
    assert.equal(tokenValido(sessao, ['a']),false);
    assert.equal(tokenValido(sessao, 'x'.repeat(64)),false);
});
test('textos novos estão traduzidos nos três idiomas', () => {
    assert.equal(criarTradutor('pt-BR')('Filmes favoritos'),'Filmes favoritos');
    assert.equal(criarTradutor('en')('Filmes favoritos'),'Favorite films');
    assert.equal(criarTradutor('es')('Filme {numero}',{numero:2}),'Película 2');
});
