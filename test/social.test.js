import test from 'node:test';
import assert from 'node:assert/strict';
import { podeSolicitar, paginaSocial, chaveAmizade, estadoAmizade, filtroAcaoAmizade, ordenarReviews } from '../utils/social.js';
import { somenteUsuario } from '../middlewares/auth.js';
import { criarTradutor } from '../utils/i18n.js';
const comum = { _id:'a',tipo:'usuario',ativo:true,emailVerificado:true,privacidade:'privado' };
const publico = {...comum,_id:'b',privacidade:'publico',apelido:'cine'};
test('solicitação exige conta comum ativa e destino público, sem autoamizade',()=>{
    assert.equal(podeSolicitar(comum,publico),true);
    assert.equal(podeSolicitar(publico,comum),false);
    assert.equal(podeSolicitar(publico,publico),false);
    for(const x of [{tipo:'admin'},{ativo:false},{emailVerificado:false}]){
        assert.equal(podeSolicitar({...comum,...x},publico),false);
        assert.equal(podeSolicitar(comum,{...publico,...x}),false);
    }
    assert.equal(podeSolicitar(comum,null),false);
});
test('chave canônica impede duplicatas em qualquer direção e caixa',()=>{
    assert.equal(chaveAmizade('BB','aa'),chaveAmizade('AA','bb'));
});
test('status e ações autorizadas distinguem solicitante, destinatário e amizade aceita',()=>{
    assert.equal(estadoAmizade(null,'a'),'nenhuma');
    assert.equal(estadoAmizade({origem:'a',estado:'pendente'},'a'),'enviada');
    assert.equal(estadoAmizade({origem:'a',estado:'pendente'},'b'),'recebida');
    assert.equal(estadoAmizade({origem:'a',estado:'aceita'},'b'),'amigos');
    assert.deepEqual(filtroAcaoAmizade('aceitar','b','a'),{_id:'a:b',origem:'a',destino:'b',estado:'pendente'});
    assert.deepEqual(filtroAcaoAmizade('recusar','b','a'),filtroAcaoAmizade('aceitar','b','a'));
    assert.deepEqual(filtroAcaoAmizade('cancelar','a','b'),{_id:'a:b',origem:'a',destino:'b',estado:'pendente'});
    assert.deepEqual(filtroAcaoAmizade('desfazer','b','a'),{_id:'a:b',estado:'aceita'});
});
test('ordem por curtidas desempata por publicação, não pela edição',()=>{
    const a={id:'a',totalCurtidas:4,createdAt:'2026-01-01',updatedAt:'2026-11-01'},b={id:'b',totalCurtidas:4,createdAt:'2026-02-01'},c={id:'c',totalCurtidas:0,createdAt:'2026-03-01'};
    assert.deepEqual(ordenarReviews([a,b,c],'curtidas').map(x=>x.id),['b','a','c']);
    assert.deepEqual(ordenarReviews([a,b,c],'recentes').map(x=>x.id),['c','b','a']);
});
test('middleware bloqueia admin e visitante nas ações sociais',()=>{
    let chamadas=0;const res={status(n){this.codigo=n;return this;},render(){},redirect(url){this.url=url;}};
    somenteUsuario({session:{usuario:{tipo:'admin'}}},res,()=>chamadas++);assert.equal(res.codigo,403);
    somenteUsuario({session:{}},res,()=>chamadas++);assert.equal(res.url,'/login');
    somenteUsuario({session:{usuario:{tipo:'usuario'}}},res,()=>chamadas++);assert.equal(chamadas,1);
});
test('paginação rejeita inválidos',()=>{for(const v of [0,-1,'abc',1.5,Infinity,undefined])assert.equal(paginaSocial(v),1);assert.equal(paginaSocial('3'),3);assert.equal(paginaSocial(999999),10000);});
test('traduções das novas funcionalidades',()=>{assert.equal(criarTradutor('en')('Amigos'),'Friends');assert.equal(criarTradutor('es')('Recusar'),'Rechazar');assert.equal(criarTradutor('en')('Mais curtidas'),'Most liked');});
