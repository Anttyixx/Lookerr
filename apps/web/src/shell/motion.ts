export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Animation time, or none when the person asked for less motion. */
export const time = (ms: number) => (calm() ? 0 : ms);
export const SPRING = 'cubic-bezier(.32,.72,0,1)';
