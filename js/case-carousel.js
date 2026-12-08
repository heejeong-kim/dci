(() => {
  const carousel = document.querySelector('[data-case-carousel]');
  if (!carousel) return;

  const previous = document.querySelector('[data-carousel-prev]');
  const next = document.querySelector('[data-carousel-next]');
  const shell = carousel.closest('.case-carousel-shell');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timer = null;
  let hovering = false;
  let focused = false;

  const stop = () => {
    if (timer) window.clearInterval(timer);
    timer = null;
  };

  const cardStep = () => {
    const card = carousel.querySelector('.case');
    if (!card) return carousel.clientWidth;
    return card.getBoundingClientRect().width + parseFloat(getComputedStyle(carousel).columnGap || '0');
  };

  const move = (direction) => {
    const maxScroll = carousel.scrollWidth - carousel.clientWidth;
    const step = cardStep();
    if (direction < 0 && carousel.scrollLeft <= 3) {
      carousel.scrollTo({ left: maxScroll, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    } else if (direction > 0 && carousel.scrollLeft >= maxScroll - 3) {
      carousel.scrollTo({ left: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    } else {
      carousel.scrollBy({ left: step * direction, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    }
  };

  const start = () => {
    stop();
    if (reduceMotion.matches || hovering || focused) return;
    timer = window.setInterval(() => move(1), 4200);
  };

  previous?.addEventListener('click', () => move(-1));
  next?.addEventListener('click', () => move(1));

  const pauseOnPointer = () => { hovering = true; stop(); };
  const resumeOnPointer = () => { hovering = false; start(); };
  [shell || carousel].forEach((element) => {
    element.addEventListener('pointerenter', pauseOnPointer);
    element.addEventListener('pointerleave', resumeOnPointer);
    element.addEventListener('focusin', () => { focused = true; stop(); });
    element.addEventListener('focusout', (event) => {
      if (!element.contains(event.relatedTarget)) { focused = false; start(); }
    });
  });

  // 마우스는 기본 스크롤이 안 되므로 끌어서 넘기기 지원(터치·트랙패드는 기본 스와이프 사용)
  let drag = null;
  let dragged = false;
  carousel.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    drag = { x: event.clientX, left: carousel.scrollLeft };
    dragged = false;
  });
  window.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    if (!dragged && Math.abs(dx) < 5) return;
    dragged = true;
    carousel.classList.add('is-dragging');
    carousel.scrollLeft = drag.left - dx;
  });
  const endDrag = () => {
    if (!drag) return;
    drag = null;
    carousel.classList.remove('is-dragging');
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  carousel.addEventListener('click', (event) => {
    if (dragged) { event.preventDefault(); event.stopPropagation(); dragged = false; }
  }, true);
  carousel.addEventListener('dragstart', (event) => event.preventDefault());

  reduceMotion.addEventListener?.('change', start);
  start();
})();
