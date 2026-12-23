import { Assets, Rectangle, Sprite, Texture } from 'pixi.js';

interface SpriteMeta {
  f: [number, number, number, number][];
  ax: number;
  ay: number;
}
interface FxMeta {
  w: number;
  h: number;
  n: number;
  cols: number;
}
interface AtlasMeta {
  frames: Record<string, SpriteMeta>;
  fx: Record<string, FxMeta>;
}

export interface Strip {
  tex: Texture[];
  /** 칸 가운데에 오는 점 */
  ax: number;
  ay: number;
}

const base = import.meta.env.BASE_URL + 'art/';

/** 도트 그림 묶음(tools/art/pack_game.py가 만든다). */
export class Atlas {
  private readonly strips = new Map<string, Strip>();
  private readonly fxCache = new Map<string, Promise<Strip>>();

  private readonly sheets: Texture[] = [];
  private readonly extras = new Map<string, Promise<void>>();

  private constructor(
    private readonly meta: AtlasMeta,
    readonly image: CanvasImageSource,
    sheet: Texture,
  ) {
    this.cut(meta, sheet);
  }

  private cut(meta: AtlasMeta, sheet: Texture): void {
    this.sheets.push(sheet);
    for (const [name, m] of Object.entries(meta.frames)) {
      this.strips.set(name, {
        ax: m.ax,
        ay: m.ay,
        tex: m.f.map(
          ([x, y, w, h]) => new Texture({ source: sheet.source, frame: new Rectangle(x, y, w, h) }),
        ),
      });
    }
  }

  /** 한 모드에서만 쓰는 묶음을 처음 쓸 때 더 읽는다 */
  extend(name: string): Promise<void> {
    let p = this.extras.get(name);
    if (!p) {
      p = Atlas.read(name).then(([meta, sheet]) => this.cut(meta, sheet));
      p.catch(() => this.extras.delete(name));
      this.extras.set(name, p);
    }
    return p;
  }

  /** 줄여 그리는 판(아케이드)에서는 도트가 빠지지 않게 섞는다. 제 크기로 그리는 그림은 그대로다 */
  smooth(on: boolean): void {
    for (const s of this.sheets) s.source.scaleMode = on ? 'linear' : 'nearest';
  }

  private static async read(name: string): Promise<[AtlasMeta, Texture]> {
    const [meta, sheet] = await Promise.all([
      fetch(`${base}${name}.json`).then((r) => r.json() as Promise<AtlasMeta>),
      Assets.load<Texture>(`${base}${name}.png`),
    ]);
    sheet.source.scaleMode = 'nearest';
    return [meta, sheet];
  }

  static async load(): Promise<Atlas> {
    const [meta, sheet] = await Atlas.read('atlas');
    return new Atlas(meta, sheet.source.resource as CanvasImageSource, sheet);
  }

  has(name: string): boolean {
    return this.strips.has(name);
  }

  get(name: string): Strip {
    const s = this.strips.get(name);
    if (!s) throw new Error(`그림이 없습니다: ${name}`);
    return s;
  }

  /** 큰 연출은 처음 쓸 때 읽는다. */
  fx(name: string): Promise<Strip> {
    let p = this.fxCache.get(name);
    if (!p) {
      const m = this.meta.fx[name];
      if (!m) throw new Error(`연출 그림이 없습니다: ${name}`);
      p = Assets.load<Texture>(`${base}fx/${name}.png`).then((t) => {
        t.source.scaleMode = 'nearest';
        const tex = Array.from({ length: m.n }, (_, i) => {
          const frame = new Rectangle((i % m.cols) * m.w, Math.floor(i / m.cols) * m.h, m.w, m.h);
          return new Texture({ source: t.source, frame });
        });
        return { tex, ax: m.w / 2, ay: m.h / 2 };
      });
      this.fxCache.set(name, p);
    }
    return p;
  }

  sprite(name: string, x = 0, y = 0): Sprite {
    const s = new Sprite();
    this.show(s, name, 0);
    s.position.set(x, y);
    return s;
  }

  /** 스프라이트에 그림의 i번째 장을 건다(기준점 포함). */
  show(sprite: Sprite, name: string, i = 0): void {
    showStrip(sprite, this.get(name), i);
  }

  /** 9칸 조각 틀을 w×h 도트로 짠다. 리벳 간격이 고르도록 가장자리를 되풀이한다. */
  nine(name: string, corner: number, w: number, h: number): Texture {
    const [sx, sy, n] = this.meta.frames[name]!.f[0]!;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    const p = n - 2 * corner;
    const cw = w - 2 * corner;
    const ch = h - 2 * corner;
    const nx = Math.max(1, Math.round(cw / p));
    const ny = Math.max(1, Math.round(ch / p));
    const cut = (i: number, len: number, count: number) => Math.round((i * len) / count);
    const put = (
      ox: number,
      oy: number,
      ow: number,
      oh: number,
      dx: number,
      dy: number,
      dw: number,
      dh: number,
    ) => g.drawImage(this.image, sx + ox, sy + oy, ow, oh, dx, dy, dw, dh);
    for (let j = 0; j < ny; j++) {
      const y0 = corner + cut(j, ch, ny);
      const y1 = corner + cut(j + 1, ch, ny);
      for (let i = 0; i < nx; i++) {
        const x0 = corner + cut(i, cw, nx);
        const x1 = corner + cut(i + 1, cw, nx);
        put(corner, corner, p, p, x0, y0, x1 - x0, y1 - y0);
      }
      put(0, corner, corner, p, 0, y0, corner, y1 - y0);
      put(n - corner, corner, corner, p, w - corner, y0, corner, y1 - y0);
    }
    for (let i = 0; i < nx; i++) {
      const x0 = corner + cut(i, cw, nx);
      const x1 = corner + cut(i + 1, cw, nx);
      put(corner, 0, p, corner, x0, 0, x1 - x0, corner);
      put(corner, n - corner, p, corner, x0, h - corner, x1 - x0, corner);
    }
    for (const [ox, dx] of [
      [0, 0],
      [n - corner, w - corner],
    ] as const) {
      put(ox, 0, corner, corner, dx, 0, corner, corner);
      put(ox, n - corner, corner, corner, dx, h - corner, corner, corner);
    }
    const t = Texture.from(canvas);
    t.source.scaleMode = 'nearest';
    return t;
  }
}

export function showStrip(sprite: Sprite, strip: Strip, i: number): void {
  const t = strip.tex[((i % strip.tex.length) + strip.tex.length) % strip.tex.length]!;
  if (sprite.texture !== t) sprite.texture = t;
  sprite.pivot.set(strip.ax, strip.ay);
}
