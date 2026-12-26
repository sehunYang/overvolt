import type { PartSpec } from '../sim';
import type { Cell, Orient } from './board';

/**
 * 플레이어 입력 명령. 화면(입력 처리)이 만들고, 세션이 다음 틱에 적용한다.
 * 모두 JSON으로 저장할 수 있어 리플레이 기록이 된다.
 */
export type Command =
  /** 드래그 중 이웃한 두 칸 사이 도선 한 구간 */
  | { type: 'wire'; from: Cell; to: Cell }
  /** 방금 그은 구간을 되짚어 지우기. 쓴 잉크를 모두 돌려받는다 */
  | { type: 'unwire'; from: Cell; to: Cell }
  /** 칸의 도선 지우기(우클릭 드래그) */
  | { type: 'erase'; cell: Cell }
  /** 소자 놓기(샌드박스. 스테이지·아케이드는 M2에서 컨베이어 소자로 제한) */
  | { type: 'place'; part: PartSpec }
  /** 배치한 소자 회수(스테이지: 버리기 벌점, 소손된 소자는 벌점 없음) */
  | { type: 'remove'; id: string }
  /** 배치한 소자를 빈 칸으로 옮기거나 돌리기(상태 유지, 벌점 없음). orient가 없으면 방향 그대로 */
  | { type: 'move'; id: string; cell: Cell; orient?: Orient }
  | { type: 'toggle'; id: string }
  | { type: 'rheostat'; id: string; ohms: number }
  /** 축전기 방전하기. 충전 파형을 처음부터 다시 잰다 */
  | { type: 'discharge'; id: string }
  // ── 스테이지·아케이드 ──
  /** 컨베이어 소자 집기 */
  | { type: 'pick'; item: string }
  /** 다음 부품을 기다리지 않고 바로 받기(찍는 기계 누르기) */
  | { type: 'hurry' }
  /** 놓을 방향 바꾸기: 든 소자와 벨트의 소자가 함께 돌아간다. 빈손이어도 된다(R/휠) */
  | { type: 'rotate' }
  /** 들고 있는 소자를 칸에 놓기 */
  | { type: 'put'; cell: Cell }
  /** 들고 있는 소자를 버리기 깔때기에 */
  | { type: 'discard' }
  /** 3지선다 답(미지 저항). 그 저항이 든 휘트스톤 다리가 평형일 때만, 오답은 게이지 +25% */
  | { type: 'answer'; objective: number; choice: number };

/** 기록된 명령: 적용된 틱 번호와 함께 */
export interface LoggedCommand {
  tick: number;
  cmd: Command;
}
