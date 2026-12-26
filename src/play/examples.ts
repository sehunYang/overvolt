import { stageBoard, toPartSpec, type BoardState, type Cell, type StageDef } from '../game';

/** 벨트에서 고를 소자: 종류나 저항값 */
export type Want = 'bulb' | 'switch' | number;

export interface Example {
  parts: [Want, Cell, 'v'?][];
  /** 꺾이는 칸만 적는다. 사이는 곧게 채운다. */
  wires: Cell[][];
  /** 맞춘 가변저항 값 Ω */
  rheostats?: Record<string, number>;
}

const ring = (right: number): Cell[] => [
  [0, 2],
  [0, 1],
  [right, 1],
  [right, 3],
  [0, 3],
  [0, 2],
];
const line = (...cells: Cell[]): Cell[] => cells;

/** 휘트스톤 다리: 기둥 둘(x = a, b)과 가운데 줄 */
const bridge = (right: number, ...pairs: [number, number][]): Cell[][] => [
  line([0, 2], [0, 0], [right, 0], [right, 4], [0, 4], [0, 2]),
  ...pairs.flatMap(([a, b]) => [
    ...[a, b].filter((x) => x !== right).map((x) => line([x, 0], [x, 4])),
    line([a, 2], [b, 2]),
  ]),
];

/** 스테이지마다 모범 회로. 해설의 예시 회로이고, 자동 테스트가 별 셋이 되는지 확인한다. */
export const EXAMPLES: Record<string, Example> = {
  '1-1': { parts: [], wires: [ring(5)] },
  '1-2': { parts: [['switch', [2, 1]]], wires: [ring(5)] },
  '1-3': { parts: [['bulb', [2, 1]]], wires: [ring(5)] },
  '1-4': { parts: [['bulb', [5, 2], 'v']], wires: [ring(5), line([3, 1], [3, 3])] },
  '1-5': { parts: [[12, [3, 1]]], wires: [ring(6)] },
  '1-6': {
    parts: [
      ['bulb', [2, 2], 'v'],
      [6, [1, 3]],
    ],
    wires: [ring(2)],
  },
  '1-7': {
    parts: [
      [10, [1, 2]],
      [20, [5, 2]],
    ],
    wires: [line([0, 2], [2, 2], [2, 1], [4, 1], [4, 2], [6, 2])],
  },
  '1-8': {
    parts: [
      [10, [3, 2]],
      [10, [3, 1]],
    ],
    wires: [line([0, 2], [6, 2]), line([2, 2], [2, 1], [4, 1], [4, 2])],
  },
  '1-9': {
    parts: [
      [10, [1, 2]],
      [10, [4, 2]],
      [10, [4, 1]],
    ],
    wires: [line([0, 2], [7, 2]), line([3, 2], [3, 1], [5, 1], [5, 2])],
  },
  '1-10': {
    parts: [
      ['bulb', [4, 2], 'v'],
      ['bulb', [4, 3], 'v'],
    ],
    wires: [line([0, 2], [0, 1], [4, 1], [4, 4], [0, 4], [0, 2]), line([3, 1], [3, 4])],
  },
  '2-1': {
    parts: [
      [12, [4, 2], 'v'],
      [24, [7, 2], 'v'],
    ],
    wires: [line([0, 2], [0, 1], [7, 1], [7, 4], [0, 4], [0, 2]), line([4, 1], [4, 4])],
  },
  '2-2': {
    parts: [
      [100, [1, 1]],
      [50, [5, 2], 'v'],
    ],
    wires: [ring(5), line([3, 1], [3, 3])],
  },
  '2-3': {
    parts: [
      [10, [3, 1], 'v'],
      [20, [3, 3], 'v'],
      [10, [5, 1], 'v'],
      [50, [5, 3], 'v'],
    ],
    wires: bridge(5, [3, 5]),
  },
  '2-4': {
    parts: [
      [10, [3, 1], 'v'],
      [20, [3, 3], 'v'],
      [20, [5, 1], 'v'],
    ],
    wires: bridge(5, [3, 5]),
    rheostats: { R4: 40 },
  },
  '2-5': {
    parts: [
      [10, [3, 1], 'v'],
      [20, [3, 3], 'v'],
    ],
    wires: bridge(5, [3, 5]),
    rheostats: { R3: 25 },
  },
  '2-6': { parts: [[20000, [3, 1]]], wires: [ring(5)] },
  '2-7': {
    parts: [
      [20, [4, 1], 'v'],
      [100, [4, 3], 'v'],
      [100, [7, 1], 'v'],
      [50, [7, 3], 'v'],
    ],
    wires: bridge(7, [2, 4], [5, 7]),
  },
};

/** 꺾이는 칸 목록 → 이웃한 칸 사이 구간들 */
export function segments(corners: readonly Cell[]): [Cell, Cell][] {
  const out: [Cell, Cell][] = [];
  for (let i = 1; i < corners.length; i++) {
    let [x, y] = corners[i - 1]!;
    const [tx, ty] = corners[i]!;
    while (x !== tx || y !== ty) {
      const next: Cell = [x + Math.sign(tx - x), y + Math.sign(ty - y)];
      out.push([[x, y], next]);
      [x, y] = next;
    }
  }
  return out;
}

export const wanted = (want: Want, def: { type: string; R?: number }): boolean =>
  typeof want === 'number' ? def.type === 'resistor' && def.R === want : def.type === want;

/** 모범 회로를 놓은 판(스위치는 닫힌 채) */
export function exampleBoard(stage: StageDef): BoardState {
  const b = stageBoard(stage);
  const e = EXAMPLES[stage.id];
  if (!e) throw new Error(`예시 회로가 없습니다: ${stage.id}`);
  e.parts.forEach(([want, [x, y], dir], i) => {
    const def = stage.conveyor.items.find((d) => wanted(want, d))!;
    b.place(toPartSpec({ ...def, closed: true }, `E${i + 1}`, x, y, dir ? 90 : 0));
  });
  for (const { spec } of b.partList) {
    if (spec.kind === 'switch' && !spec.closed) b.toggleSwitch(spec.id);
  }
  for (const [id, r] of Object.entries(e.rheostats ?? {})) b.setRheostat(id, r);
  for (const w of e.wires) for (const [from, to] of segments(w)) b.drawSegment(from, to, Infinity);
  return b;
}
