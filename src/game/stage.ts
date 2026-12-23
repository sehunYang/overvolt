import type { PartSpec } from '../sim';
import { BoardState } from './board';

/**
 * 스테이지 JSON 형식(spec 3.8)과 검증. 스테이지를 추가할 때 코드를 건드리지 않는다.
 *
 * 소자 방향 rot: 0 = 가로(+/기준 단자가 왼쪽), 90 = 세로(위), 180 = 가로(오른쪽), 270 = 세로(아래).
 */
export type PartType =
  | 'battery'
  | 'resistor'
  | 'unknown'
  | 'bulb'
  | 'switch'
  | 'rheostat'
  | 'ammeter'
  | 'galvanometer'
  | 'voltmeter'
  | 'capacitor'
  /** 측정 단자(고정 전용): 네 변이 이어진 접점. resistance 목표의 a, b */
  | 'terminal';

export interface PartDef {
  type: PartType;
  id?: string;
  /** battery: 기전력 V, 내부저항 r Ω, 용량 capacity A·s, 정격 전류 Imax A */
  V?: number;
  r?: number;
  capacity?: number;
  Imax?: number;
  /** resistor·unknown·bulb·rheostat: 저항 R Ω, 정격 전력 P W, rheostat 최대 Rmax Ω */
  R?: number;
  P?: number;
  Rmax?: number;
  /** switch */
  closed?: boolean;
  /** capacitor: 전기용량 C F, 정격전압 Vmax V */
  C?: number;
  Vmax?: number;
}

export interface FixedPartDef extends PartDef {
  x: number;
  y: number;
  rot?: 0 | 90 | 180 | 270;
}

export type ObjectiveDef =
  /** 정한 전구(target) 하나, 또는 판 위 아무 전구나 count개 이상 */
  | { kind: 'lit'; target: string; min: number; max: number }
  | { kind: 'lit'; count: number; min: number; max: number }
  /** 스위치로 전구를 껐다가 다시 켜기. min = 켜진 것으로 보는 밝기 */
  | { kind: 'switch'; target: string; min: number }
  | { kind: 'current'; target: string; min: number; max: number }
  | { kind: 'voltage'; target: string; min: number; max: number }
  | { kind: 'resistance'; a: string; b: string; min: number; max: number }
  /** 검류계(target)를 가운데에 둔 휘트스톤 다리에 전류가 흐르기. 평형이 아니어도 된다 */
  | { kind: 'bridge'; target: string }
  | { kind: 'galvanometer_zero'; target: string; threshold?: number }
  | { kind: 'answer'; target: string; choices: number[]; correct: number }
  /** 충전을 시작하고 t초 뒤 축전기(target) 전압이 min~max V */
  | { kind: 'waveform'; target: string; t: number; min: number; max: number };

export interface StageDef {
  id: string;
  chapter: number;
  title: string;
  board: { w: number; h: number; blocked: [number, number][] };
  /** 정전 스테이지(spec 2.3b): 천장 조명이 꺼진 채 진행한다. 규칙에는 영향이 없다. */
  blackout?: boolean;
  fixed: FixedPartDef[];
  conveyor: { items: PartDef[]; interval: number; fuse: number; loop: boolean };
  objectives: ObjectiveDef[];
  /** 모든 목표를 동시에 유지해야 하는 시간 s (기본 1.5) */
  hold: number;
  ink: { max: number; regen: number };
  par: { time: number; parts: number; wires: number };
  concept?: string;
  debrief?: string;
}

export class StageError extends Error {
  override name = 'StageError';
  constructor(readonly problems: string[]) {
    super(`스테이지 형식 오류 ${problems.length}개:\n- ${problems.join('\n- ')}`);
  }
}

const PART_TYPES: readonly PartType[] = [
  'battery',
  'resistor',
  'unknown',
  'bulb',
  'switch',
  'rheostat',
  'ammeter',
  'galvanometer',
  'voltmeter',
  'capacitor',
  'terminal',
];

/** 소자 종류별 필수 수치 */
const REQUIRED: Record<PartType, (keyof PartDef)[]> = {
  battery: ['V'],
  resistor: ['R'],
  unknown: ['R'],
  bulb: ['R', 'P'],
  switch: [],
  rheostat: ['R'],
  ammeter: [],
  galvanometer: [],
  voltmeter: [],
  capacitor: ['C', 'Vmax'],
  terminal: [],
};
const NUMERIC: (keyof PartDef)[] = ['V', 'r', 'capacity', 'Imax', 'R', 'P', 'Rmax', 'C', 'Vmax'];

type Json = unknown;
const isObj = (v: Json): v is Record<string, Json> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** 경로를 붙여 문제를 모으는 검사기 */
class Check {
  readonly problems: string[] = [];

  fail(path: string, msg: string): void {
    this.problems.push(`${path}: ${msg}`);
  }

  obj(v: Json, path: string): Record<string, Json> | null {
    if (isObj(v)) return v;
    this.fail(path, '객체여야 합니다');
    return null;
  }

  arr(v: Json, path: string): Json[] | null {
    if (Array.isArray(v)) return v;
    this.fail(path, '배열이어야 합니다');
    return null;
  }

  str(o: Record<string, Json>, k: string, path: string, optional = false): string | undefined {
    const v = o[k];
    if (v === undefined && optional) return undefined;
    if (typeof v === 'string' && v.length > 0) return v;
    this.fail(`${path}.${k}`, '글자여야 합니다');
    return undefined;
  }

  num(
    o: Record<string, Json>,
    k: string,
    path: string,
    { optional = false, min = -Infinity, int = false, positive = false } = {},
  ): number | undefined {
    const v = o[k];
    if (v === undefined && optional) return undefined;
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      this.fail(`${path}.${k}`, '숫자여야 합니다');
      return undefined;
    }
    if (int && !Number.isInteger(v)) this.fail(`${path}.${k}`, '정수여야 합니다');
    if (positive && v <= 0) this.fail(`${path}.${k}`, '0보다 커야 합니다');
    else if (v < min) this.fail(`${path}.${k}`, `${min} 이상이어야 합니다`);
    return v;
  }

  bool(o: Record<string, Json>, k: string, path: string, fallback: boolean): boolean {
    const v = o[k];
    if (v === undefined) return fallback;
    if (typeof v === 'boolean') return v;
    this.fail(`${path}.${k}`, 'true 또는 false여야 합니다');
    return fallback;
  }

  cell(v: Json, path: string, w: number, h: number): [number, number] | null {
    if (
      Array.isArray(v) &&
      v.length === 2 &&
      v.every((n) => Number.isInteger(n)) &&
      (v[0] as number) >= 0 &&
      (v[1] as number) >= 0 &&
      (v[0] as number) < w &&
      (v[1] as number) < h
    ) {
      return [v[0] as number, v[1] as number];
    }
    this.fail(path, `보드(${w}×${h}) 안의 [x, y]여야 합니다`);
    return null;
  }
}

function partDef(c: Check, v: Json, path: string): PartDef | null {
  const o = c.obj(v, path);
  if (!o) return null;
  const type = o.type;
  if (typeof type !== 'string' || !PART_TYPES.includes(type as PartType)) {
    c.fail(`${path}.type`, `다음 중 하나여야 합니다: ${PART_TYPES.join(', ')}`);
    return null;
  }
  const t = type as PartType;
  const def: PartDef = { type: t };
  const id = c.str(o, 'id', path, true);
  if (id !== undefined) def.id = id;
  for (const k of NUMERIC) {
    const required = REQUIRED[t].includes(k);
    if (o[k] === undefined && !required) continue;
    const n = c.num(o, k, path, { positive: k !== 'R' || t !== 'rheostat', min: 0 });
    if (n !== undefined) (def as unknown as Record<string, number>)[k] = n;
  }
  if (t === 'switch') def.closed = c.bool(o, 'closed', path, false);
  return def;
}

/** 원시 JSON을 검사해 StageDef로 만든다. 문제가 있으면 전부 모아 StageError를 던진다. */
export function parseStage(raw: Json): StageDef {
  const c = new Check();
  const root = c.obj(raw, 'stage');
  if (!root) throw new StageError(c.problems);

  const id = c.str(root, 'id', 'stage') ?? '';
  const chapter = c.num(root, 'chapter', 'stage', { int: true, min: 0 }) ?? 0;
  const title = c.str(root, 'title', 'stage') ?? '';

  let w = 1;
  let h = 1;
  const blocked: [number, number][] = [];
  const board = c.obj(root.board, 'stage.board');
  if (board) {
    w = c.num(board, 'w', 'stage.board', { int: true, positive: true }) ?? 1;
    h = c.num(board, 'h', 'stage.board', { int: true, positive: true }) ?? 1;
    if (board.blocked !== undefined) {
      (c.arr(board.blocked, 'stage.board.blocked') ?? []).forEach((v, i) => {
        const cell = c.cell(v, `stage.board.blocked[${i}]`, w, h);
        if (cell) blocked.push(cell);
      });
    }
  }

  const fixed: FixedPartDef[] = [];
  (c.arr(root.fixed ?? [], 'stage.fixed') ?? []).forEach((v, i) => {
    const path = `stage.fixed[${i}]`;
    const def = partDef(c, v, path);
    if (!def || !isObj(v)) return;
    const cell = c.cell([v.x, v.y], `${path}.(x, y)`, w, h);
    const rot = v.rot ?? 0;
    if (rot !== 0 && rot !== 90 && rot !== 180 && rot !== 270) {
      c.fail(`${path}.rot`, '0, 90, 180, 270 중 하나여야 합니다');
    }
    if (cell) fixed.push({ ...def, x: cell[0], y: cell[1], rot: rot as FixedPartDef['rot'] });
  });

  const items: PartDef[] = [];
  let interval = 4;
  let fuse = 10;
  let loop = true;
  const conv = c.obj(root.conveyor, 'stage.conveyor');
  if (conv) {
    (c.arr(conv.items, 'stage.conveyor.items') ?? []).forEach((v, i) => {
      const def = partDef(c, v, `stage.conveyor.items[${i}]`);
      if (def?.type === 'terminal')
        c.fail(`stage.conveyor.items[${i}].type`, '측정 단자는 고정 소자로만 둘 수 있습니다');
      else if (def) items.push(def);
    });
    interval = c.num(conv, 'interval', 'stage.conveyor', { positive: true }) ?? interval;
    fuse = c.num(conv, 'fuse', 'stage.conveyor', { positive: true }) ?? fuse;
    loop = c.bool(conv, 'loop', 'stage.conveyor', true);
  }

  const par = { time: 60, parts: 0, wires: 0 };
  const parObj = c.obj(root.par, 'stage.par');
  if (parObj) {
    par.time = c.num(parObj, 'time', 'stage.par', { positive: true }) ?? par.time;
    par.parts = c.num(parObj, 'parts', 'stage.par', { int: true, min: 0 }) ?? par.parts;
    par.wires = c.num(parObj, 'wires', 'stage.par', { int: true, min: 0 }) ?? par.wires;
  }

  // 잉크 기본값(spec 1.2): max = round(par.wires × 1.5), regen = 0.5칸/초
  const ink = { max: Math.round(par.wires * 1.5), regen: 0.5 };
  if (root.ink !== undefined) {
    const io = c.obj(root.ink, 'stage.ink');
    if (io) {
      ink.max = c.num(io, 'max', 'stage.ink', { optional: true, int: true, min: 0 }) ?? ink.max;
      ink.regen = c.num(io, 'regen', 'stage.ink', { optional: true, min: 0 }) ?? ink.regen;
    }
  }

  const hold = c.num(root, 'hold', 'stage', { optional: true, positive: true }) ?? 1.5;

  // 고정 소자 id(목표가 가리킬 수 있는 대상)
  const ids = new Map<string, PartType>();
  fixed.forEach((f, i) => {
    const fid = f.id ?? `F${i}`;
    if (ids.has(fid)) c.fail(`stage.fixed[${i}].id`, `"${fid}"가 중복됩니다`);
    ids.set(fid, f.type);
  });
  const occupied = new Set(blocked.map(([x, y]) => y * w + x));
  fixed.forEach((f, i) => {
    const k = f.y * w + f.x;
    if (occupied.has(k)) c.fail(`stage.fixed[${i}]`, `(${f.x}, ${f.y}) 칸이 겹칩니다`);
    occupied.add(k);
  });

  const objectives: ObjectiveDef[] = [];
  const objs = c.arr(root.objectives, 'stage.objectives') ?? [];
  if (objs.length < 1 || objs.length > 3) c.fail('stage.objectives', '목표는 1~3개여야 합니다');
  objs.forEach((v, i) => {
    const path = `stage.objectives[${i}]`;
    const o = c.obj(v, path);
    if (!o) return;
    const ref = (k: string, types: PartType[]): string => {
      const t = c.str(o, k, path) ?? '';
      if (t && !ids.has(t)) c.fail(`${path}.${k}`, `고정 소자 "${t}"가 없습니다`);
      else if (t && types.length && !types.includes(ids.get(t)!)) {
        c.fail(`${path}.${k}`, `"${t}"는 ${types.join('/')}여야 합니다`);
      }
      return t;
    };
    const range = () => {
      const min = c.num(o, 'min', path) ?? 0;
      const max = c.num(o, 'max', path) ?? 0;
      if (min > max) c.fail(path, 'min이 max보다 큽니다');
      return { min, max };
    };
    switch (o.kind) {
      case 'lit':
        if (o.count !== undefined) {
          if (o.target !== undefined) c.fail(path, 'target과 count는 함께 쓸 수 없습니다');
          const count = c.num(o, 'count', path, { int: true, positive: true }) ?? 1;
          objectives.push({ kind: 'lit', count, ...range() });
        } else objectives.push({ kind: 'lit', target: ref('target', ['bulb']), ...range() });
        break;
      case 'switch':
        objectives.push({
          kind: 'switch',
          target: ref('target', ['bulb']),
          min: c.num(o, 'min', path, { positive: true }) ?? 0,
        });
        break;
      case 'current':
        objectives.push({
          kind: 'current',
          target: ref('target', ['ammeter', 'galvanometer']),
          ...range(),
        });
        break;
      case 'voltage':
        objectives.push({ kind: 'voltage', target: ref('target', ['voltmeter']), ...range() });
        break;
      case 'resistance':
        objectives.push({
          kind: 'resistance',
          a: ref('a', ['terminal']),
          b: ref('b', ['terminal']),
          ...range(),
        });
        break;
      case 'bridge':
        objectives.push({ kind: 'bridge', target: ref('target', ['galvanometer']) });
        break;
      case 'galvanometer_zero': {
        const threshold = c.num(o, 'threshold', path, { optional: true, positive: true });
        objectives.push({
          kind: 'galvanometer_zero',
          target: ref('target', ['galvanometer']),
          ...(threshold !== undefined ? { threshold } : {}),
        });
        break;
      }
      case 'answer': {
        const choices = (c.arr(o.choices, `${path}.choices`) ?? []).filter(
          (x): x is number => typeof x === 'number',
        );
        if (choices.length !== 3) c.fail(`${path}.choices`, '숫자 3개여야 합니다');
        const correct = c.num(o, 'correct', path, { int: true, min: 0 }) ?? 0;
        if (correct >= choices.length) c.fail(`${path}.correct`, 'choices의 번호여야 합니다');
        objectives.push({ kind: 'answer', target: ref('target', ['unknown']), choices, correct });
        break;
      }
      case 'waveform':
        objectives.push({
          kind: 'waveform',
          target: ref('target', ['capacitor']),
          t: c.num(o, 't', path, { positive: true }) ?? 0,
          ...range(),
        });
        break;
      default:
        c.fail(
          `${path}.kind`,
          'lit, switch, current, voltage, resistance, bridge, galvanometer_zero, answer, waveform 중 하나여야 합니다',
        );
    }
  });

  const blackout = c.bool(root, 'blackout', 'stage', false);
  if (c.problems.length) throw new StageError(c.problems);
  const stage: StageDef = {
    id,
    chapter,
    title,
    board: { w, h, blocked },
    fixed,
    conveyor: { items, interval, fuse, loop },
    objectives,
    hold,
    ink,
    par,
  };
  const concept = c.str(root, 'concept', 'stage', true);
  const debrief = c.str(root, 'debrief', 'stage', true);
  if (blackout) stage.blackout = true;
  if (concept) stage.concept = concept;
  if (debrief) stage.debrief = debrief;
  return stage;
}

/**
 * 스테이지 전지의 내부저항 기본값 Ω (D27). 엔진 기본값 0.1 Ω보다 작게 두어 6 V·12 Ω이 0.50 A로 읽히게 한다.
 * 단락 전류는 여전히 정격을 크게 넘으므로 폭발 규칙은 그대로다. 스테이지 JSON의 `r`이 있으면 그 값을 쓴다.
 */
export const STAGE_BATTERY_R = 0.01;

/** PartDef + 위치·방향 → 회로 엔진 소자 */
export function toPartSpec(
  def: PartDef,
  id: string,
  x: number,
  y: number,
  rot: 0 | 90 | 180 | 270 = 0,
): PartSpec {
  const base = { id, x, y, orient: rot % 180 === 0 ? ('h' as const) : ('v' as const) };
  const pos = rot >= 180 ? { ...base, reversed: true } : base;
  const opt = <K extends string>(k: K, v: number | undefined) =>
    (v === undefined ? {} : { [k]: v }) as Partial<Record<K, number>>;
  switch (def.type) {
    case 'battery':
      return {
        ...pos,
        kind: 'battery',
        emf: def.V!,
        r: def.r ?? STAGE_BATTERY_R,
        ...opt('capacity', def.capacity),
        ...opt('ratedCurrent', def.Imax),
      };
    case 'resistor':
    case 'unknown':
      return {
        ...pos,
        kind: 'resistor',
        ohms: def.R!,
        ...opt('ratedPower', def.P),
        ...(def.type === 'unknown' ? { hidden: true } : {}),
      };
    case 'bulb':
      return { ...pos, kind: 'bulb', ohms: def.R!, ratedPower: def.P! };
    case 'switch':
      return { ...pos, kind: 'switch', closed: def.closed ?? false };
    case 'rheostat':
      return {
        ...pos,
        kind: 'rheostat',
        ohms: def.R!,
        ...opt('maxOhms', def.Rmax),
        ...opt('ratedPower', def.P),
      };
    case 'capacitor':
      return { ...pos, kind: 'capacitor', farads: def.C!, ratedVoltage: def.Vmax! };
    case 'ammeter':
    case 'galvanometer':
    case 'voltmeter':
      return { ...pos, kind: def.type };
    case 'terminal':
      throw new Error('측정 단자는 소자가 아닙니다(BoardState.addTerminal).');
  }
}

/** 스테이지 시작 보드: 막힌 칸과 고정 소자 */
export function stageBoard(stage: StageDef): BoardState {
  const b = new BoardState(stage.board.w, stage.board.h);
  for (const [x, y] of stage.board.blocked) b.block(x, y);
  stage.fixed.forEach((f, i) => {
    const id = f.id ?? `F${i}`;
    const r =
      f.type === 'terminal'
        ? b.addTerminal(id, f.x, f.y)
        : b.place(toPartSpec(f, id, f.x, f.y, f.rot ?? 0), true);
    if (!r.ok) throw new StageError([`stage.fixed[${i}]: 놓을 수 없습니다(${r.reason})`]);
  });
  return b;
}
