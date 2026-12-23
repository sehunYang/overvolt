import { RHEOSTAT_STEP } from '../game';
import { ohms } from './format';
import { el, pic, playStrip, px, strip } from './dom';

/** 슬라이더 판(도트): 홈의 0 Ω과 최대 자리, 손잡이 가운데 줄 */
const X0 = 29;
const X1 = 137;
const ROW = 23;
const THUMB = { w: 38, h: 32, n: 6, fps: 10 };

/** 가변저항을 누르면 판 아래에 뜨는 슬라이더 (시안 v3.71) */
export class RheoSlider {
  readonly root: HTMLElement;
  private readonly thumb: HTMLElement;
  private readonly value = el('span', { class: 'rheo-value' });
  private ohms = -1;

  constructor(
    readonly id: string,
    private readonly max: number,
    private readonly scale: number,
    at: { x: number; bottom: number },
    onChange: (ohms: number) => void,
  ) {
    const k = scale;
    this.thumb = strip('rheo_thumb_hold', { ...THUMB, scale: k });
    this.hold(false);
    const o = { w: 220, h: 71, n: 8, fps: 16, scale: k };
    const opening = strip('rheo_slider_open', o);
    opening.classList.add('opening');
    Object.assign(opening.style, { left: px(-10 * k), top: px(-10 * k) });
    this.root = el(
      'div',
      {
        class: 'rheo-slider',
        style: {
          left: px(at.x - 100 * k),
          top: px(at.bottom - 51 * k),
          width: px(200 * k),
          height: px(51 * k),
        },
      },
      pic('rheo_slider', 200, 51, k),
      this.thumb,
      this.value,
      opening,
    );
    Object.assign(this.value.style, {
      left: px(158 * k),
      top: px(14 * k),
      width: px(30 * k),
      height: px(20 * k),
      fontSize: px(9 * k),
      lineHeight: px(20 * k),
    });
    void playStrip(opening, 'rheo_slider_open', o)
      .finished.then(() => {
        opening.remove();
        this.root.classList.add('ready');
      })
      .catch(() => undefined);
    const drag = (e: PointerEvent) => {
      const r = this.root.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 200;
      const f = Math.max(0, Math.min(1, (x - X0) / (X1 - X0)));
      const v = Math.round((f * max) / RHEOSTAT_STEP) * RHEOSTAT_STEP;
      if (v !== this.ohms) onChange(v);
    };
    this.root.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.root.setPointerCapture(e.pointerId);
      this.hold(true);
      drag(e);
    });
    this.root.addEventListener('pointermove', (e) => {
      if (this.root.hasPointerCapture(e.pointerId)) drag(e);
    });
    for (const n of ['pointerup', 'pointercancel'] as const) {
      this.root.addEventListener(n, () => this.hold(false));
    }
  }

  private hold(on: boolean): void {
    const o = { ...THUMB, scale: this.scale, loop: true };
    const a = playStrip(this.thumb, 'rheo_thumb_hold', o);
    if (!on) a.pause();
  }

  update(r: number): void {
    if (r === this.ohms) return;
    this.ohms = r;
    const k = this.scale;
    Object.assign(this.thumb.style, {
      left: px((X0 + ((X1 - X0) * r) / this.max - 19) * k),
      top: px((ROW - 16) * k),
    });
    this.value.textContent = ohms(r);
  }

  close(): void {
    this.root.remove();
  }
}
