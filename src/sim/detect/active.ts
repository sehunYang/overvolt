import type { AnyElement, Circuit } from '../circuit';
import { Battery } from '../elements/battery';
import { Meter } from '../elements/meter';

/** 회로 총전류 대비 이 비율을 넘는 전류가 흐르면 "전류가 흐르는 요소"다 (spec 4.1). */
export const ACTIVE_RATIO = 0.01;
/** 총전류가 이보다 작으면 회로가 살아 있지 않다고 본다 A. */
export const MIN_CURRENT = 1e-6;

/** 전지를 포함한 전기적 덩어리 하나에서 전류가 흐르는 부분. */
export interface ActiveGroup {
  /** 덩어리 안 전지들이 내보내는 전류의 합 A */
  totalCurrent: number;
  /** 전류가 흐르는 요소(전지 포함)와, 그 노드들 사이에 걸린 전류 0의 계측기(평형 검류계 등) */
  elements: AnyElement[];
  /** 위 요소들이 닿는 노드 */
  nodes: Set<number>;
}

/**
 * 전지별 덩어리마다 전류가 흐르는 부분을 모은다(회로 클리어, 복잡도 점수, 보너스 칸 판정의 기준).
 * Circuit.step() 뒤에 부른다.
 */
export function activeGroups(c: Circuit, ratio = ACTIVE_RATIO): ActiveGroup[] {
  const byComp = new Map<number, AnyElement[]>();
  for (const el of c.elements) {
    if (el.failed || el.a === el.b) continue;
    const comp = c.componentOf(el.a);
    let list = byComp.get(comp);
    if (!list) byComp.set(comp, (list = []));
    list.push(el);
  }
  const groups: ActiveGroup[] = [];
  for (const list of byComp.values()) {
    let total = 0;
    for (const el of list) if (el instanceof Battery) total += Math.abs(el.output);
    if (total < MIN_CURRENT) continue;
    const limit = ratio * total;
    const elements = list.filter((el) => Math.abs(el.current) > limit);
    const nodes = new Set<number>();
    for (const el of elements) {
      nodes.add(el.a);
      nodes.add(el.b);
    }
    // 평형 검류계처럼 전류가 거의 없지만 회로 위에 걸린 계측기도 회로의 일부로 본다.
    for (const el of list) {
      if (el instanceof Meter && !elements.includes(el) && nodes.has(el.a) && nodes.has(el.b)) {
        elements.push(el);
      }
    }
    groups.push({ totalCurrent: total, elements, nodes });
  }
  return groups;
}
