import { readFileSync } from 'node:fs';

const dicionario = JSON.parse(readFileSync(new URL('../config/idiomas.json', import.meta.url), 'utf8'));
export const idiomas = ['pt-BR', 'en', 'es'];
export function obterIdioma(cookie = '') {
    const valor = String(cookie).split(';').map(item => item.trim()).find(item => item.startsWith('ifcine.idioma='))?.slice('ifcine.idioma='.length);
    return idiomas.includes(valor) ? valor : 'pt-BR';
}
export function criarTradutor(idioma) {
    return (chave, dados = {}) => {
        if (typeof chave !== 'string') return chave;
        const texto = idioma !== 'pt-BR' && Object.hasOwn(dicionario, chave) ? dicionario[chave][idioma] || chave : chave;
        return texto.replace(/\{(\w+)\}/g, (original, nome) => Object.hasOwn(dados, nome) ? String(dados[nome]) : original);
    };
}
// As mensagens são mantidas em português no servidor; só a apresentação é traduzida.
export function criarTradutorMensagem(idioma) {
    const t = criarTradutor(idioma);
    const validacoes = Object.keys(dicionario).filter(k => /^(Informe|A sinopse|Selecione|Os três filmes|Já existe uma edição)/.test(k) && !k.includes('{')).sort((a,b) => b.length-a.length);
    return texto => {
        if (typeof texto !== 'string' || idioma === 'pt-BR') return texto;
        if (Object.hasOwn(dicionario, texto)) return t(texto);
        const boasVindas = texto.match(/^Bem-vindo\(a\), ([\s\S]+)!$/);
        if (boasVindas) return t('Bem-vindo(a), {nome}!', { nome: boasVindas[1] });
        const ano = texto.match(/Selecione três filmes cadastrados no ano (\d+)\. Filmes de outro ano não podem participar deste pódio\./);
        if (ano) texto = texto.replace(ano[0], t('Selecione três filmes cadastrados no ano {ano}. Filmes de outro ano não podem participar deste pódio.', { ano: ano[1] }));
        for (const chave of validacoes) texto = texto.replaceAll(chave, () => t(chave));
        return texto;
    };
}
export function dicionarioParaCliente(idioma) {
    const dados = idioma === 'pt-BR' ? {} : Object.fromEntries(Object.entries(dicionario).map(([k,v]) => [k,v[idioma] || k]));
    return JSON.stringify(dados).replace(/</g, '\\u003c');
}
