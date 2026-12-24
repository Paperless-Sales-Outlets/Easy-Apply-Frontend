export const CART_DROP_LANDED_EVENT = 'easyapply:cart-drop-landed';

const PACKAGE_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M16.5 9.4 7.55 4.24" />' +
  '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />' +
  '<polyline points="3.29 7 12 12 20.71 7" />' +
  '<line x1="12" y1="22" x2="12" y2="12" />' +
  '</svg>';

export function prefersReducedMotion(win = typeof window !== 'undefined' ? window : undefined) {
  return win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
}

export function computeDropArcKeyframes(start, end) {
  if (
    !start ||
    !end ||
    !Number.isFinite(start.x) ||
    !Number.isFinite(start.y) ||
    !Number.isFinite(end.x) ||
    !Number.isFinite(end.y)
  ) {
    return null;
  }

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const midX = dx * 0.42;
  const midY = Math.min(0, dy * 0.25) - 38;

  return [
    { transform: 'translate3d(0px, 0px, 0) scale(0.95)', opacity: 1, offset: 0 },
    { transform: `translate3d(${midX}px, ${midY}px, 0) scale(1.05)`, opacity: 1, offset: 0.35 },
    { transform: `translate3d(${dx * 0.94}px, ${dy * 0.94}px, 0) scale(0.5)`, opacity: 0.9, offset: 0.85 },
    { transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.3)`, opacity: 0, offset: 1 },
  ];
}

export function triggerCartDropAnimation(sourceRect, { duration = 480 } = {}) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (!sourceRect || prefersReducedMotion()) return;

  const scheduleFrame =
    typeof window.requestAnimationFrame === 'function'
      ? window.requestAnimationFrame.bind(window)
      : (cb) => window.setTimeout(cb, 16);

  // Double rAF ensures FloatingCartButton has mounted and laid out on the first item add.
  scheduleFrame(() => {
    scheduleFrame(() => {
      const targetEl = document.querySelector('[data-floating-cart="true"]');
      if (!targetEl || typeof targetEl.getBoundingClientRect !== 'function') return;

      const targetRect = targetEl.getBoundingClientRect();
      if (!targetRect || targetRect.width <= 0 || targetRect.height <= 0) return;

      const start = {
        x: sourceRect.left + sourceRect.width / 2,
        y: sourceRect.top + sourceRect.height / 2,
      };
      const end = {
        x: targetRect.left + targetRect.width / 2,
        y: targetRect.top + targetRect.height / 2,
      };

      const keyframes = computeDropArcKeyframes(start, end);
      if (!keyframes) return;

      const particleSize = 28;
      const el = document.createElement('div');
      el.setAttribute('aria-hidden', 'true');
      el.style.position = 'fixed';
      el.style.left = `${start.x - particleSize / 2}px`;
      el.style.top = `${start.y - particleSize / 2}px`;
      el.style.width = `${particleSize}px`;
      el.style.height = `${particleSize}px`;
      el.style.borderRadius = '9999px';
      el.style.background = 'var(--blue-600, #0056b3)';
      el.style.color = '#ffffff';
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.justifyContent = 'center';
      el.style.pointerEvents = 'none';
      el.style.zIndex = '120';
      el.style.boxShadow = '0 6px 16px rgba(0, 86, 179, 0.32)';
      el.style.willChange = 'transform, opacity';
      el.innerHTML = PACKAGE_ICON_SVG;

      document.body.appendChild(el);

      let finalized = false;
      let safetyTimer;
      const finalize = () => {
        if (finalized) return;
        finalized = true;
        if (safetyTimer) window.clearTimeout(safetyTimer);
        el.remove();
        window.dispatchEvent(new CustomEvent(CART_DROP_LANDED_EVENT));
      };

      safetyTimer = window.setTimeout(finalize, duration + 180);

      try {
        if (typeof el.animate === 'function') {
          const anim = el.animate(keyframes, {
            duration,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards',
          });
          anim.onfinish = finalize;
          anim.oncancel = finalize;
        } else {
          finalize();
        }
      } catch {
        finalize();
      }
    });
  });
}
