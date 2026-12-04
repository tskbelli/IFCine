import test from 'node:test';
import assert from 'node:assert/strict';
import { contemTermosInadequados } from '../utils/moderacaoAvaliacoes.js';

test('aceita comentários vazios, críticas negativas e palavras com fragmentos legítimos', () => {
    for (const comentario of ['', '   ', 'Gostei muito do filme!',
        'O filme é péssimo, o roteiro é horrível e a atuação é fraca. Não recomendo.',
        'O filme disputa um prêmio e apresenta a reputação de um computador.',
        'A análise da classificação e da acumulação foi interessante.',
        'O conteúdo foi enviado. Gostei do veado e da piranha no documentário.',
        'O filme critica o racismo, a homofobia e a supremacia branca.',
        'A personagem gay enfrenta preconceito. A cena de morte foi triste.',
        'O documentário fala sobre violência e ameaças.', 'Filme cult, curto e curioso.',
        'O protagonista se mata no final.', 'A fotografia de 2026 foi boa.']) {
        assert.equal(contemTermosInadequados(comentario), false, comentario);
    }
});

test('rejeita palavrões, insultos, preconceito e ameaças independentemente da caixa e dos acentos', () => {
    for (const comentario of ['MERDA!', 'Pórrá', 'Seu babaca.', 'Carálho', 'Idiotas',
        'CuZãO', 'Vai tomar no cu', 'fdp', 'PQP', 'Foda-se', 'retardada', 'traveco',
        'negro imundo', 'morte aos gays', 'lugar de mulher é na cozinha',
        'Volte para seu país!', 'Vou te matar!', 'espero que você morra', 'fuck']) {
        assert.equal(contemTermosInadequados(comentario), true, comentario);
    }
});

test('detecta disfarces com separadores, leetspeak, máscaras, repetição e Unicode', () => {
    for (const comentario of ['p u t a', 'p.u.t.a', 'p-u_t/a', 'p*u*t*a', 'p9u9t9a',
        'c@r@lh0', 'M3RD@', 'm3r d4', 'p0rr4', 'p*ta', 'p##a', 'f*d@',
        'porrrra', 'caaaaaralho', 'V0U T3 M@T@R', 'f.o.d.a - s.e',
        'p\u200bu\u200dt\u2060a', 'ＰＵＴＡ',
        'рutа', 'b0st4', 'f.u.c.k', 'filme!puta', 'P\nU\tT\nA']) {
        assert.equal(contemTermosInadequados(comentario), true, comentario);
    }
});

test('processa comentários com o tamanho máximo sem alterar o texto', () => {
    const longo = 'a'.repeat(800);
    assert.equal(contemTermosInadequados(longo), false);
    assert.equal(contemTermosInadequados('!'.repeat(800)), false);
    assert.equal(contemTermosInadequados('a'.repeat(795) + ' puta'), true);
    assert.equal(longo.length, 800);
});
