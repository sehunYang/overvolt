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
| `erase {cell}` | 칸의 도선 지우기. 지운 칸 수 × 50% 잉크 환급 |
| `place {part}` | 소자 놓기(지금은 샌드박스 방식. 컨베이어 제한은 M2) |
| `remove {id}` | 회수(고정 소자는 거절) |
| `toggle {id}` / `rheostat {id, ohms}` | 스위치, 가변저항(0~최대, 1 Ω 단위) |

거절 이유: `out_of_board`, `blocked`, `occupied`, `not_adjacent`, `no_ink`, `fixed`, `not_found`, `wrong_kind`. 화면은 이것으로 "치직" 소리·흔들림을 고른다.

## 스테이지 JSON
- spec 3.8 형식 그대로. 예시: `content/stages/1-5.json`.
- 소자 `type`: battery(V, r, capacity, Imax), resistor(R, P), unknown(R: 미지 저항), bulb(R, P), switch(closed), rheostat(R, Rmax, P), ammeter, galvanometer, voltmeter, capacitor(C, Vmax).
- `rot`: 0 = 가로(+극·기준 단자가 왼쪽), 90 = 세로(위), 180 = 가로(오른쪽), 270 = 세로(아래).
- 고정 소자 `id`를 안 적으면 `F0`, `F1`… 목표의 `target`은 고정 소자 id를 가리키고 종류도 검사한다(lit → bulb 등).
- 기본값: `hold` 1.5초, `ink.max` = round(par.wires × 1.5), `ink.regen` 0.5칸/초.
- 잘못된 곳은 **전부 모아서** 경로와 함께 알려준다. 예: `stage.fixed[0].V: 숫자여야 합니다`.

## 도선 전류 (`src/sim/wires.ts`)
MNA는 도선을 한 노드로 합치므로 구간 전류가 없다. 노드마다 도선망(칸 중심 + 변까지 반 칸 구간, 닫힌 스위치)을 길이 저항으로 따로 풀어 칸·변별 전류를 낸다. 전자 입자, 도선 발광, 클리어할 도선, 보너스 칸 판정에 쓴다. 보드가 바뀔 때 분해하고, 틱마다 한 번 대입한다.

## 리플레이
- 같은 스테이지 + 같은 시드 + 같은 입력 기록(`log`) → 같은 `digest()`. 테스트로 확인했다.
- **위험(M4 랭킹 검증 때 처리)**: 열 모델이 `Math.exp`를 쓴다. 브라우저 엔진마다 마지막 비트가 다를 수 있어 **다른 기기**에서 리플레이하면 어긋날 수 있다. 서버 검증이 필요해지면 결정적 exp(다항 근사)로 바꾼다.

## 아직 없는 것 (M2)
컨베이어·퓨즈, 과부하 게이지, 목표 판정과 hold 유지, 점수·별, 버리기 깔때기, 아케이드 주문·특수 칸 생성(시드 난수 사용).
