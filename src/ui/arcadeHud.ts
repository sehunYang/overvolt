import type { ArcadeRules, GameSession, Order } from '../game';
import { ko } from '../i18n/ko';
import { GAUGE, GAUGES, GOALS, MINI } from '../render/layout';
import { dom, el, metal, playStrip, px, strip } from './dom';
import { ohms, ohmsNow } from './format';
import { gaugeFace, meterText, readMeter, TagLayer, type MeterInfo } from './hud';
import { num } from './overlays';
import { PixelText } from './pixelText';

const ICON: Record<Order['kind'], string> = {
  lit: 'lit',
  current: 'current',
  resistance: 'resistance',
  voltage: 'voltage',
  balance: 'galvo',
};
const ART = { w: 64, h: 64, scale: 1.5 };

/** 이름표를 단 계측기(A1, V1 …) */
export interface NamedMeter extends MeterInfo {
  name: string;
}

/** i번째 계기의 왼쪽 위(도트) */
type Place = (i: number) => { x: number; y: number };

interface OrderBox {
  root: HTMLElement;
  icon: HTMLElement;
  now: HTMLElement;
  bar: HTMLElement;
  met: boolean;
}

const set = (e: HTMLElement, text: string) => {
  if (e.textContent !== text) e.textContent = text;
};

/** 아케이드의 글자 층: 점수, 레벨, 콤보, 주문, 계기 */
export class ArcadeHud extends TagLayer {
  private readonly rules: ArcadeRules;
  private readonly score = el('span');
  private readonly level = el('span', { class: 'arc-level' });
  private readonly combo = el('span');
  private readonly comboBox: HTMLElement;
  private readonly comboBar = el('i');
  private readonly b2b = el('b', { text: 'B2B' });
  private readonly list: HTMLElement;
  private readonly wait = el('p', { class: 'arc-wait', text: ko.arcade.waiting });
  private readonly boxes = new Map<number, OrderBox>();
  private faces: { root: HTMLElement; value: HTMLElement }[] = [];
  private faceKey = '';
  private readonly flashText = new PixelText('arc-flash', 'LEVEL', { size: 84, dot: 3, gap: 0.06 });
  private readonly flash = this.flashText.root;
  private readonly note = el('p', { class: 'arc-note' });
  private shown = 0;

  constructor(
    private readonly session: GameSession,
    private readonly phone: boolean,
  ) {
    super();
    this.root.classList.add('arcade');
    this.rules = session.arcade!;
    this.comboBox = el(
      'div',
      { class: 'arc-combo' },
      el('div', { class: 'charged' }, this.combo),
      el('div', { class: 'arc-bar' }, this.comboBar),
      this.b2b,
    );
    this.list = el('div', {
      class: 'goals',
      style: phone
        ? {}
        : { left: dom(GOALS.x + 32), top: dom(GOALS.y + 36), width: dom(GOALS.w - 56) },
    });
    this.list.append(
      el('h2', { class: 'metal' }, el('span', { text: ko.arcade.orders })),
      this.wait,
    );
    this.root.append(
      el('div', { class: 'arc-score metal' }, this.score),
      this.level,
      this.comboBox,
      this.list,
      this.flash,
      this.note,
    );
  }

  private text(o: Order, names: ReadonlyMap<string, string>): string {
    const t = ko.arcade;
    const name = names.get(o.target ?? '') ?? '';
    switch (o.kind) {
      case 'lit':
        return t.lit(this.rules.config.lit);
      case 'current':
        return t.current(name, `${o.goal.toFixed(2)} A`);
      case 'voltage':
        return t.voltage(name, `${o.goal} V`);
      case 'balance':
        return t.balance(name);
      case 'resistance':
        return ko.goal.resistance(...o.probes!, ohms(o.goal).replace('Ω', ' Ω'));
    }
  }

  private now(o: Order): string {
    if (o.kind === 'resistance') return ohmsNow(o.value);
    if (o.value === null) return '';
    if (o.kind === 'lit') return ko.goal.now(`${Math.round(o.value * 100)}%`);
    return o.kind === 'voltage' ? ko.goal.now(`${o.value.toFixed(1)} V`) : '';
  }

  private box(o: Order, names: ReadonlyMap<string, string>): OrderBox {
    const icon = strip(`goal_idle_${ICON[o.kind]}`, { ...ART, n: 1, fps: 1 });
    const now = el('span', { class: 'now' });
    const bar = el('i');
    const root = el(
      'div',
      { class: 'goal order' },
      icon,
      el(
        'div',
        {},
        el('span', { text: this.text(o, names) }),
        now,
        el('div', { class: 'arc-bar' }, bar),
      ),
    );
    this.list.append(root);
    return { root, icon, now, bar, met: false };
  }

  /** meters: 판 위의 계측기. 앞의 둘은 큰 계기, 나머지는 작은 계기 */
  update(meters: readonly NamedMeter[], big: Place, mini: Place): void {
    const { rules } = this;
    const names = new Map(meters.map((m) => [m.id, m.name]));
    // 점수는 빠르게 굴러 올라간다.
    this.shown += Math.ceil((rules.score - this.shown) * 0.2);
    set(this.score, num(this.shown));
    const { boss } = rules;
    set(
      this.level,
      boss
        ? `${Math.min(rules.step + 1, boss.steps.length)} / ${boss.steps.length}`
        : ko.arcade.lv(rules.level),
    );
    const chained = rules.comboLeft > 0;
    this.comboBox.style.visibility = chained ? '' : 'hidden';
    if (chained) set(this.combo, `×${rules.comboTimes} COMBO`);
    const { window } = rules.config.combo;
    this.comboBar.style.width = `${(rules.comboLeft / (window * 60)) * 100}%`;
    this.b2b.style.visibility = chained && rules.chain ? '' : 'hidden';

    for (const [id, b] of this.boxes) {
      if (rules.orders.some((o) => o.id === id)) continue;
      b.root.remove();
      this.boxes.delete(id);
    }
    for (const o of rules.orders) {
      let b = this.boxes.get(o.id);
      if (!b) this.boxes.set(o.id, (b = this.box(o, names)));
      set(b.now, this.now(o));
      b.bar.style.width = `${Math.max(0, o.left / o.total) * 100}%`;
      b.root.classList.toggle('late', o.left / o.total < 0.2);
      if (b.met === o.met) continue;
      b.met = o.met;
      b.root.classList.toggle('met', o.met);
      const n = o.met ? 8 : 1;
      const art = `goal_${o.met ? 'hold' : 'idle'}_${ICON[o.kind]}`;
      playStrip(b.icon, art, { ...ART, n, fps: 10, loop: o.met });
    }
    this.wait.style.display = rules.orders.length ? 'none' : '';
    this.meters(meters, big, mini);
    this.sweepTags();
  }

  private meters(meters: readonly NamedMeter[], big: Place, mini: Place) {
    const key = meters.map((m) => m.id).join();
    if (key !== this.faceKey) {
      this.faceKey = key;
      for (const f of this.faces) f.root.remove();
      this.faces = meters.map((m, i) => {
        const f = i < GAUGES.length ? gaugeFace(m, i, this.phone, m.name) : this.miniFace(m);
        this.root.append(f.root);
        return f;
      });
    }
    meters.forEach((m, i) => {
      const f = this.faces[i]!;
      const value = readMeter(this.session, m);
      set(f.value, meterText(m, value));
      f.value.classList.toggle('over', Math.abs(value) > m.range * 1.02);
      const small = i >= GAUGES.length;
      const at = small ? mini(i - GAUGES.length) : big(i);
      if (small) Object.assign(f.root.style, { left: dom(at.x), top: dom(at.y) });
      // 정전에는 계기도 어둠 속에 있다.
      const size = small ? MINI : GAUGE;
      f.root.style.opacity = String(this.lightAt(at.x + size.w / 2, at.y + size.h / 2));
    });
  }

  private miniFace(m: NamedMeter) {
    const value = el('span', { class: 'mini-value' });
    const root = el(
      'div',
      { class: 'mini', style: { width: dom(MINI.w), height: dom(MINI.h) } },
      el('span', { class: 'mini-name', text: m.name }),
      value,
    );
    return { root, value };
  }

  /** 판 위에서 떠올라 사라지는 글자. x, y는 도트 */
  float(x: number, y: number, main: string, extra: string[] = [], look = ''): void {
    const box = el(
      'div',
      { class: `arc-float ${look}`, style: { left: dom(x), top: dom(y) } },
      metal('arc-sum', main, 'charged'),
      ...extra.map((text) => el('p', { text })),
    );
    this.root.append(box);
    box
      .animate(
        [
          { opacity: 0, transform: 'translate(-50%, -30%) scale(.7)' },
          { opacity: 1, transform: 'translate(-50%, -50%) scale(1.08)', offset: 0.12 },
          { opacity: 1, transform: 'translate(-50%, -55%) scale(1)', offset: 0.7 },
          { opacity: 0, transform: 'translate(-50%, -110%) scale(1)' },
        ],
        { duration: look === 'small' ? 800 : 1500, easing: 'ease-out' },
      )
      .finished.then(() => box.remove())
      .catch(() => undefined);
  }

  /** 레벨이 오를 때 판 위쪽에 번쩍 */
  shout(text: string): void {
    this.flashText.set(text);
    this.blink(this.flash, 1500);
  }

  /** 새 규칙 안내. PC는 주문 칸 아래, 휴대폰은 오른쪽 콘솔 위 */
  say(text: string, ms = 5000): void {
    this.note.textContent = text;
    this.blink(this.note, ms);
  }

  private blink(e: HTMLElement, duration: number): void {
    for (const a of e.getAnimations()) a.cancel();
    e.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }],
      {
        duration,
        fill: 'both',
      },
    );
  }

  /** 레벨 글자의 자리(도트) */
  place(x: number, y: number): void {
    Object.assign(this.flash.style, { left: px(x * 1.5), top: px(y * 1.5) });
  }
}
