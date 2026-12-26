import { el } from './dom';

/** 큰 글자를 배경 그림과 같은 도트로 찍는다: 층이 진 금속색, 위쪽 빛과 아래쪽 그늘, 긁힌 자국, 검은 테두리 */
export type Tone = 'metal' | 'charged' | 'hot';

type Rgb = [number, number, number];
/** 위에서 아래로 */
const RAMP: Record<Tone, Rgb[]> = {
  metal: [
    [236, 232, 224],
    [212, 207, 199],
    [186, 181, 174],
    [156, 151, 145],
    [122, 117, 112],
  ],
  charged: [
    [255, 236, 170],
    [248, 212, 110],
    [238, 184, 70],
    [210, 150, 50],
    [166, 112, 38],
  ],
  hot: [
    [255, 190, 150],
    [246, 140, 100],
    [228, 96, 68],
    [196, 62, 44],
    [140, 38, 30],
  ],
};
const EDGE: Record<Tone, Rgb> = {
  metal: [255, 253, 248],
  charged: [255, 250, 225],
  hot: [255, 224, 200],
};
/** 도트 하나를 재는 데 쓰는 촘촘한 점 */
const FINE = 4;
const PAD = 3;

const latin = 'Tektur';
const hangul = 'Black Han Sans';
const isHangul = (c: string) => /[ㄱ-ㆎ가-힣]/.test(c);

/** 자리마다 늘 같은 잡음 0..1 */
function noise(x: number, y: number): number {
  let h = Math.imul(x + 11, 374761393) ^ Math.imul(y + 7, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

interface Run {
  text: string;
  sub: boolean;
}

/** 아래 첨자는 P_{정격}처럼 적는다 */
function runs(text: string): Run[] {
  return text
    .split(/(_\{[^}]*\})/)
    .filter(Boolean)
    .map((t) =>
      t.startsWith('_{') ? { text: t.slice(2, -1), sub: true } : { text: t, sub: false },
    );
}
export const plainText = (text: string) => text.replace(/_\{([^}]*)\}/g, '$1');

interface Options {
  /** 글자 크기 px(1920×1080 기준). CSS의 font-size가 다르면 그 비율로 늘고 준다 */
  size: number;
  /** 도트 한 칸의 px */
  dot: number;
  tone?: Tone;
  /** 자간 em */
  gap?: number;
}

export class PixelText {
  readonly root: HTMLElement;
  private readonly canvas = document.createElement('canvas');
  private text = '';

  constructor(
    cls: string,
    text: string,
    private readonly o: Options,
  ) {
    this.root = el('div', { class: `${cls} pixel-text` }, this.canvas);
    this.root.setAttribute('role', 'img');
    this.set(text);
  }

  set(text: string): void {
    if (text === this.text) return;
    this.text = text;
    this.root.setAttribute('aria-label', plainText(text));
    this.draw();
    // 글꼴이 아직 없으면 오는 대로 다시 찍는다.
    const plain = plainText(text);
    void Promise.all([
      document.fonts.load(`900 20px ${latin}`, plain),
      document.fonts.load(`400 20px '${hangul}'`, plain),
    ]).then((got) => {
      if (this.text === text && got.some((f) => f.length)) this.draw();
    });
  }

  private draw(): void {
    const { size, dot, tone = 'metal', gap = 0.03 } = this.o;
    const em = Math.round(size / dot);
    const px = em * FINE;
    const fine = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const font = (c: string, k: number) =>
      isHangul(c) ? `400 ${px * k}px '${hangul}'` : `900 ${px * k}px ${latin}, sans-serif`;
    const glyphs: { c: string; x: number; k: number; sub: boolean }[] = [];
    let x = 0;
    for (const run of runs(this.text)) {
      const k = run.sub ? 0.56 : 1;
      for (const c of run.text) {
        fine.font = font(c, k);
        glyphs.push({ c, x, k, sub: run.sub });
        x += fine.measureText(c).width + gap * px * k;
      }
    }
    const w = Math.ceil(x / FINE) + 2 * PAD;
    const h = Math.ceil(em * 1.2) + 2 * PAD;
    fine.canvas.width = w * FINE;
    fine.canvas.height = h * FINE;
    fine.fillStyle = '#fff';
    fine.textBaseline = 'alphabetic';
    const base = (PAD + em * 0.86) * FINE;
    for (const g of glyphs) {
      fine.font = font(g.c, g.k);
      fine.fillText(g.c, PAD * FINE + g.x, base + (g.sub ? px * 0.14 : 0));
    }
    const src = fine.getImageData(0, 0, w * FINE, h * FINE).data;
    const on = new Uint8Array(w * h);
    let top = h;
    let bottom = 0;
    for (let y = 0; y < h; y++) {
      for (let cx = 0; cx < w; cx++) {
        let sum = 0;
        for (let j = 0; j < FINE; j++) {
          for (let i = 0; i < FINE; i++) {
            sum += src[((y * FINE + j) * w * FINE + cx * FINE + i) * 4 + 3]!;
          }
        }
        if (sum < 255 * FINE * FINE * 0.47) continue;
        on[y * w + cx] = 1;
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    this.paint(on, w, h, top, bottom, tone);
    Object.assign(this.canvas.style, {
      height: `${(h * dot) / size}em`,
      margin: `${(-PAD * dot) / size}em ${(-PAD * dot) / size}em ${-((h - PAD - em) * dot) / size}em`,
    });
  }

  private paint(on: Uint8Array, w: number, h: number, top: number, bottom: number, tone: Tone) {
    this.canvas.width = w;
    this.canvas.height = h;
    const g = this.canvas.getContext('2d')!;
    const img = g.createImageData(w, h);
    const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? on[y * w + x]! : 0);
    const put = (x: number, y: number, [r, gr, b]: Rgb) =>
      img.data.set([r, gr, b, 255], (y * w + x) * 4);
    const ramp = RAMP[tone];
    // 작은 글자는 자국이 획을 끊어 보이지 않게 옅게 넣는다.
    const wear = bottom - top > 26 ? 2 : 1;
    const often = wear > 1 ? 1 : 0.4;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!at(x, y)) {
          const near =
            at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) || at(x - 1, y - 1) ||
            at(x + 1, y - 1) || at(x, y - 2); // prettier-ignore
          if (near) put(x, y, [10, 9, 9]);
          continue;
        }
        const t = (y - top) / Math.max(1, bottom - top);
        // 단계 사이는 번갈아 찍어 잇는다
        const level = t * (ramp.length - 1.4) + ((x + y) % 2 ? 0.22 : -0.22);
        let i = Math.max(0, Math.min(ramp.length - 1, Math.round(level)));
        const n = noise(x, y);
        // 긁힌 자국과 때: 비스듬한 짧은 줄, 아래로 갈수록 잦다
        const scratch = noise(Math.floor((x + 2 * y) / 3), Math.floor((x - y) / 9)) < 0.035 * often;
        if (scratch || n < (0.03 + 0.07 * t) * often)
          i = Math.min(ramp.length - 1, i + (scratch ? wear : 1));
        let c = ramp[i]!;
        if (!at(x, y - 1) && n > 0.12) c = EDGE[tone];
        else if (!at(x, y + 1)) c = ramp[ramp.length - 1]!;
        put(x, y, c);
      }
    }
    g.putImageData(img, 0, 0);
  }
}

export const pixelText = (cls: string, text: string, o: Options): HTMLElement =>
  new PixelText(cls, text, o).root;
