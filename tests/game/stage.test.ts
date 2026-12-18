import { describe, expect, it } from 'vitest';
import stage15 from '../../content/stages/1-5.json';
import {
  GameSession,
  parseStage,
  type Cell,
  type Command,
  type GameEvent,
  type StageEvent,
} from '../../src/game';

const stage = parseStage(stage15);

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

  it('하나만 들 수 있고, 들지 않고는 놓기·회전·버리기를 못 한다', () => {
    const s = new GameSession(stage, { seed: 1 });
    s.run(271);
    play(s, [
      { type: 'rotate' },
      { type: 'pick', item: 'C1' },
      { type: 'pick', item: 'C2' },
      { type: 'place', part: { id: 'X', kind: 'resistor', ohms: 1, x: 1, y: 1, orient: 'h' } },
    ]);
    const rej = s.drainEvents().flatMap((e) => (e.type === 'rejected' ? [e.reason] : []));
    expect(rej).toEqual(['empty_hand', 'hand_full', 'not_allowed']);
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

  it('잘못된 저항(5 Ω)은 과전력으로 소손 → 게이지 +25%, 치워도 버리기 벌점 없음', () => {
    const s = new GameSession(stage, { seed: 1 });
    s.run(271); // C2(5 Ω) 도착
    play(s, [{ type: 'pick', item: 'C2' }, { type: 'put', cell: [3, 0] }, ...LOOP_15]);
    expect(s.rules!.objectives[0]!.met).toBe(false); // 6/5.1 A
    s.run(180);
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

  it('answer: 오답 뒤 3초 잠금, 정답이면 달성', () => {
    const st = parseStage({
      id: 't-a',
      chapter: 2,
      title: 't',
      board: { w: 3, h: 1 },
      fixed: [{ type: 'unknown', id: 'X', R: 47, x: 1, y: 0 }],
      conveyor: { items: [], interval: 1, fuse: 1, loop: false },
      objectives: [{ kind: 'answer', target: 'X', choices: [22, 47, 100], correct: 1 }],
      par: { time: 10, parts: 0, wires: 0 },
    });
    const s = new GameSession(st, { seed: 1 });
    play(s, [{ type: 'answer', objective: 0, choice: 0 }]);
    play(s, [{ type: 'answer', objective: 0, choice: 1 }]);
    const ev = s.drainEvents();
    expect(stageEvents(ev)).toEqual([{ type: 'answer', objective: 0, correct: false }]);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'rejected', reason: 'locked' }));
    s.run(180);
    play(s, [{ type: 'answer', objective: 0, choice: 1 }]);
    expect(s.rules!.objectives[0]!.met).toBe(true);
  });

  it('galvanometer_zero + 휘트스톤 특수 이벤트 보너스 +1500', () => {
    const arm = (id: string, R: number, x: number, y: number) => ({
      type: 'resistor',
      id,
      R,
      P: 100,
      x,
      y,
      rot: 90,
    });
    const st = parseStage({
      id: 't-w',
      chapter: 2,
      title: 't',
      board: { w: 5, h: 5 },
      fixed: [
        { type: 'battery', V: 6, x: 0, y: 1, rot: 90 },
        arm('R1', 10, 2, 1),
        arm('R2', 20, 2, 3),
        arm('R3', 30, 4, 1),
        { type: 'rheostat', id: 'P', R: 50, P: 100, x: 4, y: 3, rot: 90 },
        { type: 'galvanometer', id: 'G', x: 3, y: 2, rot: 0 },
      ],
      conveyor: { items: [], interval: 1, fuse: 1, loop: false },
      objectives: [{ kind: 'galvanometer_zero', target: 'G' }],
      ink: { max: 40, regen: 0 },
      par: { time: 30, parts: 0, wires: 20 },
    });
    const ring: Cell[] = [
      [0, 1], [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [4, 1], [4, 2], [4, 3], [4, 4],
      [3, 4], [2, 4], [1, 4], [0, 4], [0, 3], [0, 2], [0, 1],
    ]; // prettier-ignore
    const s = new GameSession(st, { seed: 1 });
    play(s, [
      ...wires(...ring),
      ...wires([2, 0], [2, 1], [2, 2], [2, 3], [2, 4]),
      ...wires([2, 2], [3, 2], [4, 2]),
    ]);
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
