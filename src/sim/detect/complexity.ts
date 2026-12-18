import type { AnyElement } from '../circuit';
import { Battery } from '../elements/battery';
import { Capacitor } from '../elements/capacitor';
import { junctionCount, loopCount, type Edge } from './graph';
import { structureGrade, type StructureGrade } from './structure';

export interface Complexity {
  /** 전지를 뺀 요소 수(점수 +30씩). 닫힌 스위치는 넷리스트에서 도선이라 여기 없다. */
  elementCount: number;
  /** 독립 고리 수(점수는 고리 수 − 1) */
  loops: number;
  /** 가지가 3개 이상 모이는 접합점 수 */
  junctions: number;
  grade: StructureGrade;
}

const edgeOf = (el: AnyElement): Edge => ({ id: el.id, a: el.a, b: el.b });

/**
 * 클리어된 회로(보통 activeGroups의 한 덩어리)의 복잡도 (spec 4.3 ②).
 * 구조 등급은 첫 전지의 두 단자 사이 부하를 축약해서 정한다.
 * 다른 전지는 부하로 친다. 전지가 없으면 첫 축전기를 전원으로 본다.
 */
export function complexity(elements: readonly AnyElement[]): Complexity {
  const edges = elements.map(edgeOf);
  const source =
    elements.find((e) => e instanceof Battery) ?? elements.find((e) => e instanceof Capacitor);
  let grade: StructureGrade = 'simple';
  if (source) {
    const loads = edges.filter((e) => e.id !== source.id);
    grade = structureGrade(loads, source.a, source.b).grade;
  }
  return {
    elementCount: elements.filter((e) => !(e instanceof Battery)).length,
    loops: loopCount(edges),
    junctions: junctionCount(edges),
    grade,
  };
}
