import type { GameSession, PartDef, StageDef } from '../game';
import { Container } from 'pixi.js';
import { phone } from '../app/device';
import { settings } from '../app/settings';
import { ko } from '../i18n/ko';
import { stageText } from '../i18n/stages';
import type { Atlas } from '../render/atlas';
import { BoardView } from '../render/boardView';
import { DEBRIEF_CX } from '../render/layout';
import type { Pipeline } from '../render/pipeline';
import { Bulb, type PartSpec } from '../sim';
import { button, dom, el, playStrip, px, strip } from '../ui/dom';
import { ohms } from '../ui/format';
import { boardLabel, type LooseLabel } from '../ui/labels';
import { keyNav } from '../ui/nav';
import { pixelText } from '../ui/pixelText';
import { Printout } from '../ui/printout';
import { exampleBoard } from './examples';
import { Lab } from './lab';

type Kind = PartSpec['kind'];
/** I 전류, V 전압, P 밝기, R 저항(축전기는 전기용량), T 두 단자 사이 합성저항, N 다리 양 끝의 전위 */
type Show = 'I' | 'V' | 'P' | 'R' | 'T' | 'N';
interface Step {
  show: [Show, ...Kind[]][];
  /** 이 열들에 놓인 소자만 */
  cols?: [number, number];
  /**
   * 회로를 건드려 보이기: 도선 끊기, 스위치 열기, 스위치를 되풀이해 여닫기, 다리 빼기, 되풀이해 충전하기,
   * 저항 빼기, 두 저항 자리 바꾸기, 저항값을 차례로 바꾸기
   */
  act?: 'cut' | 'open' | 'blink' | 'unbridge' | 'charge' | 'bare' | 'swap' | 'vary';
}

const STEPS: Record<string, [Step, Step, Step]> = {
  '1-1': [
    { show: [['I', 'bulb']] },
    { show: [['I', 'bulb', 'battery']] },
    { show: [['I', 'bulb']], act: 'cut' },
  ],
  '1-2': [
    { show: [['I', 'bulb']] },
    { show: [['I', 'bulb']], act: 'open' },
    { show: [], act: 'blink' },
  ],
  '1-3': [{ show: [['I', 'bulb']] }, { show: [['V', 'bulb']] }, { show: [['P', 'bulb']] }],
  '1-4': [
    { show: [['V', 'bulb']] },
    { show: [['I', 'bulb', 'battery']] },
    { show: [['P', 'bulb']] },
  ],
  '1-5': [
    { show: [['R', 'resistor']] },
    { show: [['I', 'ammeter']] },
    { show: [['I', 'ammeter']], act: 'vary' },
  ],
  '1-6': [
    { show: [['V', 'battery']], act: 'bare' },
    { show: [['R', 'resistor']] },
    { show: [['V', 'resistor', 'bulb']] },
  ],
  '1-7': [{ show: [['R', 'resistor']] }, { show: [['T']] }, { show: [['T']], act: 'swap' }],
  '1-8': [{ show: [['R', 'resistor']] }, { show: [['T']] }, { show: [['T']] }],
  '1-9': [{ show: [['R', 'resistor']] }, { show: [['T']] }, { show: [['T']] }],
  '1-10': [
    { show: [['R', 'bulb']] },
    { show: [['P', 'bulb']] },
    { show: [['I', 'bulb', 'battery']] },
  ],
  '2-1': [
    { show: [['I', 'battery', 'ammeter']] },
    { show: [['I', 'resistor']] },
    { show: [['I', 'battery', 'ammeter']] },
  ],
  '2-2': [
    { show: [['I', 'resistor']] },
    { show: [['V', 'resistor']] },
    { show: [['V', 'resistor', 'battery']] },
  ],
  '2-3': [
    { show: [['N']], act: 'unbridge' },
    { show: [['R', 'resistor']] },
    { show: [['I', 'galvanometer']] },
  ],
  '2-4': [
    { show: [['R', 'resistor', 'rheostat']] },
    { show: [['N']] },
    { show: [['I', 'galvanometer']] },
  ],
  '2-5': [
    {
      show: [
        ['R', 'rheostat'],
        ['I', 'galvanometer'],
      ],
    },
    { show: [['R', 'resistor', 'rheostat']] },
    { show: [['I', 'galvanometer']] },
  ],
  '2-6': [
    { show: [['V', 'capacitor']], act: 'charge' },
    { show: [['R', 'resistor', 'capacitor']], act: 'charge' },
    { show: [['V', 'capacitor']], act: 'charge' },
  ],
  '2-7': [
    {
      show: [
        ['R', 'resistor'],
        ['I', 'galvanometer'],
      ],
      cols: [2, 4],
    },
    {
      show: [
        ['R', 'resistor'],
        ['I', 'galvanometer'],
      ],
      cols: [5, 7],
    },
    { show: [['I', 'galvanometer']] },
  ],
};

/** 스위치를 되풀이해 여닫는 간격 s */
const BLINK = 1.3;
/** 충전을 처음부터 다시 보이는 간격 s */
const RECHARGE = 6;
/** 저항 자리를 맞바꾸거나 값을 바꾸는 간격 s */
const CHANGE = 1.4;
const VARY = [5, 20, 12];
/** 계기 바늘의 눈금 끝 */
const RANGE: Partial<Record<Kind, number>> = { ammeter: 1, voltmeter: 10, galvanometer: 0.1 };
const NOTE = { w: 72, h: 68, scale: 1.5 };

/** **굵은 값**을 노란 숫자로 */
function rich(text: string): Node[] {
  return text
    .split('**')
    .map((t, i) => (i % 2 ? el('b', { text: t }) : document.createTextNode(t)));
}

/** 클리어 뒤 해설(spec 3.7). 플레이어의 회로에 계산값을 단계별로 겹친다. */
export class DebriefScreen {
  private readonly lab: Lab;
  private readonly world = new Container();
  private readonly glow = new Container();
  private readonly board: BoardView;
  private readonly defs = new Map<string, PartDef>();
  private readonly root: HTMLElement;
  private readonly stepNo = el('p', { class: 'step-no' });
  private readonly text = el('p', { class: 'step-text' });
  private readonly lamps: HTMLElement[];
  private readonly eqs: HTMLElement[];
  private readonly notes = el('div');
  private readonly plates = el('div');
  /** 다리를 뺄 때 함께 숨기는 이름표 */
  private readonly bridgePlates: HTMLElement[] = [];
  private readonly printout: Printout | null;
  private step = 0;
  private t = 0;
  /** 값을 몇 번 바꿨는가 */
  private turn = 0;
  private liveNotes: { box: HTMLElement; value: () => string }[] = [];

  constructor(
    private readonly stage: StageDef,
    played: GameSession | null,
    pipeline: Pipeline,
    atlas: Atlas,
    ui: HTMLElement,
    on: { next: (() => void) | null; stages: () => void },
  ) {
    const t = ko.debrief;
    const copy = stageText[stage.id]!;
    // 문구는 예시 회로의 값으로 쓰여 있다. 플레이어가 다르게 풀었으면 예시 회로로 설명한다.
    const example = new Lab(exampleBoard(stage));
    const mine = played ? new Lab(played.board) : null;
    const same = !!mine && mine.signature() === example.signature();
    this.lab = same ? mine : example;
    stage.fixed.forEach((f, i) => this.defs.set(f.id ?? `F${i}`, f));

    const wave = stage.objectives.find((o) => o.kind === 'waveform');
    this.board = new BoardView(
      atlas,
      this.lab,
      (id) => RANGE[this.lab.board.part(id)!.spec.kind] ?? 1,
      { centerX: DEBRIEF_CX, charge: true, ...(wave ? { gain: 1000 } : {}) },
    );
    this.printout = null;
    if (wave) {
      const curve = this.lab.chargeCurve(wave.target, 5);
      const emf = Math.max(...stage.fixed.map((f) => f.V ?? 0));
      const at = (t: number) => curve[Math.min(curve.length - 1, Math.round(t * 100))]!;
      this.printout = new Printout(at, wave, emf, phone ? 1.35 : 1.5);
    }
    this.world.addChild(this.board.root);
    this.glow.addChild(this.board.glow);
    pipeline.world.addChild(this.world);
    pipeline.glow.addChild(this.glow);
    pipeline.setAnchor(true);
    pipeline.setBoard(this.board.rect, 20);
    pipeline.setLamp(1);
    pipeline.setDark(0);

    this.lamps = copy.steps.map((s, i) => {
      const b = el(
        'button',
        { class: 'step-lamp' },
        el('i', { text: String(i + 1) }),
        el('span', { text: s.lamp }),
      );
      b.type = 'button';
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.go(i);
      });
      return b;
    });
    this.eqs = copy.steps.map((s) => el('p', { class: 'eq', text: s.eq }));
    const next = button(on.next ? t.next : ko.pause.stages, on.next ?? on.stages, true);
    const again = button(t.restart, () => this.go(0));
    const { rect } = this.board;
    const buttons = el('div', { class: 'debrief-buttons' }, again, next);
    buttons.addEventListener('click', (e) => e.stopPropagation());
    this.root = el(
      'div',
      { class: 'page debrief' },
      this.plates,
      this.notes,
      el(
        'header',
        { class: 'debrief-head' },
        pixelText('debrief-title', t.title, { size: 56, dot: 2 }),
        el('span', { text: ko.result.stage(stage.id) }),
      ),
      pixelText('debrief-formula', copy.formula, { size: 44, dot: 1, tone: 'charged' }),
      same
        ? null
        : el('p', {
            class: 'debrief-example',
            text: t.example,
            style: { left: dom(rect.x + rect.w), top: dom(rect.y - 42) },
          }),
      el(
        'section',
        { class: 'panel debrief-note' },
        this.stepNo,
        this.text,
        el('p', { class: 'debrief-tap next', text: t.tap }),
      ),
      el(
        'section',
        { class: 'panel debrief-work' },
        el('p', { class: 'debrief-tap', text: this.printout ? t.wave : t.work }),
        ...(this.printout ? [this.printout.root] : this.eqs),
      ),
      el('div', { class: 'step-lamps' }, ...this.lamps),
      buttons,
    );
    this.root.addEventListener('click', () => this.go(Math.min(2, this.step + 1)));
    ui.append(this.root);
    keyNav(this.root, on.stages);
    queueMicrotask(() => next.focus());
    this.go(0);
  }

  destroy(): void {
    this.root.remove();
    this.world.destroy({ children: true });
    this.glow.destroy({ children: true });
  }

  frame(ms: number): void {
    const dt = Math.min(0.1, ms / 1000);
    this.t += dt;
    if (STEPS[this.stage.id]![this.step]!.act === 'blink' && this.t > BLINK) {
      this.t -= BLINK;
      this.lab.toggleSwitches();
    }
    if (STEPS[this.stage.id]![this.step]!.act === 'charge' && this.t > RECHARGE) {
      this.t = 0;
      this.lab.discharge();
    }
    const { act } = STEPS[this.stage.id]![this.step]!;
    // 자리는 한 번만 바꾸고 그대로 둔다. 값은 차례로 되풀이해 바꾼다.
    if (((act === 'swap' && !this.turn) || act === 'vary') && this.t > CHANGE) {
      this.t = 0;
      if (act === 'swap') this.lab.swap();
      else this.lab.setOhms(VARY[this.turn % VARY.length]!);
      this.turn++;
      this.labels();
    }
    this.lab.advance(dt);
    this.board.arrows = settings.arrows;
    this.board.update(dt);
    for (const n of this.liveNotes) {
      const v = n.value();
      if (n.box.textContent !== v) n.box.textContent = v;
    }
  }

  get bulbs() {
    return this.board.bulbs;
  }

  private go(i: number): void {
    this.step = i;
    this.t = 0;
    this.turn = 0;
    const copy = stageText[this.stage.id]!.steps[i]!;
    const step = STEPS[this.stage.id]![i]!;
    this.lab.reset();
    this.lab.discharge();
    this.lab.advance(0.01);
    if (step.act === 'cut') this.lab.cut();
    else if (step.act === 'open') this.lab.toggleSwitches();
    else if (step.act === 'unbridge') this.lab.unbridge();
    else if (step.act === 'bare') this.lab.bare();
    this.labels();
    this.lab.advance(0.01);
    this.printout?.show(i === 2);
    for (const p of this.bridgePlates) p.style.opacity = step.act === 'unbridge' ? '0' : '';
    this.stepNo.textContent = `${i + 1} / 3`;
    this.text.replaceChildren(...rich(copy.text));
    this.lamps.forEach((l, k) => l.classList.toggle('on', k === i));
    this.eqs.forEach((e, k) => {
      e.classList.toggle('on', k === i);
      e.classList.toggle('past', k < i);
    });
    this.root.classList.toggle('last', i === 2);
    this.tag(step);
  }

  /** 소자 위에 값 이름표를 차례로 꽂는다 */
  private tag(step: Step): void {
    this.liveNotes = [];
    this.notes.replaceChildren();
    let n = 0;
    const pin = (x: number, y: number, value: () => string) => {
      const o = { ...NOTE, n: 8, fps: 12, delay: 200 + n * 220 };
      const art = strip('note_pop', o);
      const box = el('span', { class: 'note-value', text: value() });
      box.style.animationDelay = `${o.delay + 300}ms`;
      const note = el(
        'div',
        { class: 'note', style: { left: px(x * 1.5 - 54), top: px(y * 1.5 - 99) } },
        art,
        box,
      );
      void playStrip(art, 'note_pop', o)
        .finished.then(() => playStrip(art, 'note_idle', { ...NOTE, n: 12, fps: 10, loop: true }))
        .catch(() => undefined);
      this.notes.append(note);
      this.liveNotes.push({ box, value });
      n++;
    };
    for (const [show, ...kinds] of step.show) {
      if (show === 'T') {
        const [, b] = [...this.lab.board.terminals.values()];
        const c = this.board.center(b![0], b![1]);
        const total = this.lab.total;
        pin(c.x, c.y - 14, () => ohmText(total));
        continue;
      }
      if (show === 'N') {
        const g = this.stage.fixed.find((f) => f.type === 'galvanometer')!;
        for (const [dx, side] of [
          [-1, 'L'],
          [1, 'R'],
        ] as const) {
          const c = this.board.center(g.x + dx, g.y);
          pin(c.x, c.y - 4, () => `${this.lab.potential(g.x, g.y, side).toFixed(1)} V`);
        }
        continue;
      }
      const cols = step.cols ?? [0, Infinity];
      const parts = this.lab.board.partList
        .map((p) => p.spec)
        .filter((s) => kinds.includes(s.kind))
        .filter((s) => s.x >= cols[0] && s.x <= cols[1])
        .filter(
          (s) =>
            s.kind === 'galvanometer' ||
            !!this.printout ||
            Math.abs(this.lab.circuit.get(s.id)?.current ?? 0) > 1e-3,
        )
        .sort((p, q) => p.x - q.x || p.y - q.y);
      for (const spec of parts) {
        const c = this.board.center(spec.x, spec.y);
        pin(c.x, c.y - (spec.orient === 'v' ? 26 : 10), () => this.read(spec, show));
      }
    }
  }

  private read(spec: PartSpec, show: Show): string {
    const e = this.lab.circuit.get(spec.id);
    switch (show) {
      case 'I':
        if (spec.kind === 'galvanometer') {
          return `${Math.abs(Math.round((e?.current ?? 0) * 1000))} mA`;
        }
        return `${Math.abs(e?.current ?? 0).toFixed(2)} A`;
      case 'V':
        return spec.kind === 'battery'
          ? `${spec.emf.toFixed(1)} V`
          : `${Math.abs(e?.voltage ?? 0).toFixed(1)} V`;
      case 'P':
        return e instanceof Bulb ? `${Math.round(e.brightness * 100)}%` : '';
      default:
        if (spec.kind === 'capacitor') return `${Math.round(spec.farads * 1e6)} μF`;
        return 'ohms' in spec ? ohmText(spec.ohms) : '';
    }
  }

  private labels(): void {
    this.plates.replaceChildren();
    this.bridgePlates.length = 0;
    for (const { spec } of this.lab.board.partList) {
      const def = this.defs.get(spec.id) ?? defOf(spec);
      if (!def) continue;
      const l = boardLabel(spec, def, this.board.center(spec.x, spec.y));
      if (spec.kind in RANGE) l.text = spec.id;
      if (spec.kind === 'rheostat') l.text = ohms(spec.ohms);
      if (def.type === 'unknown') {
        const c = this.board.center(spec.x, spec.y);
        this.plates.append(plate(l, c.x, c.y, 'bare'));
      } else if (l.text) {
        const p = plate(l, l.x, l.y);
        if (spec.kind === 'galvanometer') this.bridgePlates.push(p);
        this.plates.append(p);
      }
    }
    for (const [id, [cx, cy]] of this.lab.board.terminals) {
      const c = this.board.center(cx, cy);
      this.plates.append(plate({ text: id, sub: '' }, c.x, c.y, 'bare'));
    }
  }
}

const ohmText = (r: number) => ohms(r).replace(/k?Ω/, ' $&');

const plate = ({ text, sub }: LooseLabel, x: number, y: number, look = '') =>
  el(
    'span',
    { class: `tag-plate still ${look}`, text, style: { left: dom(x), top: dom(y) } },
    sub ? el('small', { text: sub }) : null,
  );

/** 놓은 소자의 값 표시표에 필요한 만큼만 되돌린다 */
function defOf(spec: PartSpec): PartDef | null {
  if (spec.kind === 'resistor') return { type: 'resistor', R: spec.ohms };
  if (spec.kind === 'bulb') return { type: 'bulb', R: spec.ohms, P: spec.ratedPower };
  return null;
}
