import * as React from 'react';

interface RidgeSpec {
  readonly heights: readonly number[];
  readonly colorVar: string;
  readonly fallback: string;
  readonly rough: number;
  readonly trees: number;
}

/**
 * Phong cảnh trang đăng nhập kế thừa từ bản QA_Web gốc: vẽ tĩnh bằng
 * canvas theo kích thước thật của panel (đồi lượn sóng fractal, rừng
 * thông dày dần về phía trước, grain). Màu lấy từ CSS token để theme
 * vẫn là một nguồn duy nhất.
 */
const RIDGES: readonly RidgeSpec[] = [
  {
    heights: [0.49, 0.52, 0.48, 0.53, 0.55, 0.5, 0.56, 0.52, 0.56, 0.55, 0.54, 0.49, 0.46],
    colorVar: '--color-cover-ridge-1',
    fallback: '#c0d9d1',
    rough: 0.008,
    trees: 0,
  },
  {
    heights: [0.5, 0.54, 0.56, 0.55, 0.61, 0.58, 0.57, 0.6, 0.57, 0.55, 0.54],
    colorVar: '--color-cover-ridge-2',
    fallback: '#92bfba',
    rough: 0.008,
    trees: 0,
  },
  {
    heights: [0.66, 0.64, 0.67, 0.65, 0.63, 0.61, 0.63, 0.59, 0.55, 0.54, 0.48],
    colorVar: '--color-cover-ridge-3',
    fallback: '#6baba8',
    rough: 0.008,
    trees: 3,
  },
  {
    heights: [0.52, 0.59, 0.61, 0.65, 0.67, 0.72, 0.7, 0.73, 0.73, 0.71, 0.74],
    colorVar: '--color-cover-ridge-4',
    fallback: '#498e8d',
    rough: 0.007,
    trees: 6,
  },
  {
    heights: [0.84, 0.8, 0.78, 0.76, 0.74, 0.72, 0.68, 0.66, 0.6],
    colorVar: '--color-cover-ridge-5',
    fallback: '#2a7176',
    rough: 0.006,
    trees: 10,
  },
  {
    heights: [0.63, 0.69, 0.75, 0.79, 0.82, 0.87, 0.89, 0.91, 0.95],
    colorVar: '--color-cover-ridge-6',
    fallback: '#18525c',
    rough: 0.007,
    trees: 21,
  },
  {
    heights: [1.08, 0.99, 0.96, 0.91, 0.88, 0.84, 0.81, 0.79, 0.7],
    colorVar: '--color-cover-ridge-7',
    fallback: '#113e4b',
    rough: 0.005,
    trees: 34,
  },
  {
    heights: [0.8, 0.87, 0.91, 0.96, 1.04, 1.08, 1.05, 1, 0.94],
    colorVar: '--color-cover-ridge-8',
    fallback: '#102b39',
    rough: 0.006,
    trees: 61,
  },
];

const BIRDS: readonly (readonly [number, number, number])[] = [
  [0.236, 0.423, 1],
  [0.202, 0.449, 0.66],
  [0.269, 0.441, 0.55],
  [0.293, 0.429, 0.4],
];

function readToken(canvas: HTMLCanvasElement, name: string, fallback: string): string {
  const value = getComputedStyle(canvas).getPropertyValue(name).trim();
  return value || fallback;
}

function hexToRgb(hex: string): readonly [number, number, number] {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return [255, 254, 244];
  const int = Number.parseInt(match[1]!, 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

function paint(canvas: HTMLCanvasElement): void {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;

  const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1), 2400 / Math.max(w, h));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);

  const maybeContext = canvas.getContext('2d');
  if (!maybeContext) return;
  const c: CanvasRenderingContext2D = maybeContext;
  c.scale(scale, scale);

  // Thứ tự gọi rand() quyết định hình dạng đồi/cây: giữ nguyên seed và
  // trình tự như bản gốc để tranh vẽ ra đúng bố cục đã chọn.
  let seed = 38356;
  const rand = (): number => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const sky = c.createLinearGradient(0, 0, 0, h * 0.68);
  sky.addColorStop(0, readToken(canvas, '--color-cover-1', '#ceedeb'));
  sky.addColorStop(0.77, readToken(canvas, '--color-cover-2', '#fbf8e9'));
  sky.addColorStop(1, readToken(canvas, '--color-cover-3', '#f5e9cc'));
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  const u = Math.min(w, h);
  const sunColor = readToken(canvas, '--color-cover-sun', '#fffef4');
  const [sr, sg, sb] = hexToRgb(sunColor);
  const sunX = 0.65 * w;
  const sunY = 0.507 * h;
  const glow = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, 0.24 * u);
  glow.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, 0.55)`);
  glow.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0)`);
  c.fillStyle = glow;
  c.fillRect(sunX - 0.24 * u, sunY - 0.24 * u, 0.48 * u, 0.48 * u);

  c.fillStyle = sunColor;
  c.beginPath();
  c.arc(sunX, sunY, 0.076 * u, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = readToken(canvas, '--color-cover-bird', '#365b60');
  for (const [bx, by, size] of BIRDS) {
    c.save();
    c.translate(w * bx, h * by);
    c.scale((size * u) / 680, (size * u) / 680);
    c.beginPath();
    c.moveTo(-12, -3);
    c.quadraticCurveTo(-5, -4, 0, 0);
    c.quadraticCurveTo(4, -6, 10, -6);
    c.quadraticCurveTo(4, -4, 0, 3);
    c.quadraticCurveTo(-4, -1, -12, -3);
    c.fill();
    c.restore();
  }

  function ridge(spec: RidgeSpec): void {
    const phases = Array.from({ length: 9 }, () => rand() * 7);
    const points = spec.heights;
    function heightAt(t: number): number {
      const i = Math.min(points.length - 2, Math.floor(t * (points.length - 1)));
      const f = t * (points.length - 1) - i;
      let v = points[i]! * (1 - f) + points[i + 1]! * f;
      for (let j = 0; j < phases.length; j += 1) {
        v += spec.rough * Math.sin(t * 16 * 2.07 ** j + phases[j]!) * 0.59 ** j;
      }
      return h * v;
    }

    c.fillStyle = readToken(canvas, spec.colorVar, spec.fallback);
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 0.75) {
      c.lineTo(x, heightAt(x / w));
    }
    c.lineTo(w, h);
    c.closePath();
    c.fill();

    if (!spec.trees) return;
    for (let x = 0; x < w; x += 0.7 + rand() * spec.trees * 0.06) {
      const y = heightAt(x / w) + 2;
      const s = (0.14 + rand() ** 3) * spec.trees * (u / 650);
      c.beginPath();
      c.moveTo(x, y - s);
      for (const side of [1, -1] as const) {
        c.moveTo(x, y - s);
        for (let j = 1; j <= 9; j += 1) {
          c.lineTo(x + side * s * (0.023 + j * 0.013) * (0.6 + 0.5 * rand()), y - s + (j * s) / 9);
          c.lineTo(x + side * s * j * 0.006, y - s + ((j - 0.34) * s) / 9);
        }
        c.lineTo(x, y + 1);
        c.closePath();
      }
      c.fill();
    }
  }

  for (const spec of RIDGES) {
    ridge(spec);
  }

  // Grain dạng tile xám trung tính phủ overlay: cùng chất liệu nhiễu
  // như bản gốc nhưng rẻ hơn nhiều so với duyệt từng pixel của canvas lớn.
  const tileSize = 144;
  const tile = document.createElement('canvas');
  tile.width = tileSize;
  tile.height = tileSize;
  const tileCtx = tile.getContext('2d');
  if (tileCtx) {
    const image = tileCtx.createImageData(tileSize, tileSize);
    for (let i = 0; i < image.data.length; i += 4) {
      const v = 128 + (rand() - 0.5) * 10;
      image.data[i] = v;
      image.data[i + 1] = v;
      image.data[i + 2] = v;
      image.data[i + 3] = 255;
    }
    tileCtx.putImageData(image, 0, 0);
    const pattern = c.createPattern(tile, 'repeat');
    if (pattern) {
      c.save();
      c.globalCompositeOperation = 'overlay';
      c.globalAlpha = 0.5;
      c.fillStyle = pattern;
      c.fillRect(0, 0, w, h);
      c.restore();
    }
  }
}

export function CoverLandscape({ className }: { className?: string | undefined }) {
  const ref = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    paint(canvas);
    if (typeof ResizeObserver === 'undefined') return;

    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => paint(canvas));
    });
    observer.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
