import { settings } from '../app/settings';
import { ko } from '../i18n/ko';
import { el } from './dom';
import { pixelText } from './pixelText';

const W = 480;
const H = 270;
/** city_zone.png에 적힌 구역 수(tools/art/events36.py) */
const ZONES = 6;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 구역의 불이 나가고 들어올 때의 깜빡임(밝기 차례) */
const OUT = [0.3, 0.9, 0.1, 0.6, 0];
const IN = [0.7, 0.1, 0.9, 0.3, 1];
const BEAT = 55;

type Pixels = Uint8ClampedArray;
let art: Promise<[Pixels, Pixels, Pixels]> | null = null;

async function read(name: string): Promise<Pixels> {
  const img = new Image();
  img.src = `${import.meta.env.BASE_URL}art/ui/${name}.png`;
  await img.decode();
  const g = el('canvas').getContext('2d')!;
  Object.assign(g.canvas, { width: W, height: H });
  g.drawImage(img, 0, 0, W, H);
  return g.getImageData(0, 0, W, H).data;
}

/**
 * 메인 화면의 도시. 구역마다 불을 끄고 켠다(Boss Stage).
 * 회로 하나가 구역 하나이고, 회로가 여섯보다 적으면 이웃한 구역을 묶는다.
 */
export class City {
  readonly root = el('canvas', { class: 'city' });
  private readonly g = this.root.getContext('2d')!;
  private readonly levels: number[];
  private pixels: [Pixels, Pixels, Pixels] | null = null;
  readonly ready: Promise<void>;

  constructor(
    private readonly count: number,
    lit: number,
  ) {
    Object.assign(this.root, { width: W, height: H });
    this.levels = Array.from({ length: count }, (_, i) => (i < lit ? 1 : 0));
    art ??= Promise.all([read('bg_menu'), read('city_dark'), read('city_zone')]);
    this.ready = art.then((p) => {
      this.pixels = p;
      this.draw();
    });
    this.ready.catch(() => (art = null));
  }

  /** 모든 구역을 한꺼번에 */
  all(level: number): void {
    this.levels.fill(level);
    this.draw();
  }

  /** 구역 하나를 깜빡이며 끄거나 켠다 */
  async turn(i: number, on: boolean): Promise<void> {
    for (const v of settings.reduceMotion ? [on ? 1 : 0] : on ? IN : OUT) {
      this.levels[i] = v;
      this.draw();
      await new Promise((r) => window.setTimeout(r, BEAT));
    }
  }

  private draw(): void {
    if (!this.pixels) return;
    const [lit, dark, zone] = this.pixels;
    const out = this.g.createImageData(W, H);
    const d = out.data;
    const level = Array.from(
      { length: ZONES },
      (_, z) => this.levels[Math.floor((z * this.count) / ZONES)]!,
    );
    for (let k = 0, i = 0; k < W * H; k++, i += 4) {
      const near = level[Math.round(zone[i]! / 40)]!;
      const next = level[Math.round(zone[i + 1]! / 40)]!;
      // 창문과 도선은 제 구역만 따르고, 땅과 하늘의 빛은 옆 구역까지 번진다.
      const lamp = lit[i]! > 120 && lit[i]! > lit[i + 2]! * 1.5;
      let v = near;
      if (!lamp) {
        const mix = near + ((next - near) * zone[i + 2]!) / 255;
        const dither = BAYER[(Math.floor(k / W) & 3) * 4 + ((k % W) & 3)]! / 16;
        v = Math.min(1, Math.floor(mix * 8 + dither) / 8);
      }
      for (let c = 0; c < 3; c++) d[i + c] = dark[i + c]! + (lit[i + c]! - dark[i + c]!) * v;
      d[i + 3] = 255;
    }
    this.g.putImageData(out, 0, 0);
  }
}

const pause = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/** 다 이겼다: 캄캄한 도시가 구역마다 켜지고 STAGE CLEAR. 도시는 결과 화면 뒤에 남는다 */
export async function cityRelit(ui: HTMLElement, count: number): Promise<void> {
  const city = new City(count, 0);
  const sign = el(
    'div',
    { class: 'city-sign' },
    pixelText('city-clear', 'STAGE CLEAR', { size: 172, dot: 4, tone: 'charged', gap: 0.05 }),
    pixelText('city-name', ko.boss.name, { size: 60, dot: 2, gap: 0.04 }),
  );
  sign.hidden = true;
  const root = el('div', { class: 'boss-page city-page' }, city.root, sign);
  ui.append(root);
  await city.ready.catch(() => undefined);
  await pause(600);
  for (let i = 0; i < count && root.isConnected; i++) {
    await city.turn(i, true);
    await pause(170);
  }
  sign.hidden = false;
  await pause(2300);
  sign.hidden = true;
}

/** 도중에 끝났다: 켠 구역까지만 불이 남은 도시. 결과 화면 뒤에 남는다 */
export async function cityLeft(ui: HTMLElement, count: number, lit: number): Promise<void> {
  const city = new City(count, lit);
  const sign = el(
    'div',
    { class: 'city-sign' },
    pixelText('city-name big', ko.boss.left(lit, count), { size: 100, dot: 3, tone: 'charged' }),
  );
  ui.append(el('div', { class: 'boss-page city-page' }, city.root, sign));
  await city.ready.catch(() => undefined);
  await pause(1900);
  sign.hidden = true;
}
