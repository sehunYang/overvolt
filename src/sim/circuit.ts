import { DT, GMIN } from './constants';
import { Battery } from './elements/battery';
import { Bulb } from './elements/bulb';
import { Capacitor } from './elements/capacitor';
import type { Element, SimEvent } from './elements/element';
import { Meter } from './elements/meter';
import { Resistor } from './elements/resistor';
import { DenseLU } from './lu';
import { buildNetlist, type Netlist } from './netlist';
import { Stamper } from './stamper';
import type { BoardSpec, PartSpec } from './types';
import { UnionFind } from './unionFind';

export type AnyElement = Resistor | Bulb | Meter | Battery | Capacitor;

/** 전압계 읽기. floating이면 두 단자가 전기적으로 이어지지 않아 값이 정해지지 않는다(0으로 표시). */
export interface VoltmeterReading {
  volts: number;
  floating: boolean;
}

function createElement(spec: PartSpec): AnyElement | null {
  switch (spec.kind) {
    case 'resistor':
    case 'rheostat':
      return new Resistor(spec);
    case 'bulb':
      return new Bulb(spec);
    case 'ammeter':
    case 'galvanometer':
      return new Meter(spec);
    case 'battery':
      return new Battery(spec);
    case 'capacitor':
      return new Capacitor(spec);
    case 'switch': // 닫힘 = 넷리스트에서 도선, 열림 = 아무것도 없음
    case 'voltmeter': // 요소 없음: 두 노드의 전위차만 읽는다
      return null;
  }
}

/**
 * 회로 시뮬레이터. 보드를 받아 넷리스트를 만들고, 고정 dt로 시간을 진행한다.
 *
 * - 행렬(컨덕턴스)은 보드가 바뀌거나 소자가 고장 날 때만 다시 찍고 LU 분해한다.
 *   매 스텝은 우변만 찍고 전진·후진 대입만 한다.
 * - 전기적으로 이어진 덩어리마다 기준 노드(0 V)를 하나씩 둔다.
 *   전지가 있으면 첫 전지의 −극, 없으면 번호가 가장 작은 노드.
 * - 같은 id의 소자는 보드를 바꿔도 상태(온도·충전량·축전기 전압)를 이어받는다.
 */
export class Circuit {
  /** 시뮬레이션 시각 s */
  time = 0;
  netlist!: Netlist;
  private board!: BoardSpec;
  private readonly byId = new Map<string, AnyElement>();
  private order: AnyElement[] = [];
  private specs = new Map<string, PartSpec>();

  private dirty = true;
  private lu: DenseLU | null = null;
  private lastDt = 0;
  private unknownOf = new Int32Array(0);
  private component = new Int32Array(0);
  private n = 0;
  private rhs = new Float64Array(0);
  private x = new Float64Array(0);
  /** 노드 전압 V (기준 노드 = 0) */
  nodeV = new Float64Array(0);
  private events: SimEvent[] = [];

  constructor(board?: BoardSpec) {
    this.setBoard(board ?? { width: 1, height: 1, wires: [], parts: [] });
  }

  /** 보드를 바꾼다(배치·도선·스위치·가변저항 변경). 넷리스트를 다시 만든다. */
  setBoard(board: BoardSpec): void {
    const netlist = buildNetlist(board);
    this.board = board;
    this.netlist = netlist;
    const next = new Map<string, AnyElement>();
    const order: AnyElement[] = [];
    this.specs = new Map();
    for (const spec of board.parts) {
      this.specs.set(spec.id, spec);
      const prev = this.byId.get(spec.id);
      let el: AnyElement | null;
      if (prev && prev.kind === spec.kind) {
        (prev as Element).configure(spec);
        el = prev;
      } else {
        el = createElement(spec);
      }
      if (!el) continue;
      const [a, b] = netlist.terminals.get(spec.id)!;
      el.a = a;
      el.b = b;
      next.set(spec.id, el);
      order.push(el);
    }
    this.byId.clear();
    for (const [id, el] of next) this.byId.set(id, el);
    this.order = order;
    this.nodeV = new Float64Array(netlist.nodeCount);
    this.dirty = true;
  }

  /** 요소 목록(보드의 소자 순서). 스위치·전압계는 요소가 아니라 없다. */
  get elements(): readonly AnyElement[] {
    return this.order;
  }

  /** 노드가 속한 전기적 덩어리 번호(마지막 행렬 재구성 기준). */
  componentOf(node: number): number {
    return this.component[node] ?? -1;
  }

  get(id: string): AnyElement | undefined {
    return this.byId.get(id);
  }

  /** 과열 칸(spec 4.1a): 저항의 열 배수를 바꾼다. */
  setHeatMultiplier(id: string, m: number): void {
    const el = this.byId.get(id);
    if (el instanceof Resistor) el.heatMultiplier = m;
  }

  /** 고장 난 요소를 되살린다(다음 스텝에 행렬을 다시 만든다). */
  revive(id: string): void {
    this.byId.get(id)?.revive();
  }

  /** 축전기의 전하를 비운다. 회로가 이어져 있으면 다음 스텝부터 다시 찬다. */
  discharge(id: string): void {
    const el = this.byId.get(id);
    if (el instanceof Capacitor) el.charged = 0;
  }

  /** 지난 호출 이후 생긴 소손·폭발 이벤트를 꺼낸다. */
  drainEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** 행렬을 다시 만들고 LU 분해한다. */
  private rebuild(dt: number): void {
    const nodeCount = this.netlist.nodeCount;
    // 전기적 덩어리(고장 나지 않은 요소로 이어진 노드들)
    const uf = new UnionFind(nodeCount);
    for (const el of this.order) if (!el.failed) uf.union(el.a, el.b);
    const refOfRoot = new Map<number, number>();
    for (const el of this.order) {
      if (el instanceof Battery && !el.failed) {
        const r = uf.find(el.b);
        if (!refOfRoot.has(r)) refOfRoot.set(r, el.b);
      }
    }
    for (let node = 0; node < nodeCount; node++) {
      const r = uf.find(node);
      if (!refOfRoot.has(r)) refOfRoot.set(r, node);
    }
    this.component = new Int32Array(nodeCount);
    this.unknownOf = new Int32Array(nodeCount);
    let n = 0;
    for (let node = 0; node < nodeCount; node++) {
      const r = uf.find(node);
      this.component[node] = r;
      this.unknownOf[node] = refOfRoot.get(r) === node ? -1 : n++;
    }
    this.n = n;
    const matrix = new Float64Array(n * n);
    this.rhs = new Float64Array(n);
    this.x = new Float64Array(n);
    const s = new Stamper(n, matrix, this.rhs, this.unknownOf, dt);
    for (let i = 0; i < n; i++) matrix[i * n + i]! += GMIN;
    for (const el of this.order) {
      el.stampMatrix(s);
      el.dirty = false;
    }
    this.lu = n > 0 ? new DenseLU(matrix, n) : null;
    this.lastDt = dt;
    this.dirty = false;
  }

  /** 시간을 dt만큼 진행한다(후진 오일러). */
  step(dt: number = DT): void {
    if (this.dirty || dt !== this.lastDt || this.order.some((e) => e.dirty)) this.rebuild(dt);
    const { n, rhs, x, nodeV, unknownOf } = this;
    rhs.fill(0);
    const s = new Stamper(n, new Float64Array(0), rhs, unknownOf, dt);
    for (const el of this.order) el.stampRhs(s);
    if (this.lu) this.lu.solve(rhs, x);
    for (let node = 0; node < nodeV.length; node++) {
      const u = unknownOf[node]!;
      nodeV[node] = u >= 0 ? x[u]! : 0;
    }
    this.time += dt;
    for (const el of this.order) {
      el.update(nodeV[el.a]! - nodeV[el.b]!, dt, this.time, this.events);
    }
  }

  /** seconds 동안 dt 스텝으로 진행한다. */
  run(seconds: number, dt: number = DT): void {
    const steps = Math.round(seconds / dt);
    for (let i = 0; i < steps; i++) this.step(dt);
  }

  /** 접점(셀 변)의 전위 V. 아무것도 닿지 않은 접점은 null. */
  portVoltage(port: number): number | null {
    const node = this.netlist.portNode[port]!;
    return node < 0 ? null : this.nodeV[node]!;
  }

  /** 전압계 값: a(+단자) − b. */
  voltmeter(id: string): VoltmeterReading {
    const spec = this.specs.get(id);
    if (!spec || spec.kind !== 'voltmeter') throw new Error(`전압계가 아닙니다: ${id}`);
    const [a, b] = this.netlist.terminals.get(id)!;
    if (this.dirty || this.component.length !== this.netlist.nodeCount) {
      return { volts: 0, floating: true };
    }
    if (this.component[a] !== this.component[b]) return { volts: 0, floating: true };
    return { volts: this.nodeV[a]! - this.nodeV[b]!, floating: false };
  }

  /** 두 노드가 고장 나지 않은 요소로 이어져 있는가(마지막 rebuild 기준). */
  connected(nodeA: number, nodeB: number): boolean {
    return this.component[nodeA] === this.component[nodeB];
  }

  get unknowns(): number {
    return this.n;
  }

  get boardSpec(): BoardSpec {
    return this.board;
  }
}
