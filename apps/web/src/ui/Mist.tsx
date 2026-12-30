import './mist.css';
import { useEffect, useRef } from 'react';

const SIZE = 128;
const COLORS = [
  [124, 108, 255],
  [56, 140, 226],
  [142, 92, 240],
] as const;

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Soft clouds of one color, drawn once at a small size. The browser stretches them. */
function paint(canvas: HTMLCanvasElement, seed: number) {
  const context = canvas.getContext('2d');
  const color = COLORS[seed];
  if (!context || !color) return;
  canvas.width = canvas.height = SIZE;
  const image = context.createImageData(SIZE, SIZE);
  const hash = (x: number, y: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const noise = (x: number, y: number) => {
    const a = Math.floor(x);
    const b = Math.floor(y);
    const u = smooth(x - a);
    const v = smooth(y - b);
    return (
      (hash(a, b) * (1 - u) + hash(a + 1, b) * u) * (1 - v) + (hash(a, b + 1) * (1 - u) + hash(a + 1, b + 1) * u) * v
    );
  };
  const cloud = (x: number, y: number) =>
    noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const warp = cloud(u * 3 + 5, v * 3) * 1.6;
      const edge = Math.hypot(u - 0.5, v - 0.5) * 2;
      const density = Math.min(1, Math.max(0, (cloud(u * 3.2 + warp, v * 3.2 + warp) - 0.3) / 0.45));
      image.data.set([...color, smooth(density) * smooth(Math.max(0, 1 - edge)) * 150], (y * SIZE + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
}

export function Mist() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.querySelectorAll('canvas').forEach(paint), []);
  return (
    <div className="mist" aria-hidden="true" ref={box}>
      <canvas />
      <canvas />
      <canvas />
    </div>
  );
}
