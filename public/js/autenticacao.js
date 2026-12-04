document.addEventListener('click', evento => {
    const botao = evento.target.closest('.alternar-senha');
    if (!botao) return;
    const campo = botao.closest('.campo-senha').querySelector('input');
    const mostrar = campo.type === 'password';
    campo.type = mostrar ? 'text' : 'password';
    botao.setAttribute('aria-pressed', String(mostrar));
    botao.setAttribute('aria-label', mostrar ? botao.dataset.ocultar : botao.dataset.mostrar);
    botao.querySelector('i').className = mostrar ? 'bi bi-eye-slash' : 'bi bi-eye';
});
document.addEventListener('submit', evento => {
    const form = evento.target;
    if (!form.matches('.auth-form, .auth-card form') || evento.defaultPrevented) return;
    if (form.dataset.enviando === 'true') { evento.preventDefault(); return; }
    form.dataset.enviando = 'true';
    form.setAttribute('aria-busy', 'true');
    const botao = evento.submitter || form.querySelector('button[type="submit"]');
    if (!botao) return;
    botao.dataset.textoOriginal = botao.textContent;
    botao.textContent = botao.dataset.carregando || botao.textContent;
    botao.disabled = true;
});
window.addEventListener('pageshow', () => {
    document.querySelectorAll('form[data-enviando]').forEach(form => {
        delete form.dataset.enviando;
        form.removeAttribute('aria-busy');
        form.querySelectorAll('button[data-texto-original]').forEach(botao => {
            botao.textContent = botao.dataset.textoOriginal;
            botao.disabled = false;
            delete botao.dataset.textoOriginal;
        });
    });
});
