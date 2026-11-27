(function () {
  'use strict';

  // Barra de progresso de leitura
  const bar = document.getElementById('readProgress');
  function updateScrollBar() {
    if (!bar) return;
    const h = document.documentElement.scrollHeight - window.innerHeight;
    const pct = h > 0 ? Math.min(100, Math.max(0, Math.round((window.scrollY / h) * 100))) : 100;
    bar.style.width = pct + '%';
  }
  window.addEventListener('scroll', updateScrollBar, { passive: true });
  updateScrollBar();

  // Checklist interativo (estado visual local sem depender de storage/cookies)
  document.querySelectorAll('.check-item input[type="checkbox"]').forEach(function (chk) {
    chk.addEventListener('change', function () {
      const parent = chk.closest('.check-item');
      if (parent) parent.classList.toggle('done', chk.checked);
    });
  });

  // Micro-exercícios de fixação Certo / Errado
  document.querySelectorAll('.quiz-box[data-answer]').forEach(function (box) {
    const expected = box.getAttribute('data-answer');
    const fb = box.querySelector('.q-feedback');
    const buttons = box.querySelectorAll('.q-btn');
    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        const choice = btn.getAttribute('data-choice');
        const ok = choice === expected;
        buttons.forEach(function (b) { b.disabled = true; });
        btn.classList.add(ok ? 'selected-ok' : 'selected-err');
        if (fb) {
          fb.classList.add('show', ok ? 'ok' : 'err');
          const prefix = fb.querySelector('.fb-status');
          if (prefix) prefix.textContent = ok ? 'Acertou! ' : ('Atenção — Gabarito: ' + expected + '. ');
        }
      });
    });
  });
})();
