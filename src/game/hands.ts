import type { Orientation, SimEvent } from '../sim';
import type { BoardResult, BoardState, Orient } from './board';
import type { Command } from './commands';
import type { BeltItem, Conveyor } from './conveyor';
import { toPartSpec } from './stage';

export interface HeldPart {
  item: BeltItem;
  orient: Orientation;
}

export type ExplodeReason = 'fuse' | 'pushed' | 'held';

const ok = <T>(value: T): BoardResult<T> => ({ ok: true, value });

/** 벨트에서 집어 돌리고 놓는 규칙. 스테이지와 아케이드가 함께 쓴다(spec 1.3, 1.4). */
export abstract class HandRules<E> {
  abstract readonly status: string;
  abstract readonly conveyor: Conveyor;
  held: HeldPart | null = null;
  /** 집는 소자의 방향. 바꿀 때까지 그대로이고, 벨트의 소자도 이 방향으로 보인다 */
  orient: Orient = 'h';
  protected out: E[] = [];
  /** 소손·폭발한 소자(치울 때 버리기 벌점 없음) */
  protected readonly burnt = new Set<string>();

  /** 버리기·회전·옮기기를 더 할 수 있는가. 스테이지는 제한이 없다 */
  get canEdit(): boolean {
    return true;
  }

  abstract onSimEvent(e: SimEvent, tick: number): void;

  drain(): E[] {
    const e = this.out;
    this.out = [];
    return e;
  }

  /** 소손된 소자인가 */
  isBurnt(id: string): boolean {
    return this.burnt.has(id);
  }

  /** 집기·돌리기·놓기. 다른 명령이면 null */
  protected applyHand(cmd: Command, board: BoardState): BoardResult<unknown> | null {
    switch (cmd.type) {
      case 'pick': {
        if (this.held) return { ok: false, reason: 'hand_full' };
        const item = this.conveyor.take(cmd.item);
        if (!item) return { ok: false, reason: 'not_found' };
        this.held = { item, orient: this.orient };
        return ok(item.id);
      }
      case 'hurry':
        return this.conveyor.hurry() ? ok(undefined) : { ok: false, reason: 'belt_full' };
      case 'rotate': {
        this.orient = this.orient === 'h' ? 'v' : 'h';
        if (this.held) this.held.orient = this.orient;
        return ok(this.orient);
      }
      case 'put': {
        if (!this.held) return { ok: false, reason: 'empty_hand' };
        const { item, orient } = this.held;
        const [x, y] = cmd.cell;
        const r = board.place(toPartSpec(item.def, item.id, x, y, orient === 'h' ? 0 : 90));
        if (r.ok) this.held = null;
        return r;
      }
      default:
        return null;
    }
  }

  /** 든 소자의 퓨즈를 한 틱 태운다. 다 타면 그 소자를 돌려준다 */
  protected burnHeld(): BeltItem | null {
    if (!this.held || --this.held.item.fuseLeft > 0) return null;
    const { item } = this.held;
    this.held = null;
    return item;
  }

  protected handSnapshot(): unknown {
    return this.held && [this.held.item.id, this.held.item.fuseLeft, this.held.orient];
  }
}
