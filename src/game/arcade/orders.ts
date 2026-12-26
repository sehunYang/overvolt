import {
  Bulb,
  findWheatstone,
  MIN_CURRENT,
  ohmmeter,
  sidePort,
  type Circuit,
  type OhmmeterReading,
} from '../../sim';
import type { BoardState, Cell } from '../board';
import type { Rng } from '../rng';
import { toPartSpec, type PartDef } from '../stage';
import type { ArcadeConfig } from './config';
import { ORDER_BULB, type Recipe } from './recipes';

/** 판에 걸린 주문 하나 */
export interface Order extends Recipe {
  id: number;
  /** 주문 단자에 꽂힌 소자의 id(전구·전압계·검류계). 저항 주문은 측정 단자 둘 */
  target: string | null;
  probes: [string, string] | null;
  cells: Cell[];
  /** 남은 마감 틱 */
  left: number;
  total: number;
  met: boolean;
  /** 이어서 달성한 틱 */
  held: number;
  /** 지금 값(저항 Ω·전압 V·밝기). 잴 수 없으면 null */
  value: number | null;
}

const PAIRS: [string, string][] = [
  ['P', 'Q'],
  ['S', 'T'],
];

const PLUG: Record<'lit' | 'current' | 'voltage' | 'balance', PartDef> = {
  current: { type: 'ammeter' },
  lit: { type: 'bulb', ...ORDER_BULB },
  voltage: { type: 'voltmeter' },
  balance: { type: 'galvanometer' },
};

const NEXT_TO: Cell[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/** 단자를 놓을 자리를 찾는다. taken = 특수 칸처럼 비워 두어야 하는 칸 */
export class Placer {
  constructor(
    private readonly board: BoardState,
    private readonly rng: Rng,
    private readonly taken: (x: number, y: number) => boolean,
  ) {}

  private ports(): Cell[] {
    const fixed = this.board.partList.filter((p) => p.fixed);
    return [
      ...fixed.map(({ spec }): Cell => [spec.x, spec.y]),
      ...[...this.board.terminals.values()],
    ];
  }

  /** 이어질 칸(dirs)이 비어 있어, 놓자마자 켜진 회로에 닿지 않는 빈 칸인가 */
  private open([x, y]: Cell, dirs: readonly Cell[]): boolean {
    const b = this.board;
    if (!b.isEmpty(x, y) || this.taken(x, y)) return false;
    return dirs.every(([dx, dy]) => {
      if (!b.inBoard(x + dx, y + dy)) return true;
      return b.isEmpty(x + dx, y + dy) && !this.taken(x + dx, y + dy);
    });
  }

  /**
   * 가로 단자 자리. 판 위아래 가장자리에서, 다른 단자와 떨어진 곳부터 찾는다.
   * inner면 판 안쪽: 검류계와 전지가 둘 다 가장자리에 있으면 도선이 엇갈려 다리를 놓을 수 없다.
   */
  port(inner = false): Cell | null {
    const { width, height } = this.board;
    const others = this.ports();
    const cells: Cell[] = [];
    for (let y = 0; y < height; y++) {
      const edge = y === 0 || y === height - 1;
      if (inner ? y < 2 || y > height - 3 : !edge) continue;
      for (let x = inner ? 2 : 1; x < width - (inner ? 2 : 1); x++) cells.push([x, y]);
    }
    const free = cells.filter((c) => this.open(c, NEXT_TO.slice(0, 2)));
    for (const gap of [4, 3, 2]) {
      const ok = free.filter(([x, y]) =>
        others.every(([a, b]) => Math.abs(a - x) + Math.abs(b - y) >= gap),
      );
      if (ok.length) return this.rng.pick(ok);
    }
    return null;
  }

  /** 측정 단자 한 쌍. 가장자리에서 3~6칸 떨어진 두 칸 */
  probes(): [Cell, Cell] | null {
    const { width: w, height: h } = this.board;
    const others = this.ports();
    const cells: Cell[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x > 0 && y > 0 && x < w - 1 && y < h - 1) continue;
        const c: Cell = [x, y];
        if (!this.open(c, NEXT_TO)) continue;
        if (others.every(([a, b]) => Math.abs(a - x) + Math.abs(b - y) >= 3)) cells.push(c);
      }
    }
    const far = ([a, b]: Cell, [x, y]: Cell) => Math.abs(a - x) + Math.abs(b - y);
    const all = cells.flatMap((p, i) =>
      cells
        .slice(i + 1)
        .filter((q) => far(p, q) >= 3 && far(p, q) <= 6)
        .map((q): [Cell, Cell] => [p, q]),
    );
    return all.length ? this.rng.pick(all) : null;
  }
}

/** 주문을 판에 꽂는다. 자리가 없으면 null */
export function openOrder(
  id: number,
  recipe: Recipe,
  ticks: number,
  board: BoardState,
  placer: Placer,
  /** 단자에 꽂힌 다른 주문이 이미 있다 */
  second = false,
): Order | null {
  const base = { ...recipe, id, left: ticks, total: ticks, met: false, held: 0, value: null };
  if (recipe.kind === 'resistance') {
    const names = PAIRS.find(([a]) => !board.terminals.has(a));
    const cells = names ? placer.probes() : null;
    if (!names || !cells) return null;
    cells.forEach(([x, y], i) => board.addTerminal(names[i]!, x, y));
    return { ...base, target: null, probes: names, cells };
  }
  // 전지와 단자 둘이 모두 가장자리에 있으면 셋을 나란히(병렬로) 이을 수 없어, 둘째는 안쪽에 둔다.
  const cell = placer.port(second || recipe.kind === 'balance');
  if (!cell) return null;
  const target = `O${id}`;
  board.place(toPartSpec(PLUG[recipe.kind], target, cell[0], cell[1]), true);
  return { ...base, target, probes: null, cells: [cell] };
}

/** 주문의 단자를 판에서 치운다 */
export function closeOrder(o: Order, board: BoardState): void {
  if (o.target) board.detach(o.target);
  for (const p of o.probes ?? []) board.removeTerminal(p);
}

/** 측정 단자의 접점(회로 엔진의 접점 번호) */
export function probePort(board: BoardState, id: string): number {
  const [x, y] = board.terminals.get(id)!;
  return sidePort(board.width, board.height, x, y, 'L');
}

export function measure(o: Order, board: BoardState, circuit: Circuit): OhmmeterReading {
  const [a, b] = o.probes!.map((p) => circuit.netlist.portNode[probePort(board, p)] ?? -1);
  if (a === undefined || b === undefined || a < 0 || b < 0) {
    return { ohms: Infinity, currents: new Map() };
  }
  return ohmmeter(circuit, a, b);
}

/** 이 순간 주문이 달성되었는지 본다 */
export function check(o: Order, c: ArcadeConfig, board: BoardState, circuit: Circuit): void {
  const close = (v: number) => Math.abs(v - o.goal) <= o.goal * c.tolerance;
  switch (o.kind) {
    case 'lit': {
      const b = circuit.get(o.target!);
      o.value = b instanceof Bulb ? b.brightness : null;
      o.met = b instanceof Bulb && !b.failed && b.brightness >= c.lit;
      break;
    }
    case 'current': {
      o.value = Math.abs(circuit.get(o.target!)?.current ?? 0);
      o.met = close(o.value);
      break;
    }
    case 'voltage': {
      const r = circuit.voltmeter(o.target!);
      o.value = r.floating ? null : Math.abs(r.volts);
      o.met = o.value !== null && close(o.value);
      break;
    }
    case 'balance': {
      const m = findWheatstone(circuit).find((w) => w.galvanometer === o.target);
      o.value = m ? Math.abs(m.galvanometerCurrent) : null;
      o.met = !!m && m.balanced && m.bridgeCurrent > MIN_CURRENT;
      break;
    }
    case 'resistance': {
      const { ohms } = measure(o, board, circuit);
      o.value = Number.isFinite(ohms) ? ohms : null;
      o.met = o.value !== null && close(o.value);
      break;
    }
  }
}
