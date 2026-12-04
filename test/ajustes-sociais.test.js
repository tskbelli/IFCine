import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { podeVerPerfil } from '../utils/perfil.js';
import { caminhoPerfil, podeSolicitar } from '../utils/social.js';
import { criarTradutor } from '../utils/i18n.js';

const ler = nome => readFileSync(new URL('../' + nome, import.meta.url), 'utf8');
const privado = { _id: '507f1f77bcf86cd799439011', tipo: 'usuario', ativo: true, emailVerificado: true, privacidade: 'privado' };
const visitante = '507f1f77bcf86cd799439012';

test('privacidade autoriza titular e amigo aceito, não visitante ou pedido pendente', () => {
    assert.equal(podeVerPerfil(privado, privado._id), true);
    assert.equal(podeVerPerfil(privado, visitante, [privado._id]), true);
    assert.equal(podeVerPerfil(privado, visitante, []), false);
    assert.equal(podeVerPerfil(privado, null, []), false);
    assert.equal(podeVerPerfil(privado, visitante, ['507f1f77bcf86cd799439013']), false);
    assert.equal(podeVerPerfil({ ...privado, ativo: false }, visitante, [privado._id]), false);
    assert.equal(podeVerPerfil({ ...privado, tipo: 'admin', privacidade: 'publico' }, visitante, [privado._id]), false);
});

test('amigo sem apelido tem endereço de perfil e administração não recebe pedidos', () => {
    assert.equal(caminhoPerfil(privado), `/perfil/usuario/${privado._id}`);
    assert.equal(caminhoPerfil({ ...privado, apelido: 'cine' }), '/u/cine');
    assert.equal(podeSolicitar({ ...privado, _id: visitante }, { ...privado, tipo: 'admin', privacidade: 'publico', apelido: 'adm' }), false);
});

test('estrutura do catálogo mantém feed após os filmes e antes do rodapé', () => {
    const html = ler('views/catalogo/index.ejs');
    assert.ok(html.indexOf('Filmes em cartaz') < html.indexOf("include('feed.ejs'"));
    assert.ok(html.indexOf("include('feed.ejs'") < html.indexOf("include('rodape.ejs'"));
    assert.match(html, /usuarioLogado\?\.tipo === 'usuario' && typeof feed/);
});

test('desativação manual removida da interface e da rota; exclusão mantida', () => {
    for (const nome of ['views/adm/usuario/lst.ejs', 'routes/AdminRoutes.js']) {
        const codigo = ler(nome);
        assert.doesNotMatch(codigo, /\/adm\/usuario\/ativo\//);
        assert.match(codigo, /\/adm\/usuario\/del\//);
    }
    assert.doesNotMatch(ler('controllers/AdminUsuarioController.js'), /alternarAtivo/);
    assert.match(ler('controllers/AdminUsuarioController.js'), /excluindo: true/);
});

test('mensagens da privacidade e do feed possuem traduções', () => {
    assert.equal(criarTradutor('en')('Nenhuma atividade recente dos seus amigos.'), 'No recent activity from your friends.');
    assert.equal(criarTradutor('es')('As avaliações são destinadas aos usuários comuns.'), 'Las reseñas están reservadas a los usuarios comunes.');
});
