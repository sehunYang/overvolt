import { describe, expect, it } from 'vitest';
import stage15 from '../../content/stages/1-5.json';
import {
  GameSession,
  parseStage,
  toPartSpec,
  type Cell,
  type Command,
  type GameEvent,
  type StageEvent,
} from '../../src/game';
import type { Meter, Resistor } from '../../src/sim';

/** 규칙 검사는 스테이지 밸런스 조정에 흔들리지 않게 빠른 템포로 고정한다. */
const stage = parseStage({
  ...stage15,
  conveyor: { ...stage15.conveyor, interval: 4.5, fuse: 12 },
  ink: { max: 18, regen: 0.5 },
  par: { time: 35, parts: 1, wires: 12 },
});

/** 칸 경로 → 도선 명령 */
const wires = (...path: Cell[]): Command[] =>
  path.slice(1).map((to, i) => ({ type: 'wire', from: path[i]!, to }));

/** 1-5 고리(위 줄 (3,0)에 소자 자리) */
const LOOP_15 = wires(
  [0, 2], [0, 1], [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [6, 1], [6, 2],
  [6, 3], [6, 4], [5, 4], [4, 4], [3, 4], [2, 4], [1, 4], [0, 4], [0, 3], [0, 2],
); // prettier-ignore

function stageEvents(evs: GameEvent[]): StageEvent[] {
  return evs.flatMap((e) => (e.type === 'stage' ? [e.event] : []));
}

function play(s: GameSession, cmds: Command[]): void {
  for (const c of cmds) s.input(c);
  s.advance();
}

/**
 * 5×5 휘트스톤 스테이지: R1 10 Ω, (2,3) 자리는 인자로, R3 30 Ω, R4 = 가변저항 P(50 Ω), 검류계 G.
 * 평형: P = 60 Ω (R2 = 20 Ω일 때).
 */
function bridgeStage(r2: Record<string, unknown>, objective: Record<string, unknown>) {
  const arm = (id: string, R: number, x: number, y: number) => ({
    type: 'resistor',
    id,
    R,
    P: 100,
    x,
    y,
    rot: 90,
  });
  return parseStage({
    id: 't-w',
    chapter: 2,
    title: 't',
    board: { w: 5, h: 5 },
    fixed: [
      { type: 'battery', V: 6, x: 0, y: 1, rot: 90 },
      arm('R1', 10, 2, 1),
      r2,
      arm('R3', 30, 4, 1),
      { type: 'rheostat', id: 'P', R: 50, P: 100, x: 4, y: 3, rot: 90 },
      { type: 'galvanometer', id: 'G', x: 3, y: 2, rot: 0 },
    ],
    conveyor: { items: [], interval: 1, fuse: 1, loop: false },
    objectives: [objective],
    ink: { max: 40, regen: 0 },
    par: { time: 30, parts: 0, wires: 20 },
  });
}

const BRIDGE_WIRES: Command[] = [
  ...wires(
    [0, 1], [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [4, 1], [4, 2], [4, 3], [4, 4],
    [3, 4], [2, 4], [1, 4], [0, 4], [0, 3], [0, 2], [0, 1],
  ),
  ...wires([2, 0], [2, 1], [2, 2], [2, 3], [2, 4]),
  ...wires([2, 2], [3, 2], [4, 2]),
]; // prettier-ignore

describe('컨베이어와 퓨즈', () => {
  it('첫 소자는 바로, 이후 interval마다 도착한다', () => {
    const s = new GameSession(stage, { seed: 1 });
    s.advance();
    expect(s.rules!.conveyor.belt.map((b) => b.id)).toEqual(['C1']);
    s.run(269);
    expect(s.rules!.conveyor.belt).toHaveLength(1);
    s.advance(); // 4.5초 = 270틱
    expect(s.rules!.conveyor.belt.map((b) => [b.id, b.def.R])).toEqual([
      ['C1', 12],
      ['C2', 5],
    ]);
  });

  it('퓨즈가 다 타면 폭발하고 게이지 +35%', () => {
    const s = new GameSession(stage, { seed: 1 });
    s.run(720); // C1 퓨즈 12초 = 720틱, 1틱에 도착
    expect(stageEvents(s.drainEvents()).some((e) => e.type === 'explode')).toBe(false);
    s.advance();
    const ev = stageEvents(s.drainEvents());
    expect(ev).toContainEqual(expect.objectContaining({ type: 'explode', reason: 'fuse' }));
    expect(s.rules!.gauge).toBeCloseTo(0.35, 9);
  });

  it('벨트 5칸이 가득 찬 채 새 소자가 오면 맨 앞이 밀려 폭발한다', () => {
    const fast = { ...stage, conveyor: { ...stage.conveyor, interval: 0.5, fuse: 100 } };
    const s = new GameSession(fast, { seed: 1 });
    s.run(1 + 30 * 4); // 5개
    expect(s.rules!.conveyor.belt).toHaveLength(5);
    s.drainEvents();
    s.run(30);
    const ev = stageEvents(s.drainEvents());
    expect(ev).toContainEqual(expect.objectContaining({ type: 'explode', reason: 'pushed' }));
    expect(s.rules!.conveyor.belt.map((b) => b.id)).toEqual(['C2', 'C3', 'C4', 'C5', 'C6']);
  });

  it('손에 든 소자도 퓨즈가 계속 타서 손에서 폭발한다', () => {
    const s = new GameSession(stage, { seed: 1 });
    s.advance();
    play(s, [{ type: 'pick', item: 'C1' }]);
    expect(s.rules!.held?.item.id).toBe('C1');
    s.run(719);
    const ev = stageEvents(s.drainEvents());
    expect(ev).toContainEqual(expect.objectContaining({ type: 'explode', reason: 'held' }));
    expect(s.rules!.held).toBeNull();
  });

  it('하나만 들 수 있고, 들지 않고는 놓기·버리기를 못 한다', () => {
    const s = new GameSession(stage, { seed: 1 });
    s.run(271);
    play(s, [
      { type: 'put', cell: [1, 1] },
      { type: 'pick', item: 'C1' },
      { type: 'pick', item: 'C2' },
      { type: 'place', part: { id: 'X', kind: 'resistor', ohms: 1, x: 1, y: 1, orient: 'h' } },
    ]);
    const rej = s.drainEvents().flatMap((e) => (e.type === 'rejected' ? [e.reason] : []));
    expect(rej).toEqual(['empty_hand', 'hand_full', 'not_allowed']);
  });
});

describe('놓을 방향(D34)', () => {
  it('빈손으로 바꿔 두면 다음에 집는 소자도 그 방향이고, 바꿀 때까지 그대로다', () => {
    const s = new GameSession(stage, { seed: 1 });
    s.run(4.5 * 60 * 2 + 2);
    const [a, b] = s.rules!.conveyor.belt.map((i) => i.id);
    play(s, [
      { type: 'rotate' },
      { type: 'pick', item: a! },
      { type: 'put', cell: [2, 1] },
      { type: 'pick', item: b! },
    ]);
    expect(s.board.part(a!)!.spec.orient).toBe('v');
    expect(s.rules!.held!.orient).toBe('v');
    play(s, [{ type: 'rotate' }]);
    expect(s.rules!.held!.orient).toBe('h');
    expect(s.rules!.orient).toBe('h');
  });
});

describe('스테이지 1-5 클리어', () => {
  it('12 Ω을 집어 놓고 고리를 이으면 1.5초 유지 뒤 클리어, 점수와 별', () => {
    const s = new GameSession(stage, { seed: 1 });
    s.advance(); // C1(12 Ω) 도착
    play(s, [{ type: 'pick', item: 'C1' }, { type: 'put', cell: [3, 0] }, ...LOOP_15]);
    expect(s.rules!.objectives[0]!.met).toBe(true);
    s.run(200);
    const ev = stageEvents(s.drainEvents());
    const clear = ev.find((e) => e.type === 'clear');
    expect(clear).toBeDefined();
    const r = s.rules!.result!;
    // 놓은 틱(2) 다음부터 유지 → 3 + 89 = 91번째 틱 끝에 90틱 유지
    expect(r.clearTime).toBeCloseTo(91 / 60, 9);
    expect(r.score).toEqual({
      objectives: 1000,
      time: Math.round((35 - 91 / 60) * 20),
      gauge: 500,
      parts: 200,
      special: 0,
      discards: 0,
      total: 1000 + Math.round((35 - 91 / 60) * 20) + 500 + 200,
    });
    expect(r.stars).toBe(3);
    expect(s.finished).toBe(true);
  });

  it('클리어 뒤에는 회로·시간이 멈추고 입력을 받지 않는다', () => {
    const s = new GameSession(stage, { seed: 1 });
    s.advance();
    play(s, [{ type: 'pick', item: 'C1' }, { type: 'put', cell: [3, 0] }, ...LOOP_15]);
    s.run(200);
    const t = s.circuit.time;
    play(s, [{ type: 'erase', cell: [1, 0] }]);
    s.run(10);
    expect(s.circuit.time).toBe(t);
    expect(s.board.wireSides(1, 0)).toBeDefined();
  });

  it('정답 저항(12 Ω, 3 W)은 정격 5 W라 오래 켜 두어도 타지 않는다 (D26)', () => {
    const s = new GameSession(stage, { seed: 1, mode: 'sandbox' });
    const part = toPartSpec(stage.conveyor.items[0]!, 'P1', 3, 0);
    play(s, [{ type: 'place', part }, ...LOOP_15]);
    s.run(60 * 30);
    const r = s.circuit.get('P1') as Resistor;
    expect(r.failed).toBe(false);
    expect(r.heat).toBeLessThan(0.55); // 3 W / (1.2 × 5 W) ≈ 0.5
  });

  it('전지 내부저항은 0.01 Ω: 교과서 값 0.50 A로 읽힌다, JSON의 r이 우선 (D27)', () => {
    const s = new GameSession(stage, { seed: 1, mode: 'sandbox' });
    const part = toPartSpec(stage.conveyor.items[0]!, 'P1', 3, 0);
    play(s, [{ type: 'place', part }, ...LOOP_15]);
    s.run(1);
    expect((s.circuit.get('A1') as Meter).current.toFixed(2)).toBe('0.50');
    expect(toPartSpec({ type: 'battery', V: 6 }, 'E', 0, 0)).toMatchObject({ r: 0.01 });
    expect(toPartSpec({ type: 'battery', V: 6, r: 1 }, 'E', 0, 0)).toMatchObject({ r: 1 });
  });

  it('잘못된 저항(5 Ω)은 과전력으로 소손 → 게이지 +25%, 치워도 버리기 벌점 없음', () => {
    const s = new GameSession(stage, { seed: 1 });
    s.run(271); // C2(5 Ω) 도착
    play(s, [{ type: 'pick', item: 'C2' }, { type: 'put', cell: [3, 0] }, ...LOOP_15]);
    expect(s.rules!.objectives[0]!.met).toBe(false); // 6/5.01 A
    s.run(180);
    expect(stageEvents(s.drainEvents()).some((e) => e.type === 'overload')).toBe(false); // 5 W(D26): 3초는 버틴다
    s.run(220); // 약 6초에 소손
    const ev = stageEvents(s.drainEvents());
    expect(ev).toContainEqual({ type: 'overload', cause: 'burnout', id: 'C2', gauge: 0.25 });
    play(s, [{ type: 'remove', id: 'C2' }]);
    expect(s.rules!.discards).toBe(0);
    expect(s.board.part('C2')).toBeUndefined();
  });

  it('버리기: 손에 든 소자, 배치한 소자 회수 모두 벌점(-50)', () => {
    const s = new GameSession(stage, { seed: 1 });
    s.run(271);
    play(s, [{ type: 'pick', item: 'C1' }, { type: 'discard' }]);
    play(s, [
      { type: 'pick', item: 'C2' },
      { type: 'put', cell: [2, 2] },
    ]);
    play(s, [
      { type: 'remove', id: 'C2' },
      { type: 'remove', id: 'F0' },
    ]);
    expect(s.rules!.discards).toBe(2);
    const rej = s.drainEvents().flatMap((e) => (e.type === 'rejected' ? [e.reason] : []));
    expect(rej).toEqual(['fixed']); // 고정 전지
  });

  it('게이지 100% → 스테이지 오버', () => {
    const s = new GameSession(stage, { seed: 1 });
    s.run(3000); // 퓨즈 폭발 3번 = 105%
    const ev = stageEvents(s.drainEvents());
    expect(ev.filter((e) => e.type === 'explode')).toHaveLength(3);
    expect(ev.at(-1)).toEqual({ type: 'over' });
    expect(s.rules!.status).toBe('over');
  });

  it('전지 단락: 2초 뒤 폭발(+40%) → 3초 사용 불가 → 복구', () => {
    const s = new GameSession(stage, { seed: 1 });
    play(s, wires([0, 2], [0, 1], [1, 1], [1, 2], [1, 3], [0, 3], [0, 2]));
    s.run(120);
    let ev = stageEvents(s.drainEvents());
    expect(ev).toContainEqual({ type: 'overload', cause: 'short', id: 'F0', gauge: 0.4 });
    expect(ev).toContainEqual({ type: 'battery', id: 'F0', state: 'down' });
    s.run(180);
    ev = stageEvents(s.drainEvents());
    expect(ev).toContainEqual({ type: 'battery', id: 'F0', state: 'restored' });
  });
});

describe('목표 종류', () => {
  it('resistance: 측정 단자 P–Q 사이 30 Ω', () => {
    const st = parseStage({
      id: 't-r',
      chapter: 1,
      title: 't',
      board: { w: 5, h: 3 },
      fixed: [
        { type: 'terminal', id: 'P', x: 0, y: 1 },
        { type: 'terminal', id: 'Q', x: 4, y: 1 },
      ],
      conveyor: {
        items: [1, 2, 3].map(() => ({ type: 'resistor', R: 10 })),
        interval: 0.2,
        fuse: 30,
        loop: false,
      },
      objectives: [{ kind: 'resistance', a: 'P', b: 'Q', min: 29.5, max: 30.5 }],
      par: { time: 30, parts: 3, wires: 0 },
    });
    const s = new GameSession(st, { seed: 1 });
    s.run(30);
    const putNext = (x: number) =>
      play(s, [
        { type: 'pick', item: s.rules!.conveyor.belt[0]!.id },
        { type: 'put', cell: [x, 1] },
      ]);
    putNext(1);
    putNext(2);
    expect(s.rules!.objectives[0]!.value).toBe(Infinity); // 아직 Q에 닿지 않음
    putNext(3);
    s.advance();
    // gmin 누설만큼의 차이 → 소수 넷째 자리
    expect(s.rules!.objectives[0]!.value).toBeCloseTo(30, 4);
    s.run(100);
    expect(s.rules!.status).toBe('cleared');
  });

  it('측정 단자는 지울 수 없다', () => {
    const st = parseStage({
      id: 't',
      chapter: 1,
      title: 't',
      board: { w: 3, h: 1 },
      fixed: [{ type: 'terminal', id: 'P', x: 0, y: 0 }],
      conveyor: { items: [], interval: 1, fuse: 1, loop: false },
      objectives: [{ kind: 'resistance', a: 'P', b: 'P', min: 0, max: 1 }],
      par: { time: 10, parts: 0, wires: 2 },
    });
    const s = new GameSession(st, { seed: 1 });
    play(s, [{ type: 'erase', cell: [0, 0] }]);
    expect(s.drainEvents()).toContainEqual(expect.objectContaining({ reason: 'fixed' }));
  });

  it('answer(D14): 평형 전에는 답할 수 없고, 오답은 게이지 +25%', () => {
    // R2 자리가 미지 저항 X(20 Ω). 가변저항 P를 60 Ω으로 맞추면 평형.
    const st = bridgeStage(
      { type: 'unknown', id: 'X', R: 20, P: 100, x: 2, y: 3, rot: 90 },
      { kind: 'answer', target: 'X', choices: [10, 20, 40], correct: 1 },
    );
    const s = new GameSession(st, { seed: 1 });
    play(s, BRIDGE_WIRES);
    s.run(10);
    play(s, [{ type: 'answer', objective: 0, choice: 1 }]);
    expect(s.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'rejected', reason: 'not_balanced' }),
    );
    expect(s.rules!.gauge).toBe(0);

    play(s, [{ type: 'rheostat', id: 'P', ohms: 60 }]);
    s.run(5);
    play(s, [{ type: 'answer', objective: 0, choice: 2 }]);
    const ev = stageEvents(s.drainEvents());
    expect(ev).toContainEqual({ type: 'answer', objective: 0, correct: false });
    expect(ev).toContainEqual({ type: 'overload', cause: 'answer', id: 'X', gauge: 0.25 });

    play(s, [{ type: 'answer', objective: 0, choice: 1 }]);
    expect(s.rules!.objectives[0]!.met).toBe(true);
    s.run(100);
    expect(s.rules!.status).toBe('cleared');
    expect(s.rules!.result!.stars).toBe(2); // 게이지 사건 1회 → ★★★ 아님
  });

  it('galvanometer_zero + 휘트스톤 특수 이벤트 보너스 +1500', () => {
    const st = bridgeStage(
      { type: 'resistor', id: 'R2', R: 20, P: 100, x: 2, y: 3, rot: 90 },
      { kind: 'galvanometer_zero', target: 'G' },
    );
    const s = new GameSession(st, { seed: 1 });
    play(s, BRIDGE_WIRES);
    s.run(30);
    expect(s.rules!.objectives[0]!.met).toBe(false); // 50 Ω: 비평형
    play(s, [{ type: 'rheostat', id: 'P', ohms: 60 }]);
    s.run(200);
    const ev = stageEvents(s.drainEvents());
    expect(ev.filter((e) => e.type === 'wheatstone')).toHaveLength(1);
    expect(s.rules!.result!.score.special).toBe(1500);
  });
});

describe('스테이지 리플레이', () => {
  it('컨베이어·게이지·클리어까지 같은 결과', async () => {
    const { replay } = await import('../../src/game');
    const s = new GameSession(stage, { seed: 3 });
    s.run(271);
    play(s, [{ type: 'pick', item: 'C2' }, { type: 'rotate' }, { type: 'rotate' }]);
    play(s, [{ type: 'put', cell: [3, 0] }, ...LOOP_15]);
    s.run(200); // 소손
    play(s, [{ type: 'remove', id: 'C2' }]);
    s.run(300);
    play(s, [{ type: 'pick', item: 'C3' }, { type: 'discard' }]);
    s.run(200);
    const again = replay(stage, { seed: 3 }, s.log, s.tick);
    expect(again.digest()).toBe(s.digest());
    expect(again.rules!.gauge).toBe(s.rules!.gauge);
  });
});

describe('배치한 소자 옮기기(D33)', () => {
  const ready = () => {
    const s = new GameSession(stage, { seed: 1 });
    s.run(4.5 * 60 * 2 + 2);
    const item = s.rules!.conveyor.belt[0]!;
    play(s, [
      { type: 'pick', item: item.id },
      { type: 'put', cell: [2, 1] },
    ]);
    s.drainEvents();
    return { s, id: item.id };
  };
  const rejected = (s: GameSession) =>
    s.drainEvents().flatMap((e) => (e.type === 'rejected' ? [e.reason] : []));

  it('빈 칸으로 옮기면 방향은 그대로이고 벌점이 없다', () => {
    const { s, id } = ready();
    play(s, [{ type: 'move', id, cell: [4, 3] }]);
    expect(s.board.part(id)!.spec).toMatchObject({ x: 4, y: 3, orient: 'h' });
    expect(s.board.partAtCell(2, 1)).toBeUndefined();
    expect(s.board.partAtCell(4, 3)!.spec.id).toBe(id);
    expect(s.rules!.discards).toBe(0);
    expect(rejected(s)).toEqual([]);
  });

  it('제자리에서 돌리거나 옮기면서 돌릴 수 있고, 회로도 그 방향으로 바뀐다', () => {
    const { s, id } = ready();
    play(s, [{ type: 'move', id, cell: [2, 1], orient: 'v' }]);
    expect(s.board.part(id)!.spec).toMatchObject({ x: 2, y: 1, orient: 'v' });
    expect(s.circuit.boardSpec.parts.find((p) => p.id === id)!.orient).toBe('v');
    play(s, [{ type: 'move', id, cell: [4, 3], orient: 'h' }]);
    expect(s.board.part(id)!.spec).toMatchObject({ x: 4, y: 3, orient: 'h' });
    expect(s.rules!.discards).toBe(0);
    expect(rejected(s)).toEqual([]);
  });

  it('소자·도선·막힌 칸·판 밖으로는 못 옮기고, 고정 소자는 옮길 수 없다', () => {
    const { s, id } = ready();
    play(s, [
      ...wires([1, 4], [2, 4]),
      { type: 'move', id, cell: [0, 2] },
      { type: 'move', id, cell: [1, 4] },
      { type: 'move', id, cell: [3, 2] },
      { type: 'move', id, cell: [9, 9] },
      { type: 'move', id: 'F0', cell: [1, 1] },
    ]);
    expect(rejected(s)).toEqual(['occupied', 'occupied', 'blocked', 'out_of_board', 'fixed']);
    expect(s.board.part(id)!.spec).toMatchObject({ x: 2, y: 1 });
  });

  it('소손된 소자는 옮길 수 없다', () => {
    const { s, id } = ready();
    s.rules!.onSimEvent({ kind: 'resistor', id } as never, s.tick);
    play(s, [{ type: 'move', id, cell: [4, 3] }]);
    expect(rejected(s)).toEqual(['not_allowed']);
  });
});
