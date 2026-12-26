import type { BoardSpec, PartSpec, Side } from '../sim';

export type Cell = readonly [number, number];
export type Orient = PartSpec['orient'];

export interface PlacedPart {
  spec: PartSpec;
  /** 스테이지가 미리 놓은 고정 소자(옮기기·회수 불가) */
  fixed: boolean;
}

/** 보드 조작이 거절된 이유. 화면은 이것으로 "치직" 소리·흔들림을 고른다. */
export type Rejection =
  | 'out_of_board'
  | 'blocked'
  | 'occupied'
  | 'not_adjacent'
  | 'no_ink'
  | 'fixed'
  | 'not_found'
  | 'wrong_kind'
  /** 이 모드에서는 할 수 없는 조작(예: 스테이지에서 컨베이어 없이 소자 놓기) */
  | 'not_allowed'
  /** 이미 소자를 들고 있음 */
  | 'hand_full'
  /** 들고 있는 소자가 없음 */
  | 'empty_hand'
  /** 휘트스톤 평형을 맞추기 전에는 답할 수 없음 */
  | 'not_balanced'
  /** 버리기·회전·옮기기 용량을 다 씀(아케이드, D35) */
  | 'no_slots'
  /** 벨트가 가득 차서 더 받을 수 없음 */
  | 'belt_full'
  /** 스테이지가 끝남 */
  | 'not_playing';

export type BoardResult<T = void> = { ok: true; value: T } | { ok: false; reason: Rejection };

const ok = <T>(value: T): BoardResult<T> => ({ ok: true, value });
const no = (reason: Rejection): BoardResult<never> => ({ ok: false, reason });

const OPPOSITE: Record<Side, Side> = { L: 'R', R: 'L', T: 'B', B: 'T' };

/**
 * 게임 보드 상태(spec 1.1~1.3). 회로 엔진에는 toSpec()으로 넘긴다.
 * 바뀔 때마다 version이 올라간다. 세션은 version이 바뀐 틱에만 넷리스트를 다시 만든다.
 */
export class BoardState {
  readonly blocked = new Set<number>();
  private readonly wires = new Map<number, Set<Side>>();
  private readonly parts = new Map<string, PlacedPart>();
  private readonly partAt = new Map<number, string>();
  /** 스테이지가 놓은 도선 칸(측정 단자 등). 지울 수 없다. */
  private readonly fixedWires = new Set<number>();
  /** 측정 단자 id → 칸 (spec 3.2 resistance 목표) */
  readonly terminals = new Map<string, Cell>();
  version = 0;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {}

  /** 같은 판을 하나 더. 해설에서 플레이어의 회로를 건드려 보일 때 쓴다. */
  clone(): BoardState {
    const b = new BoardState(this.width, this.height);
    for (const k of this.blocked) b.blocked.add(k);
    for (const [k, s] of this.wires) b.wires.set(k, new Set(s));
    for (const [id, p] of this.parts) b.parts.set(id, { spec: { ...p.spec }, fixed: p.fixed });
    for (const [k, id] of this.partAt) b.partAt.set(k, id);
    for (const k of this.fixedWires) b.fixedWires.add(k);
    for (const [id, c] of this.terminals) b.terminals.set(id, c);
    return b;
  }

  key(x: number, y: number): number {
    return y * this.width + x;
  }

  inBoard(x: number, y: number): boolean {
    return (
      Number.isInteger(x) &&
      Number.isInteger(y) &&
      x >= 0 &&
      y >= 0 &&
      x < this.width &&
      y < this.height
    );
  }

  partAtCell(x: number, y: number): PlacedPart | undefined {
    const id = this.partAt.get(this.key(x, y));
    return id === undefined ? undefined : this.parts.get(id);
  }

  wireSides(x: number, y: number): ReadonlySet<Side> | undefined {
    return this.wires.get(this.key(x, y));
  }

  part(id: string): PlacedPart | undefined {
    return this.parts.get(id);
  }

  get partList(): PlacedPart[] {
    return [...this.parts.values()];
  }

  /** 도선 칸 수(효율 보너스 par.wires 비교용) */
  get wireCellCount(): number {
    return this.wires.size;
  }

  block(x: number, y: number): void {
    this.blocked.add(this.key(x, y));
    this.version++;
  }

  unblock(x: number, y: number): void {
    if (this.blocked.delete(this.key(x, y))) this.version++;
  }

  /** 아무것도 없는 칸인가 */
  isEmpty(x: number, y: number): boolean {
    const k = this.key(x, y);
    return !this.usable(x, y) && !this.partAt.has(k) && !this.wires.has(k);
  }

  /** 측정 단자: 네 변이 모두 이어진 고정 도선 칸 */
  addTerminal(id: string, x: number, y: number): BoardResult {
    const bad = this.usable(x, y);
    if (bad) return no(bad);
    const k = this.key(x, y);
    if (this.partAt.has(k) || this.wires.has(k) || this.terminals.has(id)) return no('occupied');
    this.wires.set(k, new Set<Side>(['L', 'R', 'T', 'B']));
    this.fixedWires.add(k);
    this.terminals.set(id, [x, y]);
    this.version++;
    return ok(undefined);
  }

  removeTerminal(id: string): void {
    const cell = this.terminals.get(id);
    if (!cell) return;
    this.terminals.delete(id);
    this.fixedWires.delete(this.key(...cell));
    this.eraseCell(...cell);
  }

  /** 칸에 무엇이든 놓을 수 있는가(보드 안, 막힌 칸 아님) */
  private usable(x: number, y: number): Rejection | null {
    if (!this.inBoard(x, y)) return 'out_of_board';
    if (this.blocked.has(this.key(x, y))) return 'blocked';
    return null;
  }

  /**
   * 이웃한 두 칸 사이 도선 한 구간. 드래그하는 동안 칸을 넘을 때마다 부른다.
   * 도선 칸 쪽에만 변을 더한다(소자 칸은 단자 변이 그 자리를 맡는다).
   * 반환값: 도선이 새로 지나가게 된 칸 수 = 쓴 잉크.
   */
  drawSegment(from: Cell, to: Cell, ink: number): BoardResult<number> {
    const [x0, y0] = from;
    const [x1, y1] = to;
    const bad = this.usable(x0, y0) ?? this.usable(x1, y1);
    if (bad) return no(bad);
    const dx = x1 - x0;
    const dy = y1 - y0;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return no('not_adjacent');
    const side: Side = dx === 1 ? 'R' : dx === -1 ? 'L' : dy === 1 ? 'B' : 'T';
    const ends: [number, number, Side][] = [
      [x0, y0, side],
      [x1, y1, OPPOSITE[side]],
    ];
    // 잉크: 아직 도선이 없던 도선 칸 하나당 1
    let cost = 0;
    for (const [x, y] of ends) {
      if (!this.partAt.has(this.key(x, y)) && !this.wires.has(this.key(x, y))) cost++;
    }
    if (cost > ink) return no('no_ink');
    let changed = false;
    for (const [x, y, s] of ends) {
      const k = this.key(x, y);
      if (this.partAt.has(k)) continue;
      let set = this.wires.get(k);
      if (!set) this.wires.set(k, (set = new Set()));
      if (!set.has(s)) {
        set.add(s);
        changed = true;
      }
    }
    if (changed) this.version++;
    return ok(cost);
  }

  /** 이웃한 두 칸 사이의 도선 한 구간만 지운다. 반환값: 도선이 없어진 칸 수 */
  eraseSegment(from: Cell, to: Cell): BoardResult<number> {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    if (Math.abs(dx) + Math.abs(dy) !== 1) return no('not_adjacent');
    const side: Side = dx === 1 ? 'R' : dx === -1 ? 'L' : dy === 1 ? 'B' : 'T';
    let gone = 0;
    for (const [[x, y], s] of [
      [from, side],
      [to, OPPOSITE[side]],
    ] as const) {
      const k = this.key(x, y);
      const set = this.wires.get(k);
      if (!set || this.fixedWires.has(k) || !set.delete(s)) continue;
      this.version++;
      if (set.size > 0) continue;
      this.wires.delete(k);
      gone++;
    }
    return ok(gone);
  }

  /** 칸의 도선을 모두 지운다. 이웃 칸에서 이 칸으로 오던 변도 지운다. 반환값: 지운 도선 칸 수. */
  eraseCell(x: number, y: number): BoardResult<number> {
    if (!this.inBoard(x, y)) return no('out_of_board');
    const k = this.key(x, y);
    if (this.fixedWires.has(k)) return no('fixed');
    const sides = this.wires.get(k);
    if (!sides) return ok(0);
    this.wires.delete(k);
    let erased = 1;
    for (const s of sides) {
      const [nx, ny] =
        s === 'L' ? [x - 1, y] : s === 'R' ? [x + 1, y] : s === 'T' ? [x, y - 1] : [x, y + 1];
      if (!this.inBoard(nx, ny)) continue;
      const nk = this.key(nx, ny);
      const ns = this.wires.get(nk);
      if (!ns || this.fixedWires.has(nk)) continue;
      ns.delete(OPPOSITE[s]);
      if (ns.size === 0) {
        this.wires.delete(nk);
        erased++;
      }
    }
    this.version++;
    return ok(erased);
  }

  place(spec: PartSpec, fixed = false): BoardResult {
    const bad = this.usable(spec.x, spec.y);
    if (bad) return no(bad);
    const k = this.key(spec.x, spec.y);
    if (this.partAt.has(k) || this.wires.has(k)) return no('occupied');
    if (this.parts.has(spec.id)) return no('occupied');
    this.parts.set(spec.id, { spec: { ...spec }, fixed });
    this.partAt.set(k, spec.id);
    this.version++;
    return ok(undefined);
  }

  /** 배치한 소자 회수(→ 버리기, spec 1.3). 고정 소자는 안 된다. */
  remove(id: string): BoardResult<PartSpec> {
    return this.parts.get(id)?.fixed ? no('fixed') : this.detach(id);
  }

  /** 규칙이 소자를 치운다. 고정 소자도 된다(아케이드의 단자) */
  detach(id: string): BoardResult<PartSpec> {
    const p = this.parts.get(id);
    if (!p) return no('not_found');
    this.parts.delete(id);
    this.partAt.delete(this.key(p.spec.x, p.spec.y));
    this.version++;
    return ok(p.spec);
  }

  /** 배치한 소자를 빈 칸으로 옮기거나 제자리에서 돌린다. 도선은 그대로 둔다. */
  move(id: string, x: number, y: number, orient?: Orient): BoardResult {
    const p = this.parts.get(id);
    if (!p) return no('not_found');
    if (p.fixed) return no('fixed');
    const bad = this.usable(x, y);
    if (bad) return no(bad);
    const k = this.key(x, y);
    const turn = orient ?? p.spec.orient;
    if (this.partAt.get(k) !== id) {
      if (this.partAt.has(k) || this.wires.has(k)) return no('occupied');
      this.partAt.delete(this.key(p.spec.x, p.spec.y));
      this.partAt.set(k, id);
    } else if (turn === p.spec.orient) return ok(undefined);
    p.spec = { ...p.spec, x, y, orient: turn };
    this.version++;
    return ok(undefined);
  }

  toggleSwitch(id: string): BoardResult<boolean> {
    const p = this.parts.get(id);
    if (!p) return no('not_found');
    if (p.spec.kind !== 'switch') return no('wrong_kind');
    p.spec = { ...p.spec, closed: !p.spec.closed };
    this.version++;
    return ok(p.spec.closed);
  }

  setRheostat(id: string, ohms: number): BoardResult<number> {
    const p = this.parts.get(id);
    if (!p) return no('not_found');
    if (p.spec.kind !== 'rheostat') return no('wrong_kind');
    const max = p.spec.maxOhms ?? 100;
    // 5 Ω 칸에 맞춘다. 최대값이 5의 배수가 아니면 최대값 아래 마지막 칸까지.
    const top = Math.floor(max / RHEOSTAT_STEP) * RHEOSTAT_STEP;
    const v = Math.max(0, Math.min(top, Math.round(ohms / RHEOSTAT_STEP) * RHEOSTAT_STEP));
    if (v !== p.spec.ohms) {
      p.spec = { ...p.spec, ohms: v };
      this.version++;
    }
    return ok(v);
  }

  /** 회로 엔진 입력. 칸 순서·소자 순서가 늘 같다(결정성). */
  toSpec(): BoardSpec {
    const wires = [...this.wires.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([k, s]) => ({
        x: k % this.width,
        y: Math.floor(k / this.width),
        sides: (['L', 'R', 'T', 'B'] as const).filter((x) => s.has(x)),
      }));
    const parts = [...this.parts.values()]
      .map((p) => p.spec)
      .sort((a, b) => this.key(a.x, a.y) - this.key(b.x, b.y));
    return { width: this.width, height: this.height, wires, parts };
  }
}

/** 가변저항 조절 단위 Ω (D23) */
export const RHEOSTAT_STEP = 5;

/** 도선 잉크 게이지(spec 1.2). 시간이 지나면 다시 찬다. */
export class Ink {
  value: number;

  constructor(
    readonly max: number,
    /** 초당 충전량(칸/초) */
    readonly regen: number,
    /** 지울 때 돌려받는 비율 */
    readonly refund = 0.5,
  ) {
    this.value = max;
  }

  /** 정수 칸만 쓸 수 있다 */
  get available(): number {
    return Math.floor(this.value + 1e-9);
  }

  spend(n: number): void {
    this.value = Math.max(0, this.value - n);
  }

  give(n: number): void {
    this.value = Math.min(this.max, this.value + n);
  }

  tick(dt: number): void {
    this.give(this.regen * dt);
  }
}
