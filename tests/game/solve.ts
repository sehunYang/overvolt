import { expect } from 'vitest';
import { GameSession, type Cell, type Command, type StageDef } from '../../src/game';
import { segments, wanted, type Example } from '../../src/play/examples';

/** 놓은 스위치를 누르는 횟수 */
export type Solution = Example & { toggles?: number };

const path = (corners: Cell[]): Command[] =>
  segments(corners).map(([from, to]) => ({ type: 'wire', from, to }));

/** 소자를 하나씩 집어 놓고 도선을 그린다. 쓰지 않는 소자는 버린다. */
export function solve(stage: StageDef, sol: Solution): GameSession {
  const s = new GameSession(stage, { seed: 1 });
  s.advance();
  const send = (...cmds: Command[]) => {
    for (const c of cmds) s.input(c);
    s.run(20);
    const bad = s.drainEvents().filter((e) => e.type === 'rejected');
    expect(bad).toEqual([]);
  };
  for (const [want, cell, dir] of sol.parts) {
    const fits = () => s.rules!.conveyor.belt.find(({ def }) => wanted(want, def));
    for (let i = 0; i < 60 * 60 && !fits(); i++) s.advance();
    const item = fits()!;
    send({ type: 'pick', item: item.id });
    if ((dir ?? 'h') !== s.rules!.orient) send({ type: 'rotate' });
    send({ type: 'put', cell });
  }
  for (const w of sol.wires) send(...path(w));
  for (const [id, r] of Object.entries(sol.rheostats ?? {})) {
    send({ type: 'rheostat', id, ohms: r });
  }
  const sw = s.board.partList.find((p) => p.spec.kind === 'switch');
  for (let i = 0; i < (sol.toggles ?? 0); i++) send({ type: 'toggle', id: sw!.spec.id });
  s.run(120);
  return s;
}
