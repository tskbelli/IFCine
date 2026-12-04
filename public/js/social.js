(() => {
    async function atualizarNotificacoes() {
        const badge = document.querySelector('[data-notificacoes-total]');
        if (!badge || document.hidden) return;
        try {
            const resposta = await fetch('/notificacoes/total', {headers:{Accept:'application/json'},cache:'no-store'});
            if (!resposta.ok || !resposta.headers.get('content-type')?.includes('application/json')) return;
            const {total} = await resposta.json();
            badge.hidden = !total; badge.textContent = total > 99 ? '99+' : String(total);
        } catch { /* Nova tentativa na próxima atualização. */ }
    }
    document.addEventListener('submit', async evento => {
        const form = evento.target.closest('[data-curtida-form]');
        if (!form || !window.fetch) return;
        evento.preventDefault();
        const botao = form.querySelector('button'), erro = form.querySelector('[data-erro-curtida]');
        if (botao.disabled) return;
        botao.disabled = true; erro.textContent = '';
        try {
            const resposta = await fetch(form.action, {method:'POST',headers:{Accept:'application/json'},body:new URLSearchParams(new FormData(form))});
            if (!resposta.ok || !resposta.headers.get('content-type')?.includes('application/json')) throw Error();
            const dados = await resposta.json();
            for (const outro of document.querySelectorAll('[data-curtida-form]')) {
                if (outro.action !== form.action) continue;
                const b = outro.querySelector('button');
                outro.elements.acao.value = dados.curtida ? 'descurtir' : 'curtir';
                b.setAttribute('aria-pressed', String(dados.curtida));
                b.setAttribute('aria-label', dados.curtida ? outro.dataset.descurtir : outro.dataset.curtir);
                b.querySelector('i').className = dados.curtida ? 'bi bi-heart-fill' : 'bi bi-heart';
                b.querySelector('[data-total-curtidas]').textContent = String(dados.total);
                const card = outro.closest('[data-review-total]');
                if (card) card.dataset.reviewTotal = dados.total;
            }
            const lista = document.querySelector('[data-lista-reviews="curtidas"]');
            if (lista) {
                const cards = [...lista.children].sort((a,b) => Number(b.dataset.reviewTotal) - Number(a.dataset.reviewTotal) || Number(b.dataset.reviewData) - Number(a.dataset.reviewData) || b.id.localeCompare(a.id));
                for (const card of cards) lista.append(card);
            }
        } catch { erro.textContent = form.dataset.erro; } finally { botao.disabled = false; }
    });
    atualizarNotificacoes();
    if (document.querySelector('[data-notificacoes-total]')) { setInterval(atualizarNotificacoes, 30000); document.addEventListener('visibilitychange', atualizarNotificacoes); }
})();
