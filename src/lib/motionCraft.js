// Utilidades compartidas de movimiento (Emil Kowalski Craft + Transitions.dev + GSAP)
// Siempre respeta prefers-reduced-motion y limpia propiedades inline al terminar.
import gsap from 'gsap';

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Ejecuta una transición de vista fluida (transitions.dev / View Transitions API)
 * con fallback instantáneo seguro cuando el navegador no la soporta o el usuario
 * prefiere movimiento reducido.
 */
export function runViewTransition(updateFn) {
  if (typeof updateFn !== 'function') return;
  if (
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    !prefersReducedMotion()
  ) {
    try {
      document.startViewTransition(() => {
        updateFn();
      });
      return;
    } catch {
      // Fallback directo si la transición es interrumpida
    }
  }
  updateFn();
}

/**
 * Coreografía sutil de entrada con GSAP (gsap.context + revert limpio).
 * @returns {() => void} Función de limpieza para useEffect.
 */
export function animateStaggerIn(containerEl, selector, options = {}) {
  if (!containerEl || prefersReducedMotion()) return () => {};
  const targets = containerEl.querySelectorAll(selector);
  if (!targets || targets.length === 0) return () => {};

  const { y = 10, duration = 0.34, stagger = 0.045, delay = 0 } = options;

  const ctx = gsap.context(() => {
    gsap.fromTo(
      targets,
      { opacity: 0, y },
      {
        opacity: 1,
        y: 0,
        duration,
        stagger,
        delay,
        ease: 'power3.out',
        clearProps: 'transform,opacity'
      }
    );
  }, containerEl);

  return () => ctx.revert();
}

/**
 * Encuentra el contenedor scrolleable más cercano a un elemento (o el documento).
 */
export function findScrollContainer(el) {
  let node = el?.parentElement || null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 4) {
      return node;
    }
    node = node.parentElement;
  }
  return document.scrollingElement || document.documentElement;
}

/**
 * Desplazamiento suave con curva GSAP (power3.out) hacia un elemento,
 * respetando prefers-reduced-motion y limpiando animaciones previas.
 * @returns {() => void} Función de limpieza.
 */
export function smoothScrollToElement(targetEl, options = {}) {
  if (!targetEl || typeof window === 'undefined') return () => {};
  const { offset = 16, duration = 0.62 } = options;

  if (prefersReducedMotion()) {
    targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
    return () => {};
  }

  const scroller = findScrollContainer(targetEl);
  const isDocScroller =
    scroller === document.scrollingElement ||
    scroller === document.documentElement ||
    scroller === document.body;

  const targetRect = targetEl.getBoundingClientRect();
  const scrollerTop = isDocScroller ? 0 : scroller.getBoundingClientRect().top;
  const currentScroll = isDocScroller ? window.scrollY : scroller.scrollTop;
  const rawGoal = currentScroll + (targetRect.top - scrollerTop) - offset;
  const maxScroll = scroller.scrollHeight - (isDocScroller ? window.innerHeight : scroller.clientHeight);
  const goalScroll = Math.max(0, Math.min(rawGoal, Math.max(0, maxScroll)));

  if (Math.abs(goalScroll - currentScroll) < 4) return () => {};

  const proxy = { y: currentScroll };
  const tween = gsap.to(proxy, {
    y: goalScroll,
    duration,
    ease: 'power3.out',
    onUpdate: () => {
      if (isDocScroller) window.scrollTo(0, proxy.y);
      else scroller.scrollTop = proxy.y;
    }
  });

  return () => tween.kill();
}

/**
 * Desplaza suavemente un elemento recién agregado (ej. en Anexo 2 o Anexo 3)
 * para dejarlo cómodamente visible debajo de .anexo-quick-nav.
 * @returns {() => void} Función de limpieza para useEffect.
 */
export function scrollBelowQuickNav(targetEl, options = {}) {
  if (!targetEl || typeof window === 'undefined') return () => {};
  const {
    minClearance = 140,
    extraTop = 28,
    viewportRatio = 0.32,
    duration = 0.72
  } = options;

  let scrollTween = null;
  const rafId = window.requestAnimationFrame(() => {
    const scroller = findScrollContainer(targetEl);
    const isDocScroller =
      scroller === document.scrollingElement ||
      scroller === document.documentElement ||
      scroller === document.body;

    const quickNav = document.querySelector('.anexo-quick-nav');
    const quickNavBottom = quickNav ? quickNav.getBoundingClientRect().bottom : 120;
    const scrollerTop = isDocScroller ? 0 : scroller.getBoundingClientRect().top;
    const visibleHeight = isDocScroller
      ? window.innerHeight || document.documentElement.clientHeight
      : scroller.clientHeight;

    const safeTopClearance = Math.max(minClearance, quickNavBottom - scrollerTop + extraTop);
    const desiredTop = Math.min(safeTopClearance + 36, Math.round(visibleHeight * viewportRatio));

    const currentScroll = isDocScroller ? window.scrollY : scroller.scrollTop;
    const rect = targetEl.getBoundingClientRect();
    const rawGoal = currentScroll + (rect.top - scrollerTop) - desiredTop;
    const maxScroll = Math.max(0, scroller.scrollHeight - visibleHeight);
    const goalScroll = Math.max(0, Math.min(rawGoal, maxScroll));

    if (prefersReducedMotion()) {
      if (isDocScroller) window.scrollTo(0, goalScroll);
      else scroller.scrollTop = goalScroll;
      return;
    }

    if (Math.abs(goalScroll - currentScroll) >= 4) {
      const proxy = { y: currentScroll };
      scrollTween = gsap.to(proxy, {
        y: goalScroll,
        duration,
        ease: 'power3.out',
        onUpdate: () => {
          if (isDocScroller) window.scrollTo(0, proxy.y);
          else scroller.scrollTop = proxy.y;
        }
      });
    }
  });

  return () => {
    window.cancelAnimationFrame(rafId);
    if (scrollTween) scrollTween.kill();
  };
}

/**
 * Entrada táctil y serena para modales.
 * @returns {() => void} Función de limpieza para useEffect.
 */
export function animateModalIn(modalEl) {
  if (!modalEl || prefersReducedMotion()) return () => {};

  const ctx = gsap.context(() => {
    gsap.fromTo(
      modalEl,
      { opacity: 0, scale: 0.96, y: 8 },
      {
        opacity: 1,
        scale: 1,
        y: 0,
        duration: 0.22,
        ease: 'power3.out',
        clearProps: 'transform,opacity'
      }
    );
  }, modalEl);

  return () => ctx.revert();
}

/**
 * Coreografía direccional horizontal para cambios de contexto/área
 * (ej. Colegio <-> Universidad). GPU-composited (transform + opacity),
 * interrumpible y con limpieza automática vía gsap.context().
 *
 * @param {HTMLElement | null} containerEl
 * @param {Array<{
 *   selector: string,
 *   x?: number,
 *   y?: number,
 *   scale?: number,
 *   duration?: number,
 *   stagger?: number,
 *   directionalStagger?: boolean,
 *   at?: number
 * }>} groups
 * @param {1 | -1} direction 1 = avanza (entra desde derecha), -1 = retrocede (entra desde izquierda)
 * @returns {() => void} Función de limpieza para useLayoutEffect / useEffect.
 */
export function animateDirectionalSwitch(containerEl, groups = [], direction = 1) {
  if (!containerEl || !Array.isArray(groups) || groups.length === 0 || prefersReducedMotion()) {
    return () => {};
  }

  const dir = direction >= 0 ? 1 : -1;

  const ctx = gsap.context(() => {
    const tl = gsap.timeline();

    groups.forEach((group) => {
      const targets = containerEl.querySelectorAll(group.selector);
      if (!targets || targets.length === 0) return;

      const xOffset = (group.x ?? 24) * dir;
      const yOffset = group.y ?? 0;
      const fromVars = { opacity: 0, x: xOffset };
      const toVars = {
        opacity: 1,
        x: 0,
        duration: group.duration ?? 0.32,
        ease: 'power3.out',
        clearProps: 'transform,opacity'
      };

      if (yOffset !== 0) {
        fromVars.y = yOffset;
        toVars.y = 0;
      }
      if (typeof group.scale === 'number' && group.scale !== 1) {
        fromVars.scale = group.scale;
        toVars.scale = 1;
      }
      if (group.stagger) {
        toVars.stagger = group.directionalStagger
          ? { each: group.stagger, from: dir > 0 ? 'start' : 'end' }
          : group.stagger;
      }

      tl.fromTo(targets, fromVars, toVars, group.at ?? 0);
    });
  }, containerEl);

  return () => ctx.revert();
}
