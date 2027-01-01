import type { GameSession } from '../game';
import { ko } from '../i18n/ko';
import { BELT_PART_Y, BOARD_CX, GAUGE, GAUGES, GOALS, PHONE } from '../render/layout';
import { Meter } from '../sim';
import { dom, el, playStrip, strip } from './dom';
import { PixelText } from './pixelText';
import { clock, objectiveIcon, ohmsNow, objectiveText, ohms } from './format';

export interface MeterInfo {
  id: string;
  kind: 'ammeter' | 'voltmeter' | 'galvanometer';
  range: number;
}

const UNIT = { ammeter: 'A', voltmeter: 'V', galvanometer: 'mA' } as const;

/** 계측기의 지금 값(A 또는 V) */
export function readMeter(s: GameSession, m: MeterInfo): number {
  if (m.kind === 'voltmeter') return s.circuit.voltmeter(m.id).volts;
  const e = s.circuit.get(m.id);
  return e instanceof Meter ? e.current : 0;
}

export function meterText(m: MeterInfo, v: number): string {
  if (m.kind === 'galvanometer') return `${(v * 1000).toFixed(1).replace('-0.0', '0.0')} mA`;
  const a = Math.abs(v);
  return m.kind === 'ammeter' ? `${a.toFixed(2)} A` : `${a.toFixed(1)} V`;
}

const scaleText = (v: number) => String(Number(v.toFixed(2))).replace(/^0\./, '.');

/** 큰 계기의 눈금 숫자, 단위, 값, 이름표 */
export function gaugeFace(m: MeterInfo, i: number, phone: boolean, name = m.id) {
  const g = GAUGES[i]!;
  const half = m.kind === 'galvanometer' ? 0 : m.range / 2;
  const k = m.kind === 'galvanometer' ? 1000 : 1;
  const low = m.kind === 'galvanometer' ? -m.range * k : 0;
  const value = el('span', { class: 'value' });
  const root = el(
    'div',
    {
      class: 'gauge',
      style: {
        left: phone ? `calc(${dom(PHONE.gaugeX)} - var(--side))` : dom(g.x),
        top: dom(phone ? PHONE.gaugeY[i]! : g.y),
        width: dom(GAUGE.w),
        height: dom(GAUGE.h),
      },
    },
    el('span', { class: 'lo', text: scaleText(low) }),
    el('span', { class: 'mid', text: scaleText(half) }),
    el('span', { class: 'hi', text: scaleText(m.range * k) }),
    el('span', { class: 'unit', text: UNIT[m.kind] }),
    value,
    el('span', { class: 'tag metal' }, el('span', { text: name })),
  );
  return { root, value };
}

/** 이름표의 글. sub는 아래에 작고 흐리게 적는다 */
type TagText = string | { text: string; sub?: string };

/** 판 위 글자 층: 이름표와 3·2·1. 스테이지와 아케이드가 함께 쓴다 */
export class TagLayer {
  readonly root = el('div', { class: 'hud' });
  /** 도트 좌표의 밝기 0..1. 정전에는 어두운 곳의 이름표를 흐린다 */
  lightAt: (x: number, y: number) => number = () => 1;
  private readonly tags = new Map<string, HTMLElement>();

  /** 판·벨트 위 이름표. 매 프레임 자리를 옮긴다. */
  tag(id: string, label: TagText, x: number, y: number, look = ''): void {
    const { text, sub = '' } = typeof label === 'string' ? { text: label } : label;
    if (!text) return;
    let t = this.tags.get(id);
    if (!t) {
      t = el('span', { class: 'tag-plate' });
      this.tags.set(id, t);
      this.root.append(t);
    }
    if (t.dataset.text !== `${text}|${sub}`) {
      t.dataset.text = `${text}|${sub}`;
      t.replaceChildren(text, ...(sub ? [el('small', { text: sub })] : []));
    }
    t.className = `tag-plate ${look}`;
    t.style.transform = `translate(${x * 1.5}px, ${y * 1.5}px) translate(-50%, -50%)`;
    t.style.opacity = String(this.lightAt(x, y));
    t.dataset.seen = '1';
  }

  rheostatTag(id: string, r: number, x: number, y: number): void {
    this.tag(id, ohms(r), x, y, 'hot');
  }

  /** 이번에 불리지 않은 이름표를 지운다 */
  protected sweepTags(): void {
    for (const [id, t] of this.tags) {
      if (t.dataset.seen) delete t.dataset.seen;
      else {
        t.remove();
        this.tags.delete(id);
      }
    }
  }

  /** 3·2·1. 끝나면 resolve */
  async countdown(): Promise<void> {
    const face = new PixelText('count', '3', { size: 240, dot: 6, tone: 'charged' });
    const n = face.root;
    this.root.append(n);
    for (const t of ['3', '2', '1']) {
      face.set(t);
      await n.animate(
        [
          { transform: 'scale(1.7)', opacity: 0 },
          { transform: 'scale(1)', opacity: 1, offset: 0.2 },
          { transform: 'scale(1)', opacity: 1, offset: 0.8 },
          { transform: 'scale(.9)', opacity: 0 },
        ],
        { duration: 650, easing: 'ease-out' },
      ).finished;
    }
    n.remove();
  }
}

/** 스테이지 플레이 화면의 글자 층 */
export class Hud extends TagLayer {
  private readonly time = el('span', { class: 'time' });
  private readonly gaugeValues: HTMLElement[] = [];
  private readonly goals: {
    box: HTMLElement;
    icon: HTMLElement;
    kind: string;
    met: boolean;
    now: HTMLElement | null;
    /** switch 목표의 순서 */
    steps: HTMLElement[];
  }[] = [];
  private readonly hold = el('i');
  /** 목표 칸. PC의 3지선다가 이 아래에 붙는다 */
  readonly goalList: HTMLElement;

  constructor(
    private readonly session: GameSession,
    private readonly meters: readonly MeterInfo[],
    phone = false,
  ) {
    super();
    const { stage } = session;
    this.root.append(
      el('div', { class: 'stage-no metal' }, el('span', { text: stage.id })),
      this.time,
    );
    // 계기가 없는 스테이지는 빈 왼쪽 콘솔에 조작 안내를 적는다.
    if (phone && meters.length === 0 && !stage.objectives.some((o) => o.kind === 'waveform')) {
      const lines = ko.howTouchDefault;
      this.root.append(
        el('ul', { class: 'touch-how' }, ...lines.map((text) => el('li', { text }))),
      );
    }
    meters.slice(0, GAUGES.length).forEach((m, i) => {
      const face = gaugeFace(m, i, phone);
      this.gaugeValues.push(face.value);
      this.root.append(face.root);
    });
    const list = (this.goalList = el('div', {
      class: 'goals',
      style: phone
        ? {}
        : { left: dom(GOALS.x + 32), top: dom(GOALS.y + 36), width: dom(GOALS.w - 56) },
    }));
    list.append(el('h2', { class: 'metal' }, el('span', { text: ko.goal.title })));
    for (const o of stage.objectives) {
      const kind = objectiveIcon(o);
      const icon = strip(`goal_idle_${kind}`, { w: 64, h: 64, n: 1, fps: 1, scale: 1.5 });
      // 합성저항은 잴 계측기가 판에 없으므로 목표 칸에서 지금 값을 보여 준다.
      const now = o.kind === 'resistance' ? el('span', { class: 'now' }) : null;
      // 스위치 목표는 눌러야 할 순서를 모두 적고 해낸 것을 켠다.
      const steps =
        o.kind === 'switch' ? ko.goal.switchSteps.map((text) => el('li', { text })) : [];
      const order = steps.length ? el('ol', { class: 'goal-steps' }, ...steps) : null;
      const many = stage.objectives.filter((p) => p.kind === o.kind).length > 1;
      const text = el('span', { text: objectiveText(o, many) });
      const box = phone
        ? el('div', { class: 'goal' }, icon, el('div', {}, text, now, order))
        : el('div', { class: 'goal' }, icon, text, now, order);
      this.goals.push({ box, icon, kind, met: false, now, steps });
      list.append(box);
    }
    list.append(el('div', { class: 'hold' }, this.hold));
    this.root.append(list);
    // 빈 벨트가 고장처럼 보이지 않게, 소자가 오지 않는 스테이지는 벨트 위에 할 일을 적는다.
    if (stage.conveyor.items.length === 0) {
      this.root.append(
        el('p', {
          class: 'belt-note',
          text: ko.play.wiresOnly,
          style: { left: dom(phone ? PHONE.boardX : BOARD_CX), top: dom(BELT_PART_Y) },
        }),
      );
    }
  }

  update(): void {
    const { rules, stage, tick } = this.session;
    if (rules) {
      const left = stage.par.time - tick / 60;
      this.time.textContent = clock(left);
      this.time.classList.toggle('late', left <= 0);
      rules.objectives.forEach((o, i) => {
        const g = this.goals[i]!;
        if (g.now) {
          const text = ohmsNow(o.value);
          if (g.now.textContent !== text) g.now.textContent = text;
        }
        g.steps.forEach((s, k) => {
          s.classList.toggle('done', k < (o.value ?? 0));
          s.classList.toggle('next', k === (o.value ?? 0));
        });
        if (g.met === o.met) return;
        g.met = o.met;
        g.box.classList.toggle('met', o.met);
        playStrip(g.icon, `goal_${o.met ? 'hold' : 'idle'}_${g.kind}`, {
          w: 64,
          h: 64,
          n: o.met ? 8 : 1,
          fps: 10,
          scale: 1.5,
          loop: o.met,
        });
      });
      this.hold.style.width = `${Math.min(1, rules.holdTicks / rules.holdTarget) * 100}%`;
    }
    this.meters.slice(0, this.gaugeValues.length).forEach((m, i) => {
      const text = meterText(m, readMeter(this.session, m));
      const v = this.gaugeValues[i]!;
      if (v.textContent !== text) v.textContent = text;
    });
    this.sweepTags();
  }
}
