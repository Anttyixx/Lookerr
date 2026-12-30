import { useLayoutEffect, useRef } from 'react';
import { calm, SPRING, time } from './motion.ts';

/** A spring that goes past its target by at most 4 px, however far it travels. */
function spring(distance: number): string {
  const curve = [0, 0.08, 0.27, 0.5, 0.72, 0.88, 0.98, 1.035, 1.05, 1.045, 1.03, 1.017, 1.007, 1.001, 1];
  const cap = Math.min(1, 4 / (distance * 0.05 || 1));
  const ease = `linear(${curve.map((v) => (v > 1 ? +(1 + (v - 1) * cap).toFixed(4) : v)).join()})`;
  return CSS.supports('transition-timing-function', ease) ? ease : SPRING;
}

/** The colored shape behind the selected menu item. */
export function Highlight({ page }: { page: string }) {
  const ref = useRef<HTMLElement>(null);
  const last = useRef<{ x: number; y: number; page: string } | null>(null);

  useLayoutEffect(() => {
    const shape = ref.current;
    const nav = shape?.parentElement;
    if (!shape || !nav) return;

    const place = (animate: boolean) => {
      const item = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!item) return;
      const now = { x: item.offsetLeft, y: item.offsetTop, page };
      const from = last.current;
      const to = `translate(${now.x}px, ${now.y}px)`;
      const sameSpot = from && from.x === now.x && from.y === now.y;
      if (!sameSpot) {
        const column = !!from && Math.abs(from.y - now.y) > 1;
        const far = column && (page === 'settings') !== (from.page === 'settings');
        if (from && animate && far) hop(shape, to);
        else if (from && animate && !calm()) {
          shape.style.transition = `transform 550ms ${spring(Math.hypot(now.x - from.x, now.y - from.y))}, width 550ms ${SPRING}`;
        } else shape.style.transition = 'none';
      }
      Object.assign(shape.style, { width: `${item.offsetWidth}px`, height: `${item.offsetHeight}px`, transform: to });
      last.current = now;
    };

    place(true);
    // Sizes change with the window, the fonts and the number of menu items.
    const watcher = new ResizeObserver(() => place(false));
    watcher.observe(nav);
    return () => watcher.disconnect();
  }, [page]);

  return <i ref={ref} className="highlight" aria-hidden="true" />;
}

/** Settings is far away, so the shape sinks in where it was and pops out where it lands. */
function hop(shape: HTMLElement, to: string) {
  const from = shape.style.transform;
  for (const animation of shape.getAnimations()) animation.cancel();
  const old = shape.cloneNode() as HTMLElement;
  shape.after(old);
  old.animate(
    { transform: [`${from} scale(1)`, `${from} scale(.72)`], opacity: [1, 0] },
    { duration: time(130), easing: 'cubic-bezier(.4,0,.9,.5)', fill: 'forwards' },
  ).onfinish = () => old.remove();
  shape.style.transition = 'none';
  shape.animate(
    [
      { transform: `${to} scale(.72)`, opacity: 0 },
      { transform: `${to} scale(1.035)`, opacity: 1, offset: 0.55 },
      { transform: `${to} scale(.993)`, opacity: 1, offset: 0.8 },
      { transform: `${to} scale(1)`, opacity: 1 },
    ],
    { duration: time(280), delay: time(70), easing: 'ease-out', fill: 'backwards' },
  );
}
