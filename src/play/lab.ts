import type { BoardState, Cell } from '../game';
import {
  Battery,
  Capacitor,
  Circuit,
  DT,
  Resistor,
  sidePort,
  WireFlow,
  type BoardSpec,
  type CellFlow,
  type Side,
  type WireCell,
  type WireFlowResult,
} from '../sim';
import type { BoardSource } from '../render/boardView';

const PROBE = 'probe';

/**
 * 해설용 회로. 끝난 판을 베껴 와서 규칙(퓨즈·게이지) 없이 돌리고, 끊거나 스위치를 여닫아 보인다.
 * 측정 단자만 있는 판(1-7 ~ 1-9)은 판 바깥에 6 V 전지를 이어 A에서 B로 전류를 흘린다.
 */
export class Lab implements BoardSource {
  board: BoardState;
  circuit: Circuit;
  private flow: WireFlow;
  private result: WireFlowResult | null = null;
  private version = -1;
  /** 판을 회로 엔진 좌표로 옮긴 칸 수(전지를 바깥에 둘 때 1) */
  private readonly pad: 0 | 1;

  constructor(private readonly base: BoardState) {
    const [a, b] = [...base.terminals.values()];
    this.pad = a && b && a[0] === 0 && b[0] === base.width - 1 ? 1 : 0;
    this.board = base.clone();
    const spec = this.spec();
    this.circuit = new Circuit(spec);
    this.flow = new WireFlow(spec);
    this.version = this.board.version;
    this.advance(0.1);
  }

  /** 처음 회로로 되돌린다 */
  reset(): void {
    this.board = this.base.clone();
    // 앞 단계에서 끊어진 전구나 달궈진 저항이 남지 않게 새 회로로 시작한다.
    this.circuit = new Circuit(this.spec());
    this.version = -1;
  }

  private get resistors() {
    return this.board.partList.filter((p) => p.spec.kind === 'resistor');
  }

  /** 두 저항의 자리를 맞바꾼다 */
  swap(): void {
    const [a, b] = this.resistors.map((p) => p.spec);
    if (!a || !b) return;
    for (const s of [a, b]) this.board.detach(s.id);
    this.board.place({ ...a, x: b.x, y: b.y, orient: b.orient });
    this.board.place({ ...b, x: a.x, y: a.y, orient: a.orient });
  }

  /** 하나뿐인 저항의 값을 바꾼다 */
  setOhms(ohms: number): void {
    const p = this.resistors[0];
    if (!p || p.spec.kind !== 'resistor') return;
    this.board.detach(p.spec.id);
    // 새 소자로 놓아야 색 띠 그림도 바뀐다.
    this.board.place({ ...p.spec, id: `R${ohms}`, ohms }, p.fixed);
  }

  /** 저항을 빼고 그 자리를 도선으로 잇는다 */
  bare(): void {
    const p = this.resistors[0]?.spec;
    if (!p) return;
    this.board.detach(p.id);
    const [dx, dy] = p.orient === 'h' ? [1, 0] : [0, 1];
    for (const k of [-1, 1]) {
      this.board.drawSegment([p.x, p.y], [p.x + k * dx, p.y + k * dy], Infinity);
    }
  }

  /** 전류가 흐르는 곧은 도선 칸 하나를 지운다 */
  cut(): void {
    const cells = [...this.wireFlow().cells]
      .filter(([, f]) => (['L', 'R'] as const).every((s) => Math.abs(f[s] ?? 0) > 1e-3))
      .map(([k]) => k.split(',').map(Number) as [number, number])
      .sort((p, q) => q[1] - p[1] || p[0] - q[0]);
    const row = cells.filter((c) => c[1] === cells[0]![1]);
    const cell = row[Math.floor(row.length / 2)];
    if (cell) this.board.eraseCell(cell[0], cell[1]);
  }

  /** 다리(검류계)를 뺀다 */
  unbridge(): void {
    for (const p of this.board.partList) {
      if (p.spec.kind !== 'galvanometer') continue;
      p.fixed = false;
      this.board.remove(p.spec.id);
    }
  }

  /** 축전기를 모두 비운다 */
  discharge(): void {
    for (const { spec } of this.board.partList) this.circuit.discharge(spec.id);
  }

  /** 빈 축전기를 충전할 때 0.01초마다의 전압 V */
  chargeCurve(id: string, seconds: number): number[] {
    const c = new Circuit(this.spec());
    const out = [0];
    for (let i = 0; i < seconds * 100; i++) {
      c.run(0.01);
      const e = c.get(id);
      out.push(e instanceof Capacitor ? Math.abs(e.charged) : 0);
    }
    return out;
  }

  /** 칸 한 변의 전위 V(전지 −극 기준) */
  potential(x: number, y: number, side: Side): number {
    const { width, height } = this.board;
    return this.circuit.portVoltage(sidePort(width, height, x, y, side)) ?? 0;
  }

  toggleSwitches(): void {
    for (const { spec } of this.board.partList) {
      if (spec.kind === 'switch') this.board.toggleSwitch(spec.id);
    }
  }

  advance(seconds: number): void {
    if (this.version !== this.board.version) {
      const spec = this.spec();
      this.circuit.setBoard(spec);
      this.flow = new WireFlow(spec);
      this.version = this.board.version;
    }
    const steps = Math.min(100, Math.max(1, Math.round(seconds / DT)));
    for (let i = 0; i < steps; i++) this.circuit.step(DT);
    this.circuit.drainEvents();
    this.result = null;
  }

  wireFlow(): WireFlowResult {
    if (!this.result) {
      const r = this.flow.compute(this.circuit);
      this.result = this.pad ? { ...r, cells: this.inside(r.cells) } : r;
    }
    return this.result;
  }

  engineCell(cx: number, cy: number) {
    const { pad, board } = this;
    return { x: cx + pad, y: cy + pad, w: board.width + 2 * pad, h: board.height + 2 * pad };
  }

  /** 회로 전체로 흘려보내는 전류 A */
  get supply(): number {
    const b = this.circuit.elements.find((e) => e instanceof Battery);
    return Math.abs(b?.current ?? 0);
  }

  /** 두 단자 사이 합성저항 Ω(측정 단자 판에서만) */
  get total(): number {
    return this.pad && this.supply > 0 ? 6 / this.supply - 0.01 : NaN;
  }

  /** 같은 소자에 같은 전류가 흐르면 같은 회로로 본다. 남아도는 소자는 세지 않는다. */
  signature(): string {
    // 충전이 끝나면 전류가 없으므로, 축전기가 있는 판은 저항값만 본다.
    if (this.board.partList.some((p) => p.spec.kind === 'capacitor')) {
      return this.circuit.elements
        .flatMap((e) => (e instanceof Resistor ? [e.ohms] : []))
        .sort((a, b) => a - b)
        .join();
    }
    const parts = this.board.partList.flatMap(({ spec }) => {
      const amps =
        spec.kind === 'switch'
          ? (this.wireFlow().switches.get(spec.id) ?? 0)
          : (this.circuit.get(spec.id)?.current ?? 0);
      if (Math.abs(amps) < 1e-3) return [];
      const ohms = 'ohms' in spec ? spec.ohms : '';
      return [`${spec.kind}${ohms}:${Math.abs(amps).toFixed(2)}`];
    });
    return parts.sort().join();
  }

  private inside(cells: Map<string, CellFlow>): Map<string, CellFlow> {
    const out = new Map<string, CellFlow>();
    for (const [k, f] of cells) {
      const [x, y] = k.split(',').map(Number) as [number, number];
      if (this.board.inBoard(x - 1, y - 1)) out.set(`${x - 1},${y - 1}`, f);
    }
    return out;
  }

  private spec(): BoardSpec {
    const s = this.board.toSpec();
    if (!this.pad) return s;
    const [a, b] = [...this.board.terminals.values()] as [Cell, Cell];
    const width = s.width + 2;
    const height = s.height + 2;
    const last = height - 1;
    const mid = Math.floor(width / 2);
    const wires: WireCell[] = s.wires.map((w) => ({ ...w, x: w.x + 1, y: w.y + 1 }));
    const run = (x: number, y: number, ...sides: Side[]) => wires.push({ x, y, sides });
    // A의 왼쪽 → 아래 → (전지) → B의 오른쪽
    run(0, a[1] + 1, 'R', 'B');
    for (let y = a[1] + 2; y < last; y++) run(0, y, 'T', 'B');
    run(0, last, 'T', 'R');
    for (let x = 1; x < width - 1; x++) if (x !== mid) run(x, last, 'L', 'R');
    run(width - 1, last, 'T', 'L');
    for (let y = b[1] + 2; y < last; y++) run(width - 1, y, 'T', 'B');
    run(width - 1, b[1] + 1, 'L', 'B');
    return {
      width,
      height,
      wires,
      parts: [
        ...s.parts.map((p) => ({ ...p, x: p.x + 1, y: p.y + 1 })),
        { id: PROBE, kind: 'battery', emf: 6, r: 0.01, x: mid, y: last, orient: 'h' },
      ],
    };
  }
}
