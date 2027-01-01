import {
  Bulb,
  Capacitor,
  equivalentResistance,
  findWheatstone,
  Meter,
  MIN_CURRENT,
  sidePort,
  type Circuit,
} from '../sim';
import type { BoardState } from './board';
import type { ObjectiveDef } from './stage';

export interface ObjectiveContext {
  circuit: Circuit;
  board: BoardState;
  /** 정답을 맞힌 answer 목표 번호 */
  answered: ReadonlySet<number>;
  /** 스위치로 껐던 적이 있는 switch 목표 번호 */
  switchedOff: ReadonlySet<number>;
  /** 충전 파형이 목표 띠를 지난 waveform 목표 번호 */
  traced: ReadonlySet<number>;
}

/** 목표의 현재 값(화면 표시용)과 달성 여부 */
export interface ObjectiveStatus {
  met: boolean;
  /** 비교한 값. 없으면 null(측정 불가, 미구현). switch는 해낸 순서의 수 0..3(켜기, 끄기, 다시 켜기) */
  value: number | null;
}

const within = (v: number, min: number, max: number) => v >= min && v <= max;

export const isLit = (c: Circuit, id: string, min: number): boolean => {
  const b = c.get(id);
  return b instanceof Bulb && !b.failed && b.brightness >= min;
};

/** 목표 판정 (spec 3.2). 이 순간 기준이다. hold 유지는 스테이지 규칙이 센다. */
export function evaluate(obj: ObjectiveDef, index: number, ctx: ObjectiveContext): ObjectiveStatus {
  const c = ctx.circuit;
  switch (obj.kind) {
    case 'lit': {
      if ('count' in obj) {
        // 가장 밝은 것이 아니라 범위에 든 전구 수를 센다.
        const n = c.elements.filter(
          (b) => b instanceof Bulb && !b.failed && within(b.brightness, obj.min, obj.max),
        ).length;
        return { met: n >= obj.count, value: n };
      }
      const b = c.get(obj.target);
      if (!(b instanceof Bulb)) return { met: false, value: null };
      const v = b.brightness;
      return { met: !b.failed && within(v, obj.min, obj.max), value: v };
    }
    case 'switch': {
      const lit = isLit(c, obj.target, obj.min);
      const closed = ctx.board.partList.some((p) => p.spec.kind === 'switch' && p.spec.closed);
      const on = lit && closed;
      const off = ctx.switchedOff.has(index);
      return { met: off && on, value: (off ? 2 : 0) + (on ? 1 : 0) };
    }
    case 'current': {
      const m = c.get(obj.target);
      if (!(m instanceof Meter)) return { met: false, value: null };
      const v = Math.abs(m.current);
      return { met: within(v, obj.min, obj.max), value: v };
    }
    case 'voltage': {
      const r = c.voltmeter(obj.target);
      if (r.floating) return { met: false, value: null };
      const v = Math.abs(r.volts);
      return { met: within(v, obj.min, obj.max), value: v };
    }
    case 'resistance': {
      const a = terminalNode(ctx, obj.a);
      const b = terminalNode(ctx, obj.b);
      if (a < 0 || b < 0) return { met: false, value: null };
      const v = equivalentResistance(c, a, b);
      return { met: Number.isFinite(v) && within(v, obj.min, obj.max), value: v };
    }
    case 'bridge': {
      const m = findWheatstone(c).find((w) => w.galvanometer === obj.target);
      const flows = (id: string) => Math.abs(c.get(id)?.current ?? 0) > MIN_CURRENT;
      return { met: !!m && m.arms.every(flows), value: null };
    }
    case 'galvanometer_zero': {
      const m = findWheatstone(c).find((w) => w.galvanometer === obj.target);
      if (!m) return { met: false, value: null };
      const ig = Math.abs(m.galvanometerCurrent);
      const met =
        obj.threshold === undefined
          ? m.balanced
          : m.bridgeCurrent > MIN_CURRENT && ig < obj.threshold;
      return { met, value: ig };
    }
    case 'answer':
      return { met: ctx.answered.has(index), value: null };
    case 'waveform': {
      const cap = c.get(obj.target);
      return {
        met: ctx.traced.has(index),
        value: cap instanceof Capacitor ? Math.abs(cap.charged) : null,
      };
    }
  }
}

function terminalNode(ctx: ObjectiveContext, id: string): number {
  const cell = ctx.board.terminals.get(id);
  if (!cell) return -1;
  const { width, height } = ctx.board;
  return ctx.circuit.netlist.portNode[sidePort(width, height, cell[0], cell[1], 'L')] ?? -1;
}
