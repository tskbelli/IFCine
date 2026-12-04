(function () {
    'use strict';
    const raiz = document.documentElement;
    const chaves = { tema: 'ifcine.tema', fonte: 'ifcine.fonte', libras: 'ifcine.libras' };
    const temas = ['escuro', 'claro'];
    const fontes = ['reduzida2', 'reduzida', 'padrao', 'maior', 'ampliada', 'maior3', 'extra'];
    const tamanhos = [80, 90, 100, 112.5, 125, 137.5, 150];
    function ler(chave, opcoes, padrao) {
        try { const valor = localStorage.getItem(chave); return opcoes.includes(valor) ? valor : padrao; }
        catch { return padrao; }
    }
    function salvar(chave, valor) { try { localStorage.setItem(chave, valor); } catch { /* Preferência válida nesta página. */ } }
    function preferencias() {
        raiz.dataset.tema = ler(chaves.tema, temas, 'escuro');
        raiz.dataset.fonte = ler(chaves.fonte, fontes, 'padrao');
    }
    preferencias();
    let dicionario = {};
    try { dicionario = JSON.parse(document.getElementById('dicionario-interface').textContent); } catch { /* Português padrão. */ }
    window.ifcineT = function (chave, dados = {}) {
        const texto = Object.hasOwn(dicionario, chave) ? dicionario[chave] : chave;
        return texto.replace(/\{(\w+)\}/g, (original, nome) => Object.hasOwn(dados, nome) ? String(dados[nome]) : original);
    };
    const t = window.ifcineT;
    // Um erro de moderação pode renderizar detalhes em uma rota exclusivamente POST.
    // A troca de preferência retorna à página GET, sem reenviar o comentário.
    function recarregarPagina() {
        const destino = new URL(location.href);
        destino.pathname = destino.pathname.replace(/^(\/filmes\/[^/]+)\/avaliar\/?$/, '$1');
        destino.hash = '';
        location.replace(destino.href);
    }

    function iniciarControles() {
        const controles = document.querySelector('[data-preferencias]');
        if (!controles) return;
        const dialogo = document.getElementById('configuracoes');
        const abrir = document.getElementById('abrir-configuracoes');
        const libras = document.getElementById('ativar-libras');
        const estado = document.getElementById('estado-libras');
        let librasAtiva = ler(chaves.libras, ['sim', 'nao'], 'nao') === 'sim';
        const reiniciar = document.getElementById('reiniciar-libras');
        const origemLibras = 'https://vlibras.gov.br/app';
        let scriptLibras;
        let falhou = false;
        let temporizadorLibras;
        let limiteLibras;
        const portugues = raiz.lang === 'pt-BR';

        function atualizar() {
            const indice = fontes.indexOf(raiz.dataset.fonte);
            controles.querySelector('[data-fonte-acao="menos"]').disabled = indice === 0;
            controles.querySelector('[data-fonte-acao="mais"]').disabled = indice === fontes.length - 1;
            document.getElementById('fonte-percentual').textContent = tamanhos[indice].toLocaleString(raiz.lang) + '%';
            controles.querySelectorAll('[data-escolher-tema]').forEach(botao => botao.setAttribute('aria-pressed', String(botao.dataset.escolherTema === raiz.dataset.tema)));
            libras.disabled = !portugues;
            libras.setAttribute('aria-pressed', String(portugues && librasAtiva));
            libras.textContent = t(librasAtiva && portugues ? 'Desativar Libras' : 'Ativar Libras');
            reiniciar.hidden = !portugues || !librasAtiva;
            if (!portugues) estado.textContent = t('O VLibras traduz textos em português. Selecione Português (Brasil) para utilizá-lo.');
        }
        function pararVerificacaoLibras() {
            clearTimeout(temporizadorLibras);
            clearTimeout(limiteLibras);
        }
        function falhaLibras(mensagem, erroDownload = false) {
            pararVerificacaoLibras();
            falhou = true;
            if (erroDownload && scriptLibras) {
                scriptLibras.remove();
                scriptLibras = null;
            }
            estado.textContent = t(mensagem);
            atualizar();
        }
        function carregarLibras() {
            if (!portugues || !librasAtiva || scriptLibras) return;
            falhou = false;
            atualizar();
            estado.textContent = t('Carregando VLibras…');
            const script = document.createElement('script');
            scriptLibras = script;
            script.src = origemLibras + '/vlibras-plugin.js';
            script.async = true;
            script.charset = 'UTF-8';
            // O script oficial inicializa o widget automaticamente.
            // O botão pronto não confirma que o avatar remoto foi carregado.
            function verificarWidget() {
                if (falhou || scriptLibras !== script) return;
                const botao = window.VLibrasWidget?.initBtn;
                if (botao && botao.isConnected) {
                    pararVerificacaoLibras();
                    estado.textContent = t('Botão do VLibras disponível. Abra o ícone flutuante para carregar o avatar. Se ele não iniciar, use o teste de diagnóstico.');
                    return;
                }
                temporizadorLibras = setTimeout(verificarWidget, 500);
            }
            script.onload = verificarWidget;
            script.onerror = () => {
                if (scriptLibras === script && !falhou) falhaLibras('Não foi possível carregar o VLibras. Verifique a conexão e tente novamente.', true);
            };
            limiteLibras = setTimeout(() => {
                if (scriptLibras === script) falhaLibras('O VLibras demorou para iniciar. Verifique a conexão e reinicie o recurso.');
            }, 25000);
            document.body.appendChild(script);
        }
        reiniciar.addEventListener('click', () => {
            if (!portugues) return;
            salvar(chaves.libras, 'sim');
            if (falhou && !scriptLibras) carregarLibras();
            else recarregarPagina();
        });
        abrir.addEventListener('click', () => dialogo.showModal());
        document.getElementById('fechar-configuracoes').addEventListener('click', () => dialogo.close());
        document.getElementById('concluir-configuracoes').addEventListener('click', () => dialogo.close());
        dialogo.addEventListener('close', () => abrir.focus());
        controles.querySelectorAll('[data-escolher-tema]').forEach(botao => botao.addEventListener('click', () => {
            raiz.dataset.tema = botao.dataset.escolherTema;
            salvar(chaves.tema, raiz.dataset.tema); atualizar();
        }));
        controles.querySelectorAll('[data-fonte-acao]').forEach(botao => botao.addEventListener('click', () => {
            let indice = fontes.indexOf(raiz.dataset.fonte);
            const acao = botao.dataset.fonteAcao;
            indice = acao === 'padrao' ? fontes.indexOf('padrao') : Math.max(0, Math.min(fontes.length - 1, indice + (acao === 'mais' ? 1 : -1)));
            raiz.dataset.fonte = fontes[indice]; salvar(chaves.fonte, fontes[indice]); atualizar();
        }));
        controles.querySelectorAll('[data-escolher-idioma]').forEach(botao => botao.addEventListener('click', () => {
            const idioma = botao.dataset.escolherIdioma;
            if (!['pt-BR', 'en', 'es'].includes(idioma) || idioma === raiz.lang) return;
            document.cookie = 'ifcine.idioma=' + idioma + '; Path=/; Max-Age=31536000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
            recarregarPagina(); // GET, sem reenviar formulários POST.
        }));
        libras.addEventListener('click', () => {
            if (!portugues) return;
            if (librasAtiva) {
                salvar(chaves.libras, 'nao');
                recarregarPagina(); // Encerra também os listeners do serviço externo.
            } else {
                librasAtiva = true; salvar(chaves.libras, 'sim');
                // Não inicializar o widget externo enquanto o diálogo modal está aberto.
                if (dialogo.open) dialogo.close();
                carregarLibras();
            }
        });
        window.addEventListener('storage', evento => {
            if ([chaves.tema, chaves.fonte, null].includes(evento.key)) { preferencias(); atualizar(); }
            if (evento.key === chaves.libras || evento.key === null) {
                const nova = ler(chaves.libras, ['sim', 'nao'], 'nao') === 'sim';
                if (nova !== librasAtiva && portugues) { librasAtiva = nova; if (nova) carregarLibras(); else recarregarPagina(); }
            }
        });
        atualizar(); controles.hidden = false; carregarLibras();
        const navbar = controles.closest('nav');
        if (navbar && typeof ResizeObserver !== 'undefined') new ResizeObserver(() => raiz.style.setProperty('--altura-navbar', navbar.offsetHeight + 'px')).observe(navbar);
    }
    document.addEventListener('DOMContentLoaded', iniciarControles);
})();
