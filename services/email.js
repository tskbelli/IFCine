import { randomUUID } from 'node:crypto';
import { criarTradutor } from '../utils/i18n.js';

export function enderecoEmailValido(email) {
    return typeof email === 'string' && email.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email);
}

export function configuracaoEmail(env = process.env) {
    const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_USER, APP_URL } = env;
    if (![GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_USER, APP_URL].every(v => typeof v === 'string' && v.trim())) {
        throw new Error('Configure GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_USER e APP_URL.');
    }
    if (!enderecoEmailValido(GMAIL_USER)) throw new Error('GMAIL_USER inválido.');
    let url;
    try { url = new URL(APP_URL); } catch { throw new Error('APP_URL inválida.'); }
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
        throw new Error('APP_URL deve ser a origem HTTPS do site (HTTP somente em localhost).');
    }
    return { clientId: GMAIL_CLIENT_ID, clientSecret: GMAIL_CLIENT_SECRET, refreshToken: GMAIL_REFRESH_TOKEN, remetente: GMAIL_USER, origem: url.origin };
}

export function montarMensagem(remetente, destinatario, assunto, texto, html) {
    if (!enderecoEmailValido(remetente) || !enderecoEmailValido(destinatario)) throw new Error('Endereço de e-mail inválido.');
    const corpo = Buffer.from(texto, 'utf8').toString('base64').match(/.{1,76}/g)?.join('\r\n') || '';
    const cabecalhos = [
        `From: IFCine <${remetente}>`, `To: <${destinatario}>`,
        `Subject: =?UTF-8?B?${Buffer.from(assunto).toString('base64')}?=`,
        'MIME-Version: 1.0'
    ];
    const textoMime = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', corpo];
    if (!html) return Buffer.from([...cabecalhos, ...textoMime].join('\r\n')).toString('base64url');
    const limite = 'IFCine-' + randomUUID();
    const html64 = Buffer.from(html).toString('base64').match(/.{1,76}/g)?.join('\r\n') || '';
    return Buffer.from([...cabecalhos, `Content-Type: multipart/alternative; boundary="${limite}"`, '',
        `--${limite}`, ...textoMime, `--${limite}`, 'Content-Type: text/html; charset=UTF-8',
        'Content-Transfer-Encoding: base64', '', html64, `--${limite}--`, ''].join('\r\n')).toString('base64url');
}

export async function enviarEmail(destinatario, assunto, texto, { config = configuracaoEmail(), requisicao = fetch, html } = {}) {
    const raw = montarMensagem(config.remetente, destinatario, assunto, texto, html);
    const token = await requisicao('https://oauth2.googleapis.com/token', {
        method: 'POST', body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, refresh_token: config.refreshToken, grant_type: 'refresh_token' }),
        signal: AbortSignal.timeout(10000), redirect: 'error'
    });
    const dados = await token.json();
    if (!token.ok || !dados.access_token) {
        const motivo = ['invalid_grant', 'invalid_client', 'unauthorized_client'].includes(dados.error) ? dados.error : `HTTP ${token.status}`;
        throw new Error(`OAuth Google: ${motivo}`);
    }
    const resposta = await requisicao('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST', headers: { Authorization: `Bearer ${dados.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw }), signal: AbortSignal.timeout(15000), redirect: 'error'
    });
    if (!resposta.ok) throw new Error(`Gmail API: HTTP ${resposta.status}`);
    return resposta.json();
}

const escapar = valor => String(valor).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export async function enviarCodigo(destinatario, codigo, finalidade, idioma, opcoes = {}) {
    const t = criarTradutor(idioma);
    const assunto = t(finalidade === 'email' ? 'Confirme seu e-mail - IFCine' : 'Recuperação de senha - IFCine');
    const instrucao = t(finalidade === 'email' ? 'Digite este código na tela de confirmação do IFCine.' : 'Digite este código na tela de recuperação do IFCine.');
    const aviso = t('O código vale por 10 minutos. Não compartilhe este código. Se você não solicitou esta operação, ignore esta mensagem.');
    return enviarEmail(destinatario, assunto, [instrucao, codigo, aviso].join('\n\n'), { ...opcoes, html: modeloEmail(assunto, instrucao, aviso, codigo) });
}
export async function enviarSenhaAlterada(destinatario, idioma, opcoes = {}) {
    const t = criarTradutor(idioma);
    const assunto = t('Senha alterada - IFCine');
    const instrucao = t('Sua senha do IFCine foi alterada com sucesso.');
    const aviso = t('Se você não realizou esta alteração, entre em contato com a administração do IFCine.');
    return enviarEmail(destinatario, assunto, instrucao + '\n\n' + aviso, { ...opcoes, html: modeloEmail(assunto, instrucao, aviso) });
}
function modeloEmail(assunto, instrucao, aviso, codigo) {
    return `<div style="background:#f5f0f2;padding:24px;font-family:Arial,sans-serif;color:#271b20"><div style="max-width:520px;margin:auto;background:#fff;border:1px solid #e4dadd;border-radius:12px;overflow:hidden"><div style="background:#781b28;color:white;padding:20px;font-size:24px;font-weight:bold">IFCine</div><div style="padding:24px"><h1 style="font-size:22px">${escapar(assunto)}</h1><p>${escapar(instrucao)}</p>${codigo ? `<p style="background:#f5e9ed;color:#781b28;padding:18px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:6px">${escapar(codigo)}</p>` : ''}<p style="font-size:14px;line-height:1.5">${escapar(aviso)}</p></div></div></div>`;
}
