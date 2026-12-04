import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { obterIdioma, criarTradutor, criarTradutorMensagem, dicionarioParaCliente } from '../utils/i18n.js';

const codigo = readFileSync(new URL('../public/js/acessibilidade.js', import.meta.url), 'utf8');
function pagina(armazenamento = new Map(), idioma = 'pt-BR', bloqueado = false) {
    const raiz = { dataset: {}, lang: idioma };
    const eventos = {};
    const scripts = [];
    let recargas = 0;
    const temporizadores = new Map();
    let proximoTimer = 0;
    function elemento(dataset = {}) {
        return { dataset, hidden: true, textContent: '', eventos: {}, setAttribute(k,v) { this[k] = v; }, addEventListener(k,f) { this.eventos[k] = f; }, click() { if (!this.disabled) this.eventos.click?.(); }, focus() {}, showModal() { this.open = true; }, close() { this.open = false; this.eventos.close?.(); }, remove() {} };
    }
    const ids = Object.fromEntries(['configuracoes','abrir-configuracoes','ativar-libras','reiniciar-libras','estado-libras','fonte-percentual','fechar-configuracoes','concluir-configuracoes','dicionario-interface'].map(id=>[id,elemento()]));
    ids['dicionario-interface'].textContent = dicionarioParaCliente(idioma);
    const temas = ['claro','escuro'].map(escolherTema=>elemento({escolherTema}));
    const fontes = ['menos','padrao','mais'].map(fonteAcao=>elemento({fonteAcao}));
    const idiomas = ['pt-BR','en','es'].map(escolherIdioma=>elemento({escolherIdioma}));
    const controles = Object.assign(elemento(), { closest:()=>null, querySelector:s=>s.includes('menos')?fontes[0]:fontes[2], querySelectorAll:s=>s.includes('tema')?temas:s.includes('fonte')?fontes:idiomas });
    const document = { documentElement:raiz, getElementById:id=>ids[id], querySelector:()=>controles, addEventListener:(k,f)=>eventos[k]=f, createElement:()=>elemento(), body:{appendChild:s=>scripts.push(s)}, cookie:'' };
    const window = { addEventListener:(k,f)=>eventos[k]=f };
    runInNewContext(codigo, { document, window, URL, console, setTimeout:(f,ms)=>{ const id=++proximoTimer; temporizadores.set(id,{f,ms}); return id; }, clearTimeout:id=>temporizadores.delete(id), location:{protocol:'http:', href:'http://localhost/', replace:()=>recargas++}, localStorage:{getItem:k=>{if(bloqueado) throw Error(); return armazenamento.get(k);},setItem:(k,v)=>{if(bloqueado) throw Error(); armazenamento.set(k,v);}} });
    eventos.DOMContentLoaded();
    return {raiz,ids,temas,fontes,idiomas,document,window,eventos,scripts,temporizadores, avancar(ms) { const timer=[...temporizadores].find(([,v])=>v.ms===ms); if(timer){temporizadores.delete(timer[0]);timer[1].f();} },recargas:()=>recargas};
}

test('tema escuro e fonte padrão iniciais, abertura e fechamento do diálogo', () => {
    const p=pagina(); assert.equal(p.raiz.dataset.tema,'escuro'); assert.equal(p.raiz.dataset.fonte,'padrao');
    p.ids['abrir-configuracoes'].click(); assert.equal(p.ids.configuracoes.open,true);
    p.ids['concluir-configuracoes'].click(); assert.equal(p.ids.configuracoes.open,false);
});
test('tema, sete tamanhos, limites, restauração e persistência', () => {
    const dados=new Map(); const p=pagina(dados); p.temas[0].click();
    for(let i=0;i<5;i++)p.fontes[2].click(); assert.equal(p.raiz.dataset.fonte,'extra'); assert.equal(p.fontes[2].disabled,true);
    const nova=pagina(dados); assert.equal(nova.raiz.dataset.tema,'claro'); assert.equal(nova.raiz.dataset.fonte,'extra');
    for(let i=0;i<8;i++)nova.fontes[0].click(); assert.equal(nova.raiz.dataset.fonte,'reduzida2'); assert.equal(nova.fontes[0].disabled,true);
    nova.fontes[1].click(); nova.temas[1].click(); assert.equal(nova.raiz.dataset.fonte,'padrao'); assert.equal(nova.raiz.dataset.tema,'escuro');
});
test('valores inválidos, armazenamento bloqueado e eventos de outra aba', () => {
    const dados=new Map([['ifcine.tema','inválido'],['ifcine.fonte','inválido']]); const p=pagina(dados);
    assert.equal(p.raiz.dataset.tema,'escuro'); dados.set('ifcine.tema','claro'); p.eventos.storage({key:'ifcine.tema'}); assert.equal(p.raiz.dataset.tema,'claro');
    const bloqueada=pagina(new Map(),'pt-BR',true); bloqueada.temas[0].click(); bloqueada.fontes[2].click(); assert.equal(bloqueada.raiz.dataset.tema,'claro'); assert.equal(bloqueada.raiz.dataset.fonte,'maior');
});
test('idioma validado, cookie persistente e dicionário do cliente', () => {
    const p=pagina(); p.idiomas[1].click(); assert.match(p.document.cookie,/ifcine.idioma=en; Path=\/; Max-Age=31536000/); assert.equal(p.recargas(),1);
    assert.equal(obterIdioma(p.document.cookie),'en'); assert.equal(obterIdioma('ifcine.idioma=xx'),'pt-BR');
    const en=pagina(new Map(),'en'); assert.equal(en.window.ifcineT('Configurações'),'Settings'); assert.equal(en.ids['ativar-libras'].disabled,true);
    assert.equal(criarTradutor('es')('Configurações'),'Configuración'); assert.equal(criarTradutor('en')('Capa de {titulo}',{titulo:'Filme X'}),'Cover of Filme X');
});
test('VLibras sob demanda, persistência, desativação e falha de rede simulada', () => {
    const dados=new Map(); const p=pagina(dados); assert.equal(p.scripts.length,0); p.ids['ativar-libras'].click();
    assert.equal(p.scripts[0].src,'https://vlibras.gov.br/app/vlibras-plugin.js'); assert.equal(dados.get('ifcine.libras'),'sim');
    p.scripts[0].onerror(); assert.match(p.ids['estado-libras'].textContent,/Não foi possível/); p.ids['reiniciar-libras'].click(); assert.equal(p.scripts.length,2);
    const nova=pagina(dados); assert.equal(nova.scripts.length,1); nova.ids['ativar-libras'].click(); assert.equal(dados.get('ifcine.libras'),'nao'); assert.equal(nova.recargas(),1);
    assert.equal(pagina(new Map([['ifcine.libras','sim']]),'es').scripts.length,0);
});
test('mensagens dinâmicas e validações concatenadas são traduzidas sem alterar nomes', () => {
    const t=criarTradutorMensagem('en'); assert.equal(t('Bem-vindo(a), Ana!'),'Welcome, Ana!');
    assert.equal(t('Informe um título válido. Selecione um gênero válido.'),'Enter a valid title. Select a valid genre.');
    assert.equal(t('Não foi possível salvar sua avaliação.'),'Could not save your review.');
    assert.equal(criarTradutor('pt-BR')('Catálogo'),'Catálogo');
});

test('VLibras aguarda botão real, não apenas download do script', () => {
    const p=pagina(); p.ids['ativar-libras'].click();
    p.scripts[0].onload();
    assert.match(p.ids['estado-libras'].textContent,/Carregando/);
    p.window.VLibrasWidget={initBtn:{isConnected:true}}; p.avancar(500);
    assert.match(p.ids['estado-libras'].textContent,/Botão do VLibras disponível/);
    assert.equal(p.temporizadores.size,0);
    p.ids['reiniciar-libras'].click(); assert.equal(p.recargas(),1);
});
test('VLibras usa somente a inicialização automática oficial e fecha o modal antes de carregar', () => {
    const p=pagina(); let chamadas=0;
    p.window.VLibras={Widget:function(){ chamadas++; }};
    p.ids['abrir-configuracoes'].click();
    p.ids['ativar-libras'].click();
    assert.equal(p.ids.configuracoes.open,false);
    p.scripts[0].onload();
    for(let i=0;i<10;i++)p.avancar(500);
    assert.equal(chamadas,0); assert.match(p.ids['estado-libras'].textContent,/Carregando/);
    p.window.VLibrasWidget={initBtn:{isConnected:true}}; p.avancar(500);
    assert.match(p.ids['estado-libras'].textContent,/Botão do VLibras disponível/);
    assert.equal(p.temporizadores.size,0);
});
test('VLibras não fica carregando indefinidamente e permite desativar após timeout', () => {
    const dados=new Map(); const p=pagina(dados);
    p.ids['ativar-libras'].click(); p.avancar(25000);
    assert.match(p.ids['estado-libras'].textContent,/demorou/);
    assert.equal(p.ids['reiniciar-libras'].hidden,false);
    p.ids['reiniciar-libras'].click(); assert.equal(p.recargas(),1);
    p.ids['ativar-libras'].click(); assert.equal(dados.get('ifcine.libras'),'nao'); assert.equal(p.recargas(),2);
});
