# 게임 코어 구조 (`src/game`)

> 근거: [`docs/spec/mvp.md`](../spec/mvp.md) §1, §3.8 · 엔진: [`sim.md`](sim.md)
> 화면과 분리된 결정적 게임 로직. `Math.random`, `Date.now`, `performance.now`, `new Date()`는 lint 오류다.

## 흐름
```
화면(입력)  ──Command──▶  GameSession.input()      (대기열)
화면(프레임) ──경과 ms──▶  FixedTicker.push() → 틱 수
                           GameSession.advance() × 틱 수
                             1. 대기 입력 적용(기록 log에 남김) → 거절되면 rejected 이벤트
                             2. 보드 version이 바뀌었으면 넷리스트 재구성
                             3. 회로 스텝: 틱 n까지 총 floor(n × 1000 × 배속 / 60)스텝
                             4. 잉크 충전
화면(그리기) ◀── board, circuit, wireFlow(), drainEvents() 읽기만
```

| 파일 | 역할 |
|---|---|
| `rng.ts` | 시드 난수(sfc32). 상태 저장·복원, `fork()`로 하위 시스템별 난수열 |
| `ticker.ts` | 60 Hz 고정 틱 누산기. 긴 멈춤 뒤 최대 5틱까지만 따라잡음 |
| `board.ts` | 보드 상태(막힌 칸, 도선 변, 소자, 고정 소자), 도선 잉크 |
| `commands.ts` | 입력 명령(JSON으로 저장 가능 = 리플레이 기록) |
| `stage.ts` | 스테이지 JSON 형식·검증·시작 보드 |
| `session.ts` | 한 판의 진행, 리플레이, 상태 해시 |

## 입력 명령
| 명령 | 뜻 |
|---|---|
| `wire {from, to}` | 드래그 중 이웃한 두 칸 사이 도선 한 구간. 새로 도선이 생긴 칸마다 잉크 1 |
| `unwire {from, to}` | 방금 그은 한 구간 되짚어 지우기. 없어진 칸만큼 잉크 전부 환급 |
| `erase {cell}` | 칸의 도선 지우기. 지운 칸 수 × 50% 잉크 환급 |
| `place {part}` | 소자 놓기(지금은 샌드박스 방식. 컨베이어 제한은 M2) |
| `remove {id}` | 회수(고정 소자는 거절) |
| `move {id, cell, orient?}` | 배치한 소자를 빈 칸으로 옮기거나 제자리에서 돌리기(D33). 온도는 그대로, 벌점 없음. 고정·소손된 소자는 거절 |
| `rotate` | 놓을 방향(`StageRules.orient`) 바꾸기. 든 소자도 함께 돌고, 빈손이어도 된다(D34) |
| `hurry` | 다음 소자를 바로 받기. 벨트가 가득 차면 `belt_full`로 거절 |
| `toggle {id}` / `rheostat {id, ohms}` | 스위치, 가변저항(0~최대, 5 Ω 단위) |
| `discharge {id}` | 축전기 방전(D36). 재던 충전 파형(`StageRules.sweeps`)도 처음부터 |

거절 이유: `out_of_board`, `blocked`, `occupied`, `not_adjacent`, `no_ink`, `fixed`, `not_found`, `wrong_kind`. 화면은 이것으로 "치직" 소리·흔들림을 고른다.

## 스테이지 JSON
- spec 3.8 형식 그대로. 예시: `content/stages/1-5.json`.
- 소자 `type`: battery(V, r, capacity, Imax), resistor(R, P), unknown(R: 미지 저항), bulb(R, P), switch(closed), rheostat(R, Rmax, P), ammeter, galvanometer, voltmeter, capacitor(C, Vmax).
- `rot`: 0 = 가로(+극·기준 단자가 왼쪽), 90 = 세로(위), 180 = 가로(오른쪽), 270 = 세로(아래).
- 고정 소자 `id`를 안 적으면 `F0`, `F1`… 목표의 `target`은 고정 소자 id를 가리키고 종류도 검사한다(lit → bulb 등).
- 기본값: `hold` 1.5초, `ink.max` = round(par.wires × 1.5), `ink.regen` 0.5칸/초.
- `lit`은 `target`(고정 전구) 또는 `count`(판 위 아무 전구 개수) 중 하나를 쓴다. `switch`는 전구를 스위치로 껐다 켠 것을 센다(`StageRules.switchedOff`).
- `blackout: true`는 화면만 어둡게 한다(규칙·리플레이에는 영향 없음).
- 스테이지마다 모범 풀이로 별 셋이 되는지 `tests/game/chapter1.test.ts`가 확인한다. 데이터를 고치면 함께 돌린다.
- 잘못된 곳은 **전부 모아서** 경로와 함께 알려준다. 예: `stage.fixed[0].V: 숫자여야 합니다`.

## 도선 전류 (`src/sim/wires.ts`)
MNA는 도선을 한 노드로 합치므로 구간 전류가 없다. 노드마다 도선망(칸 중심 + 변까지 반 칸 구간, 닫힌 스위치)을 길이 저항으로 따로 풀어 칸·변별 전류를 낸다. 전자 입자, 도선 발광, 클리어할 도선, 보너스 칸 판정에 쓴다. 보드가 바뀔 때 분해하고, 틱마다 한 번 대입한다.

## 리플레이
- 같은 스테이지 + 같은 시드 + 같은 입력 기록(`log`) → 같은 `digest()`. 테스트로 확인했다.
- **위험(M4 랭킹 검증 때 처리)**: 열 모델이 `Math.exp`를 쓴다. 브라우저 엔진마다 마지막 비트가 다를 수 있어 **다른 기기**에서 리플레이하면 어긋날 수 있다. 서버 검증이 필요해지면 결정적 exp(다항 근사)로 바꾼다.

## 스테이지 규칙 (`stageRules.ts`, M2 선행)
`GameSession`의 `mode`가 `stage`(기본)이면 붙는다. `sandbox`는 규칙 없이 소자를 마음대로 놓는다.

| 규칙 | 구현 |
|---|---|
| 컨베이어 (spec 1.4) | 대본 순서로 `interval`마다 도착(첫 소자는 시작하자마자), 도착 순간 퓨즈 시작. 벨트 5칸, 가득 찬 채 새 소자가 오면 맨 앞이 밀려 폭발 |
| 집기·놓기 | `pick` → 손에 하나만. 손에서도 퓨즈가 탄다. `rotate`(가로↔세로), `put`(빈 칸에만). 놓으면 퓨즈가 멈춘다 |
| 버리기 | 손에 든 소자 `discard`, 배치한 소자 `remove` → 버리기 1회(−50점). 스테이지는 깔때기 용량 제한 없음(아케이드는 5칸) |
| 과부하 게이지 (3.3) | 퓨즈 폭발 +35%, 소손(저항·전구·축전기) +25%, 전지 단락 폭발 +40%, 3지선다 오답 +25%. 100% → 스테이지 오버 |
| 전지 단락 | 폭발 후 3초 사용 불가 → 다시 살아남(과전류 타이머 초기화) |
| 목표 (3.2) | `lit`(밝기), `current`(전류계 크기), `voltage`(전압계 크기), `resistance`(측정 단자 사이 합성저항), `galvanometer_zero`(휘트스톤 구조 + 평형), `answer`(3지선다: 미지 저항이 든 휘트스톤 다리가 평형일 때만 답할 수 있음, 아니면 `not_balanced`로 거절. D14) |
| 클리어 | 모든 목표가 `hold`초(틱) 동안 이어서 달성 → 클리어. 끝나면 회로·시간이 멈추고 입력을 버린다 |
| 점수·별 (3.4) | 공식 그대로. 항목별 내역(`ScoreBreakdown`)을 화면에 차례로 띄울 수 있다. ★★★ = par 안 + 게이지 30% 이하 + 게이지 사건 0회 |
| 휘트스톤 이벤트 | 평형 1초 유지 → `wheatstone` 이벤트(연출용). 보너스 +1500은 스테이지당 검류계마다 한 번 |

### 측정 단자 (`terminal`)
`resistance` 목표("A-B 사이 30 Ω")용 고정 칸. 네 변이 모두 이어진 접점이고 지울 수 없다. 스테이지 JSON `fixed`에 `{ "type": "terminal", "id": "A", "x": 0, "y": 2 }`. 합성저항은 저항계처럼 1 A를 흘려 잰다(전지는 내부저항만, 축전기는 열림).

### spec에 없던 세부 규칙 — ✅ D15 확정(2026-12-18)
| # | 항목 | 지금 구현 | spec |
|---|---|---|---|
| 1 | 소손된 소자 치우기 | 버리기 벌점 없음(이미 게이지 +25%) | "우클릭으로 버리기 가능"만 있음 |
| 2 | 도선 효율 보너스 | 점수에 없음 | 1.2에는 "par 이하면 보너스", 3.4 공식에는 없음 |
| 3 | `current`·`voltage` 목표 | 부호 무시(크기) | 정해지지 않음 |

3·2·1 카운트다운은 화면 몫이다(세션은 카운트다운이 끝난 뒤 시작).

## 아케이드 규칙 (`src/game/arcade`)
`GameSession`의 `mode: 'arcade'`와 `arcade`(수치, `content/arcade.json`)로 시작한다. 벨트·손의 규칙은 `hands.ts`(`HandRules`)를 스테이지와 함께 쓴다(`session.hands`).

| 파일 | 역할 |
|---|---|
| `config.ts` | 수치의 형식. 밸런스는 JSON만 고친다 |
| `recipes.ts` | 풀 수 있는 주문 만들기: 저항 값들의 조합에서 목표와 모범 소자를 고른다 |
| `orders.ts` | 단자 자리 찾기(`Placer`), 주문 꽂기·치우기·판정 |
| `supply.ts` | 벨트에 올릴 소자를 도착 직전에 고르는 컨베이어 |
| `arcadeRules.ts` | 레벨, 마감, 전원 단자, 특수 칸, 정전, 용량 5칸(D35, D44), 클리어 |
| `score.ts` | 클리어 점수(spec 4.3) |
| `boss.ts` | 챕터 보스의 형식(`content/boss/*.json`)과 아케이드 수치 바꾸기. 규칙은 `ArcadeRules`의 `boss` |

- 틱 순서: `prepare`(판을 바꾸는 일: 지난 틱에 정한 클리어 치우기, 단자, 특수 칸) → 입력 → 회로 → `tick`(재기, 클리어 정하기). 회로를 계산한 뒤에는 판을 바꾸지 않으므로 화면이 늘 맞는 회로를 읽는다.
- 사라지는 범위: 전기 주문은 `activeGroups`, 저항 주문은 저항계의 1 A(`ohmmeter`, `WireFlow.compute`의 `probe`)가 지나는 소자와 도선.
- 난수는 주문·공급·특수 칸이 따로 쓴다(`rng.fork`).
- `tests/game/arcade.test.ts`가 주문을 실제로 풀어 클리어·점수·보너스를 확인한다.
