import { el, pic, px } from './dom';

const W = 320;
const H = 170;
/** 종이(도트): 세로줄 16도트 = 0.25초, 가로줄 15도트 = 1 V */
const X0 = 18;
const PER_S = 64;
const Y0 = 145;
const PER_V = 15;
/** 종이가 인쇄 막대에 닿는 곳까지 */
const SPAN = 4;

/** 해설의 파형 인쇄지(2-6). volts(t) = 충전을 시작한 뒤 t초의 축전기 전압 */
export class Printout {
  readonly root: HTMLElement;
  private readonly canvas = el('canvas');
  private readonly marks: HTMLElement[];

  constructor(
    private readonly volts: (t: number) => number,
    private readonly goal: { t: number; min: number; max: number },
    emf: number,
    scale: number,
  ) {
    this.canvas.width = W;
    this.canvas.height = H;
    const size = { width: px(W * scale), height: px(H * scale) };
    Object.assign(this.canvas.style, size);
    const mark = (text: string, x: number, y: number) =>
      el('span', { text, style: { left: px(x * scale), top: px(y * scale) } });
    const x = X0 + goal.t * PER_S;
    this.marks = [
      mark(`${goal.t.toFixed(1)}초`, x + 5, Y0 - 17),
      mark(`${volts(goal.t).toFixed(1)} V`, x + 14, Y0 - volts(goal.t) * PER_V + 6),
    ];
    this.root = el(
      'div',
      { class: 'printout', style: size },
      pic('printout', W, H, scale),
      this.canvas,
      mark(`${emf} V`, X0 + 4, Y0 - emf * PER_V - 15),
      ...this.marks,
    );
  }

  /** marked: 목표 띠와 63% 자리를 함께 보인다 */
  show(marked: boolean): void {
    for (const m of this.marks) m.hidden = !marked;
    const g = this.canvas.getContext('2d')!;
    g.clearRect(0, 0, W, H);
    const y = (v: number) => Math.round(Y0 - v * PER_V);
    if (marked) {
      const x = Math.round(X0 + this.goal.t * PER_S);
      g.fillStyle = 'rgba(201, 124, 20, 0.35)';
      g.fillRect(
        X0,
        y(this.goal.max),
        Math.round(SPAN * PER_S),
        y(this.goal.min) - y(this.goal.max),
      );
      g.fillStyle = '#8a3a14';
      for (let i = y(this.volts(this.goal.t)); i < Y0; i += 5) g.fillRect(x, i, 1, 3);
    }
    g.fillStyle = '#2a2622';
    let before = y(0);
    for (let x = 0; x <= SPAN * PER_S; x++) {
      const now = y(this.volts(x / PER_S));
      g.fillRect(X0 + x, Math.min(before, now), 2, Math.abs(before - now) + 2);
      before = now;
    }
    if (marked) {
      g.fillStyle = '#8a3a14';
      g.fillRect(X0 + this.goal.t * PER_S - 2, y(this.volts(this.goal.t)) - 2, 6, 6);
    }
  }
}
