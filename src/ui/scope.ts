import { Capacitor, Resistor } from '../sim';
import type { GameSession, ObjectiveDef } from '../game';
import { ko } from '../i18n/ko';
import { el, pic, playStrip, px, strip } from './dom';

type Wave = Extract<ObjectiveDef, { kind: 'waveform' }>;

/** 유리(도트): 왼쪽 끝이 충전을 시작한 때, 가로 한 칸 0.5초, 아래 줄이 0 V */
const W = 156;
const H = 95;
const X0 = 7;
const PER_S = 35.2;
const Y0 = 89;
/** 전지 전압이 오는 줄 */
const Y_TOP = 19;
const SPAN = 4;

interface Point {
  t: number;
  cap: number;
  supply: number;
}

/**
 * 파형 창(spec 2.5, 2-6에서만). 축전기가 빈 때부터 왼쪽에서 오른쪽으로 4초를 그린다.
 * 노란 상자가 목표(그 시각의 전압 범위)이고, 방전하면 지워진다.
 */
export class Scope {
  readonly root: HTMLElement;
  private readonly canvas = el('canvas');
  private readonly cap = el('b');
  private readonly supply = el('b');
  private readonly note = el('p');
  private points: Point[] = [];
  private t = 0;

  constructor(
    private readonly session: GameSession,
    private readonly o: Wave,
    private readonly index: number,
    private readonly emf: number,
    scale: number,
  ) {
    this.canvas.width = W;
    this.canvas.height = H;
    Object.assign(this.canvas.style, { width: px(W * scale), height: px(H * scale) });
    const opts = { w: W, h: H, n: 14, fps: 12, scale };
    const on = strip('scope_on', opts);
    void playStrip(on, 'scope_on', opts)
      .finished.then(() => on.remove())
      .catch(() => undefined);
    const mark = (text: string, x: number, y: number, cls = '') =>
      el('span', {
        class: `scope-mark ${cls}`,
        text,
        style: { left: px(x * scale), top: px(y * scale) },
      });
    const row = (ch: string, name: string, value: HTMLElement) =>
      el('div', { class: `scope-row ${ch}` }, el('i'), el('span', { text: name }), value);
    this.root = el(
      'div',
      { class: 'scope' },
      el(
        'div',
        { class: 'scope-glass', style: { width: px(W * scale), height: px(H * scale) } },
        pic('scope_glass', W, H, scale),
        this.canvas,
        mark(`${emf} V`, X0 + 3, Y_TOP + 1),
        mark(`${o.t}초`, X0 + o.t * PER_S + 3, Y0 - 12),
        on,
      ),
      row('ch1', ko.scope.cap, this.cap),
      row('ch2', ko.scope.supply, this.supply),
      this.note,
    );
  }

  private y(v: number): number {
    return Y0 - ((Y0 - Y_TOP) * v) / this.emf;
  }

  /** 저항 앞쪽 전압: 축전기와 한 줄로 흐르는 저항의 전압을 더한 값. 스위치를 닫으면 계단이 된다 */
  private read(): { cap: number; supply: number } {
    const { circuit } = this.session;
    const c = circuit.get(this.o.target);
    if (!(c instanceof Capacitor)) return { cap: 0, supply: 0 };
    const cap = Math.abs(c.charged);
    const i = Math.abs(c.current);
    let supply = cap;
    if (i > 1e-7) {
      for (const e of circuit.elements) {
        if (e instanceof Resistor && Math.abs(Math.abs(e.current) - i) < 0.05 * i) {
          supply += Math.abs(e.voltage);
        }
      }
    }
    return { cap, supply };
  }

  update(dt: number): void {
    this.t += dt;
    const sweep = this.session.rules?.sweeps.get(this.index);
    const v = this.read();
    const time = sweep?.time ?? 0;
    if (time <= 0 || time < (this.points[this.points.length - 1]?.t ?? 0)) this.points = [];
    else {
      if (!this.points.length) this.points.push({ t: 0, cap: 0, supply: v.supply });
      const last = this.points[this.points.length - 1]!;
      if (time > last.t && last.t < SPAN) this.points.push({ t: time, ...v });
    }
    const set = (e: HTMLElement, text: string) => {
      if (e.textContent !== text) e.textContent = text;
    };
    set(this.cap, `${v.cap.toFixed(1)} V`);
    set(this.supply, `${v.supply.toFixed(1)} V`);
    const hit = this.session.rules?.traced.has(this.index) ?? false;
    const missed = !hit && sweep?.sample != null;
    set(this.note, hit ? ko.scope.hit : missed ? ko.scope.miss : time > 0 ? '' : ko.scope.idle);
    this.note.classList.toggle('miss', missed);
    this.draw(hit, missed);
  }

  private draw(hit: boolean, missed: boolean): void {
    const g = this.canvas.getContext('2d')!;
    g.clearRect(0, 0, W, H);
    // 목표: 그 시각을 가운데에 둔 상자
    const x = Math.round(X0 + this.o.t * PER_S);
    const top = Math.round(this.y(this.o.max));
    const bottom = Math.round(this.y(this.o.min));
    const color = missed ? '210, 67, 47' : '242, 193, 78';
    g.fillStyle = `rgba(${color}, ${hit ? 0.5 : 0.24})`;
    g.fillRect(x - 9, top, 19, bottom - top + 1);
    g.fillStyle = `rgba(${color}, 0.95)`;
    for (let i = -9; i <= 9; i += 4) {
      g.fillRect(x + i, top - 1, 2, 1);
      g.fillRect(x + i, bottom + 1, 2, 1);
    }
    for (let i = bottom + 3; i < Y0; i += 4) g.fillRect(x, i, 1, 2);
    this.trace(g, 'supply', '#8f8b84', '#d9d6d0');
    this.trace(g, 'cap', '#c08f34', '#ffd65c');
  }

  private trace(
    g: CanvasRenderingContext2D,
    key: 'cap' | 'supply',
    old: string,
    fresh: string,
  ): void {
    const p = this.points;
    if (!p.length) return;
    const now = p[p.length - 1]!.t;
    let before: number | null = null;
    let i = 0;
    for (let x = X0; x <= X0 + SPAN * PER_S; x++) {
      const t = (x - X0) / PER_S;
      if (t > now) break;
      while (i < p.length - 1 && p[i + 1]!.t <= t) i++;
      const y = Math.round(this.y(p[i]![key]));
      g.fillStyle = now - t < 0.4 ? fresh : old;
      const from = before === null ? (key === 'supply' ? Y0 : y) : before;
      const lo = Math.min(from, y);
      g.fillRect(x, lo, 1, Math.max(1, Math.abs(from - y)) + 1);
      before = y;
    }
    if (now > 0 && now < SPAN && before !== null && Math.floor(this.t * 12) % 2 === 0) {
      g.fillStyle = '#fffbe9';
      g.fillRect(Math.round(X0 + now * PER_S) - 1, before - 1, 3, 3);
    }
  }
}
