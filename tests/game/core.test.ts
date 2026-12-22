import { describe, expect, it } from 'vitest';
import stage15 from '../../content/stages/1-5.json';
import {
  BoardState,
  FixedTicker,
  GameSession,
  parseStage,
  replay,
  Rng,
  StageError,
  toPartSpec,
  type Cell,
  type Command,
} from '../../src/game';
import { Meter } from '../../src/sim';

describe('시드 난수', () => {
  it('같은 시드 → 같은 수열, 다른 시드 → 다른 수열', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const c = new Rng(43);
    const sa = Array.from({ length: 20 }, () => a.u32());
    expect(Array.from({ length: 20 }, () => b.u32())).toEqual(sa);
    expect(Array.from({ length: 20 }, () => c.u32())).not.toEqual(sa);
  });

  it('상태를 저장했다가 되돌리면 같은 수가 나온다', () => {
    const r = new Rng(7);
    r.u32();
    const saved = r.state;
    const next = [r.u32(), r.u32()];
    r.state = saved;
    expect([r.u32(), r.u32()]).toEqual(next);
  });

  it('int(n)은 [0, n) 범위에 고르게 나온다', () => {
    const r = new Rng(1);
    const counts = [0, 0, 0, 0, 0];
    for (let i = 0; i < 50000; i++) counts[r.int(5)]!++;
    for (const n of counts) expect(Math.abs(n - 10000)).toBeLessThan(400);
  });
});

describe('고정 틱', () => {
  it('60 Hz: 경과 시간을 모아 틱 수로 바꾼다', () => {
    const t = new FixedTicker(60);
    expect(t.push(10)).toBe(0);
    expect(t.push(10)).toBe(1); // 20 ms
    let total = 1;
    for (let i = 0; i < 59; i++) total += t.push(1000 / 60);
    expect(total).toBe(60);
  });

  it('긴 멈춤 뒤에는 최대 틱 수까지만 따라잡는다', () => {
    const t = new FixedTicker(60, 5);
    expect(t.push(3000)).toBe(5);
    expect(t.push(0)).toBe(0);
  });
});

describe('보드 상태', () => {
  const R = (id: string, x: number, y: number) =>
    toPartSpec({ type: 'resistor', R: 10 }, id, x, y, 0);

  it('도선 구간: 새로 도선이 생긴 칸마다 잉크 1', () => {
    const b = new BoardState(4, 3);
    expect(b.drawSegment([0, 0], [1, 0], 10)).toEqual({ ok: true, value: 2 });
    expect(b.drawSegment([1, 0], [2, 0], 10)).toEqual({ ok: true, value: 1 });
    expect(b.drawSegment([1, 0], [2, 0], 10)).toEqual({ ok: true, value: 0 }); // 이미 있음
    expect(b.wireSides(1, 0)).toEqual(new Set(['L', 'R']));
  });

  it('소자 칸으로 이어 그리면 도선 칸 쪽에만 변이 생긴다', () => {
    const b = new BoardState(3, 1);
    b.place(R('R1', 1, 0));
    expect(b.drawSegment([0, 0], [1, 0], 10)).toEqual({ ok: true, value: 1 });
    expect(b.wireSides(1, 0)).toBeUndefined();
  });

  it('거절: 이웃 아님, 막힌 칸, 보드 밖, 잉크 부족', () => {
    const b = new BoardState(3, 3);
    b.block(1, 1);
    expect(b.drawSegment([0, 0], [2, 0], 9)).toMatchObject({ reason: 'not_adjacent' });
    expect(b.drawSegment([0, 1], [1, 1], 9)).toMatchObject({ reason: 'blocked' });
    expect(b.drawSegment([2, 0], [3, 0], 9)).toMatchObject({ reason: 'out_of_board' });
    expect(b.drawSegment([0, 0], [1, 0], 1)).toMatchObject({ reason: 'no_ink' });
  });

  it('지우기: 이웃 칸의 마주 보는 변도 지우고, 지운 칸 수를 돌려준다', () => {
    const b = new BoardState(3, 1);
    b.drawSegment([0, 0], [1, 0], 9);
    b.drawSegment([1, 0], [2, 0], 9);
    expect(b.eraseCell(1, 0)).toEqual({ ok: true, value: 3 });
    expect(b.wireCellCount).toBe(0);
  });

  it('배치: 빈 칸에만, 고정 소자는 회수 불가', () => {
    const b = new BoardState(3, 1);
    b.drawSegment([0, 0], [1, 0], 9);
    expect(b.place(R('R1', 0, 0))).toMatchObject({ reason: 'occupied' });
    expect(b.place(R('R1', 2, 0))).toEqual({ ok: true, value: undefined });
    expect(b.place(R('R1', 2, 0))).toMatchObject({ reason: 'occupied' });
    expect(b.place(R('F', 1, 0), true)).toMatchObject({ reason: 'occupied' }); // 도선 칸
    expect(b.remove('nope')).toMatchObject({ reason: 'not_found' });
  });

  it('고정 소자 회수 거절, 스위치 토글, 가변저항 범위', () => {
    const b = new BoardState(3, 1);
    b.place(R('F', 0, 0), true);
    expect(b.remove('F')).toMatchObject({ reason: 'fixed' });
    b.place(toPartSpec({ type: 'switch' }, 'S', 1, 0));
    expect(b.toggleSwitch('S')).toEqual({ ok: true, value: true });
    expect(b.toggleSwitch('F')).toMatchObject({ reason: 'wrong_kind' });
    b.place(toPartSpec({ type: 'rheostat', R: 50 }, 'P', 2, 0));
    expect(b.setRheostat('P', 140.4)).toEqual({ ok: true, value: 100 });
    expect(b.setRheostat('P', 12.6)).toEqual({ ok: true, value: 15 }); // 5 Ω 단위(D23)
    expect(b.setRheostat('P', 12.4)).toEqual({ ok: true, value: 10 });
    expect(b.setRheostat('P', -3)).toEqual({ ok: true, value: 0 });
  });

  it('toSpec는 입력 순서와 무관하게 같다(결정성)', () => {
    const a = new BoardState(3, 2);
    a.drawSegment([0, 0], [1, 0], 9);
    a.drawSegment([0, 1], [1, 1], 9);
    const b = new BoardState(3, 2);
    b.drawSegment([0, 1], [1, 1], 9);
    b.drawSegment([0, 0], [1, 0], 9);
    expect(JSON.stringify(a.toSpec())).toBe(JSON.stringify(b.toSpec()));
  });
});

describe('스테이지 JSON', () => {
  it('spec 3.8 예시(1-5)를 읽는다', () => {
    const s = parseStage(stage15);
    expect(s.id).toBe('1-5');
    expect(s.fixed).toHaveLength(2);
    expect(s.ink).toEqual({ max: 26, regen: 0.5 });
    expect(s.objectives[0]).toEqual({ kind: 'current', target: 'A1', min: 0.48, max: 0.52 });
  });

  it('rot: 0 가로, 90 세로, 180·270 뒤집힘', () => {
    const def = { type: 'battery' as const, V: 6 };
    expect(toPartSpec(def, 'E', 0, 0, 0)).toMatchObject({ orient: 'h' });
    expect(toPartSpec(def, 'E', 0, 0, 90)).toMatchObject({ orient: 'v' });
    expect(toPartSpec(def, 'E', 0, 0, 180)).toMatchObject({ orient: 'h', reversed: true });
    expect(toPartSpec(def, 'E', 0, 0, 270)).toMatchObject({ orient: 'v', reversed: true });
  });

  it('잉크를 안 적으면 par.wires × 1.5, 0.5칸/초', () => {
    const raw = structuredClone(stage15) as Record<string, unknown>;
    delete raw.ink;
    raw.par = { time: 35, parts: 1, wires: 12 };
    expect(parseStage(raw).ink).toEqual({ max: 18, regen: 0.5 });
  });

  it('잘못된 곳을 경로와 함께 전부 알려준다', () => {
    const raw = structuredClone(stage15) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    raw.board.w = 0;
    raw.fixed[0].V = 'six';
    raw.fixed[1].type = 'ammter';
    raw.objectives[0].target = 'A9';
    raw.conveyor.interval = -1;
    try {
      parseStage(raw);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(StageError);
      const p = (e as StageError).problems.join('\n');
      expect(p).toContain('stage.board.w: 0보다 커야 합니다');
      expect(p).toContain('stage.fixed[0].V: 숫자여야 합니다');
      expect(p).toContain('stage.fixed[1].type');
      expect(p).toContain('stage.objectives[0].target: 고정 소자 "A9"가 없습니다');
      expect(p).toContain('stage.conveyor.interval: 0보다 커야 합니다');
    }
  });

  it('목표가 가리키는 소자 종류가 맞아야 한다', () => {
    const raw = structuredClone(stage15) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    raw.objectives = [{ kind: 'lit', target: 'A1', min: 0.8, max: 1.2 }];
    expect(() => parseStage(raw)).toThrow(/"A1"는 bulb여야 합니다/);
  });

  it('고정 소자와 막힌 칸이 겹치면 오류', () => {
    const raw = structuredClone(stage15) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    raw.board.blocked = [[0, 2]];
    expect(() => parseStage(raw)).toThrow(/\(0, 2\) 칸이 겹칩니다/);
  });
});

// 스테이지 1-5를 실제로 풀어 보는 입력: 12 Ω을 위 줄에 놓고 고리를 잇는다.
function solve15(): Command[] {
  const cmds: Command[] = [
    { type: 'place', part: toPartSpec({ type: 'resistor', R: 12 }, 'P1', 3, 0, 0) },
  ];
  const path: Cell[] = [
    [0, 2], [0, 1], [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [6, 1], [6, 2],
    [6, 3], [6, 4], [5, 4], [4, 4], [3, 4], [2, 4], [1, 4], [0, 4], [0, 3], [0, 2],
  ]; // prettier-ignore
  for (let i = 0; i + 1 < path.length; i++) {
    cmds.push({ type: 'wire', from: path[i]!, to: path[i + 1]! });
  }
  return cmds;
}

describe('게임 세션', () => {
  const stage = parseStage(stage15);

  it('스테이지 1-5를 풀면 전류계가 6/12.01 A를 읽는다', () => {
    const s = new GameSession(stage, { seed: 1, mode: 'sandbox' });
    for (const c of solve15()) s.input(c);
    s.run(60); // 1초
    expect(s.circuit.time).toBeCloseTo(1, 9);
    // 전류계 내부저항 0.1 mΩ만큼의 차이 → 소수 넷째 자리
    expect((s.circuit.get('A1') as Meter).current).toBeCloseTo(6 / 12.01, 4);
    expect(s.drainEvents()).toEqual([]);
    // 도선 칸 17개 → 잉크 26 − 17 + 1초 충전 0.5
    expect(s.ink.value).toBeCloseTo(9.5, 9);
    // 도선 전류도 보인다
    const flow = s.wireFlow();
    expect(flow.cells.get('6,0')!.B!).toBeCloseTo(6 / 12.01, 4);
  });

  it('잉크가 모자라면 그 구간은 거절되고 이벤트가 남는다', () => {
    const s = new GameSession(
      { ...stage, ink: { max: 5, regen: 0 } },
      { seed: 1, mode: 'sandbox' },
    );
    for (const c of solve15()) s.input(c);
    s.advance();
    const rejected = s.drainEvents().filter((e) => e.type === 'rejected');
    expect(rejected.length).toBeGreaterThan(0);
    expect(rejected[0]).toMatchObject({ reason: 'no_ink' });
    expect(s.board.wireCellCount).toBe(5);
  });

  it('리플레이: 같은 시드 + 같은 입력 기록 → 같은 결과', () => {
    const s = new GameSession(stage, { seed: 99, mode: 'sandbox' });
    const cmds = solve15();
    // 여러 틱에 나눠 입력하고, 중간에 지우고 다시 그린다
    cmds.forEach((c, i) => {
      s.input(c);
      if (i % 4 === 0) s.advance();
    });
    s.run(30);
    s.input({ type: 'erase', cell: [6, 4] });
    s.run(20);
    s.input({ type: 'wire', from: [6, 3], to: [6, 4] });
    s.input({ type: 'wire', from: [6, 4], to: [5, 4] });
    s.rng.u32(); // 난수 소비도 상태에 들어간다
    s.run(40);
    const again = replay(stage, { seed: 99, mode: 'sandbox' }, s.log, s.tick);
    again.rng.u32();
    expect(again.digest()).toBe(s.digest());
    expect(again.tick).toBe(s.tick);
  });

  it('입력이 한 틱만 달라도 결과가 다르다', () => {
    const a = new GameSession(stage, { seed: 5, mode: 'sandbox' });
    const b = new GameSession(stage, { seed: 5, mode: 'sandbox' });
    for (const c of solve15()) {
      a.input(c);
      b.input(c);
    }
    a.run(10);
    b.run(10);
    a.input({ type: 'erase', cell: [1, 0] });
    a.run(1);
    b.run(1);
    b.input({ type: 'erase', cell: [1, 0] });
    a.run(10);
    b.run(10);
    expect(a.digest()).not.toBe(b.digest());
  });

  it('시뮬레이션 배속: 틱 60번 = 회로 시간 1초 × 배속(누적 오차 없음)', () => {
    const s = new GameSession(stage, { seed: 1, simSpeed: 0.25, mode: 'sandbox' });
    s.run(600);
    expect(s.circuit.time).toBeCloseTo(2.5, 9);
  });
});
