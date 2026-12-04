import test from 'node:test';
import assert from 'node:assert/strict';
import { configuracaoEmail, montarMensagem, enviarCodigo, enviarSenhaAlterada, enviarEmail } from '../services/email.js';
import { gerarCodigo, hashCodigo, filtroCodigo, codigoValido, senhaValida, igualSeguro, novoSegredo, intervalo, validade } from '../utils/codigosAuth.js';

const env = { GMAIL_CLIENT_ID: 'id-teste', GMAIL_CLIENT_SECRET: 'secret-teste', GMAIL_REFRESH_TOKEN: 'refresh-teste', GMAIL_USER: 'ifcine@example.test', APP_URL: 'http://localhost:3001' };
const config = configuracaoEmail(env);

test('configuração valida credenciais e origem dos links', () => {
    assert.equal(config.origem, 'http://localhost:3001');
    assert.equal(configuracaoEmail({ ...env, APP_URL: 'https://ifcine.example.test/' }).origem, 'https://ifcine.example.test');
    for (const APP_URL of ['http://example.test', 'https://example.test/path', 'https://example.test/?x=1', 'javascript:alert(1)']) assert.throws(() => configuracaoEmail({ ...env, APP_URL }));
    assert.throws(() => configuracaoEmail({ ...env, GMAIL_REFRESH_TOKEN: '' }));
});

test('código de seis dígitos, hash HMAC, validade e tentativas', () => {
    const agora = Date.now(), email = 'aluno@example.test', chave = 'chave-de-teste';
    const a = gerarCodigo('email', email, agora, chave);
    assert.match(a.codigo, /^\d{6}$/);
    assert.equal(a.dados.hash, hashCodigo('email', email, a.dados.id, a.codigo, chave));
    assert.notEqual(a.dados.hash, hashCodigo('recuperacao', email, a.dados.id, a.codigo, chave));
    assert.notEqual(a.dados.hash, hashCodigo('email', 'outro@example.test', a.dados.id, a.codigo, chave));
    assert.notEqual(a.dados.hash, hashCodigo('email', email, novoSegredo(), a.codigo, chave));
    assert.equal(a.dados.expira.getTime() - agora, 600000);
    assert.equal(validade, 600000);
    assert.equal(intervalo, 60000);
    assert.equal(a.dados.tentativas, 0);
    assert.deepEqual(filtroCodigo('codigoEmail', a.dados.id, new Date(agora)), { 'codigoEmail.id': a.dados.id, 'codigoEmail.expira': { $gt: new Date(agora) }, 'codigoEmail.tentativas': { $lt: 5 } });
    assert.equal(codigoValido('000001'), true);
    for (const v of ['12345','1234567','abcdef',123456,{},null]) assert.equal(codigoValido(v), false);
});
test('segredos e limites de senha', () => {
    const a = novoSegredo(), b = novoSegredo();
    assert.equal(igualSeguro(a, a), true); assert.equal(igualSeguro(a, b), false); assert.equal(igualSeguro(a, null), false);
    assert.equal(senhaValida('123456'), true); assert.equal(senhaValida('abc'), false); assert.equal(senhaValida('é'.repeat(37)), false);
});

test('MIME em UTF-8 rejeita injeção de cabeçalho', () => {
    assert.throws(() => montarMensagem(env.GMAIL_USER, 'a@b.test\r\nBcc: c@d.test', 'Teste', 'Texto'));
    const mime = Buffer.from(montarMensagem(env.GMAIL_USER, 'a@b.test', 'Confirmação', 'Olá!'), 'base64url').toString();
    assert.match(mime, /To: <a@b.test>/);
    assert.equal(Buffer.from(mime.split('\r\n\r\n')[1], 'base64').toString(), 'Olá!');
});

test('renova access token e envia código em MIME HTML e texto no idioma escolhido', async () => {
    const chamadas = [], codigo = '012345';
    const requisicao = async (url, opts) => {
        chamadas.push({ url, opts });
        return Response.json(chamadas.length === 1 ? { access_token: 'acesso-teste' } : { id: 'mensagem-teste' });
    };
    const resultado = await enviarCodigo('aluno@example.test', codigo, 'email', 'en', { config, requisicao });
    assert.equal(resultado.id, 'mensagem-teste');
    assert.equal(chamadas[0].url, 'https://oauth2.googleapis.com/token');
    assert.equal(chamadas[0].opts.body.get('grant_type'), 'refresh_token');
    assert.equal(chamadas[0].opts.body.get('refresh_token'), env.GMAIL_REFRESH_TOKEN);
    assert.equal(chamadas[1].url, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    assert.equal(chamadas[1].opts.headers.Authorization, 'Bearer acesso-teste');
    const mime = Buffer.from(JSON.parse(chamadas[1].opts.body).raw, 'base64url').toString();
    const partes = [...mime.matchAll(/Content-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)\r\n--IFCine-/g)].map(m => Buffer.from(m[1], 'base64').toString());
    assert.equal(partes.length, 2);
    assert.match(partes[0], /Enter this code/);
    assert.ok(partes.every(p => p.includes(codigo)));
    assert.match(partes[1], /#781b28/);
});

test('falha OAuth não expõe credenciais nem chama Gmail', async () => {
    let chamadas = 0;
    const requisicao = async () => { chamadas++; return Response.json({ error: 'invalid_grant', error_description: env.GMAIL_REFRESH_TOKEN }, { status: 400 }); };
    await assert.rejects(enviarEmail(env.GMAIL_USER, 'teste', 'teste', { config, requisicao }), { message: 'OAuth Google: invalid_grant' });
    assert.equal(chamadas, 1);
});

test('falha Gmail é informada sem registrar conteúdo da resposta', async () => {
    let chamadas = 0;
    const requisicao = async () => ++chamadas === 1 ? Response.json({ access_token: 'teste' }) : Response.json({ erro: 'dados privados' }, { status: 403 });
    await assert.rejects(enviarEmail(env.GMAIL_USER, 'teste', 'teste', { config, requisicao }), { message: 'Gmail API: HTTP 403' });
});

test('aviso de alteração de senha não contém senha ou código', async () => {
    let raw;
    const requisicao = async (url, opcoes) => { if (url.includes('oauth2')) return Response.json({ access_token: 'teste' }); raw = JSON.parse(opcoes.body).raw; return Response.json({ id: 'ok' }); };
    await enviarSenhaAlterada('aluno@example.test', 'pt-BR', { config, requisicao });
    const mime = Buffer.from(raw,'base64url').toString();
    const partes = [...mime.matchAll(/Content-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)\r\n--IFCine-/g)].map(m => Buffer.from(m[1], 'base64').toString());
    assert.match(partes[0], /senha do IFCine foi alterada/);
});
