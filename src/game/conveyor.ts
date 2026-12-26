import type { PartDef } from './stage';

/** 벨트 위에 보이는 최대 소자 수 (spec 1.4) */
export const BELT_SLOTS = 5;
/** 재촉했을 때 도착까지 걸리는 틱 */
const HURRY = 36;

export interface BeltItem {
  /** 놓으면 이 id가 보드 소자 id가 된다 */
  id: string;
  def: PartDef;
  /** 남은 퓨즈 틱 */
  fuseLeft: number;
  fuseTotal: number;
}

export interface ConveyorTick {
  arrived: BeltItem | null;
  /** 벨트가 가득 차서 밀려난 맨 앞 소자(폭발) */
  pushed: BeltItem | null;
  /** 퓨즈가 다 탄 소자들(폭발) */
  expired: BeltItem[];
}

/**
 * 컨베이어(spec 1.4, 3.5). 대본(items) 순서대로 interval마다 하나씩 도착하고,
 * 도착한 순간부터 퓨즈가 탄다. belt[0]이 맨 앞(왼쪽, 가장 오래된 소자)이다.
 * 시간 단위는 게임 틱이다.
 */
export class Conveyor {
  readonly belt: BeltItem[] = [];
  private script = 0;
  private seq = 0;
  protected untilNext = 0;

  constructor(
    private readonly items: readonly PartDef[],
    public intervalTicks: number,
    public fuseTicks: number,
    readonly loop: boolean,
  ) {}

  /** 대본이 끝났는가(loop가 아니면) */
  get exhausted(): boolean {
    return !this.loop && this.script >= this.items.length;
  }

  /** 다음 도착까지 남은 틱 */
  get ticksToNext(): number {
    return this.untilNext;
  }

  /** 다음에 올 소자(공급기 연출용). 더 없으면 null */
  get next(): PartDef | null {
    if (this.items.length === 0 || this.exhausted) return null;
    return this.items[this.script % this.items.length]!;
  }

  /** 앞으로 올 소자가 있는가 */
  protected get running(): boolean {
    return this.items.length > 0 && !this.exhausted;
  }

  /** 다음 소자를 꺼낸다 */
  protected draw(): PartDef {
    return this.items[this.script++ % this.items.length]!;
  }

  tick(): ConveyorTick {
    const out: ConveyorTick = { arrived: null, pushed: null, expired: [] };
    for (const item of this.belt) item.fuseLeft--;
    for (let i = this.belt.length - 1; i >= 0; i--) {
      if (this.belt[i]!.fuseLeft <= 0) out.expired.unshift(...this.belt.splice(i, 1));
    }
    if (!this.running) return out;
    if (this.untilNext > 0) {
      this.untilNext--;
      if (this.untilNext > 0) return out;
    }
    const def = this.draw();
    const item: BeltItem = {
      id: `C${++this.seq}`,
      def,
      fuseLeft: this.fuseTicks,
      fuseTotal: this.fuseTicks,
    };
    if (this.belt.length >= BELT_SLOTS) out.pushed = this.belt.shift()!;
    this.belt.push(item);
    out.arrived = item;
    this.untilNext = this.intervalTicks;
    return out;
  }

  /** 다음 소자를 곧바로 부른다. 찍는 움직임만큼만 기다린다. 벨트가 가득 차면 안 된다 */
  hurry(): boolean {
    if (!this.running || this.belt.length >= BELT_SLOTS) return false;
    this.untilNext = Math.min(this.untilNext, HURRY);
    return true;
  }

  /** 벨트에서 집는다. 뒤 소자들이 앞으로 당겨진다. */
  take(id: string): BeltItem | null {
    const i = this.belt.findIndex((b) => b.id === id);
    return i < 0 ? null : this.belt.splice(i, 1)[0]!;
  }

  snapshot(): unknown {
    return [this.script, this.seq, this.untilNext, this.belt.map((b) => [b.id, b.fuseLeft])];
  }
}
