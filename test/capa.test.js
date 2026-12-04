import test from 'node:test';
import assert from 'node:assert/strict';
import { tipoCapa } from '../utils/capa.js';
const png = Buffer.from([137,80,78,71,13,10,26,10]);
test('PNG com extensão maiúscula e conteúdo válido', () => assert.equal(tipoCapa('poster.PNG', png), 'image/png'));
test('PNG de 1,72 MB com assinatura válida', () => assert.equal(tipoCapa('poster.png', Buffer.concat([png, Buffer.alloc(Math.round(1.72*1024*1024)-8)])), 'image/png'));
test('rejeita conteúdo incompatível com extensão', () => assert.equal(tipoCapa('poster.jpg', png), null));
test('rejeita arquivo falso e extensão não permitida', () => { assert.equal(tipoCapa('poster.png', Buffer.from('html')), null); assert.equal(tipoCapa('poster.svg', png), null); });
