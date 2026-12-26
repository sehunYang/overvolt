# 화면 구조 (`src/render`, `src/ui`, `src/play`)

> 근거: [`docs/art/style-guide.md`](../art/style-guide.md) · 규칙: [`game.md`](game.md)
> 화면은 `GameSession`을 읽기만 하고, 입력은 `Command`로만 보낸다.

## 그리는 순서
1. 세계를 **1280×720 도트** 크기로 그린다(PixiJS, WebGL). 1920×1080에서 1도트 = 1.5 px.
2. 판 조명 셰이더: 천장 조명 웅덩이, 빛줄기, 켜진 전구 둘레(4×4 순서 디더). 흐르는 도선처럼 밝은 노랑은 제 밝기를 지킨다.
   정전 스테이지는 같은 셰이더의 `uDark`가 화면 전체를 어둡게 하고 손전등(커서 둘레)과 켜진 전구 둘레만 남긴다. DOM 이름표는 `PlayScreen.lightAt`으로 흐린다.
3. 조명 위에 얹는 것: 전자, 퓨즈 불꽃, 폭발, 들고 있는 소자, 커서.
4. 도트를 뭉개지 않는 확대 셰이더로 화면 크기에 맞춘다.
5. 글자와 메뉴는 그 위의 DOM 층(1920×1080 좌표를 통째로 줄이고 늘림).

| 파일 | 역할 |
|---|---|
| `render/layout.ts` | 배치 좌표(승인 시안 v3.65) |
| `render/pipeline.ts` | 위 1~4단계, 셰이더 |
| `render/atlas.ts` | 그림 묶음 읽기, 9칸 조각 틀 |
| `render/boardView.ts` | 판, 소자 상태별 움직임, 도선, 전자 |
| `render/beltView.ts` | 벨트 5구간, 퓨즈, 찍는 기계, 버리기 통 |
| `render/panels.ts` | 왼쪽 계기 바늘, 과부하 게이지, 전등, 커서와 잉크 통 |
| `ui/` | DOM 도우미, 플레이 글자, 결과·실패·멈춤 |
| `app/app.ts` | 화면 오가기: 메뉴 → 선택 → 개념 카드 → 플레이 → 결과 → 해설 → 다음 |
| `app/settings.ts`, `app/progress.ts` | 설정·별·최고점(localStorage). 설정은 화면이 매 프레임 읽어 바로 적용 |
| `ui/menu.ts`, `stageSelect.ts`, `conceptCard.ts`, `settingsPanel.ts` | 앞 화면들(DOM, `ui/screens.css`) |
| `ui/nav.ts` | 화살표·Esc로 버튼 옮겨 다니기 |
| `i18n/ko.ts`, `i18n/stages.ts` | 화면 문구, 스테이지별 개념 카드·해설(확정 문구 문서에서 옮김) |
| `play/boardScreen.ts` | 판과 벨트가 있는 화면의 바탕: 틱 진행, 입력 → 명령, 든 소자, 커서 |
| `play/playScreen.ts`, `play/arcadeScreen.ts` | 스테이지 한 판, 아케이드 한 판: 글자 층, 이벤트 → 연출 |
| `play/debriefScreen.ts`, `lab.ts` | 해설: 끝난 회로를 베껴 규칙 없이 돌리며 단계별로 끊고 여닫아 보인다 |
| `play/examples.ts` | 스테이지별 모범 회로(해설 예시, 자동 테스트) |

## 해설이 보여 주는 회로
해설 문구의 숫자는 예시 회로의 값이다. 플레이어의 회로가 예시와 같으면(소자와 전류가 같으면) 플레이어의 회로를, 다르게 풀었으면 예시 회로를 "예시 회로"라고 적고 보인다. 측정 단자만 있는 1-7 ~ 1-9는 화면 밖에 6 V 전지를 이어 A → B로 구슬을 흘린다.

## 그림 묶음
`python3 tools/art/pack_game.py`가 `assets/px`와 `.art-work/anim`(저장소에 없음, `tools/art/events*.py`로 만듦)에서 `public/art`를 만든다. 그림을 고치면 다시 돌리고 `public/art`를 함께 커밋한다. 소자의 기준점(단자 줄)은 그림에서 자동으로 잰다.

## 조작 (PC)
| 입력 | 동작 |
|---|---|
| 벨트 소자 누르기 / 끌기 | 집기. 판에서 누르거나 놓으면 배치, 왼쪽 통이면 버리기 |
| R (언제나), 오른쪽 단추 · 휠 (들고 있을 때) | 놓을 방향 바꾸기. 벨트의 소자도 함께 돌아간다(D34) |
| 판에서 끌기 | 도선 그리기 |
| 오른쪽 단추 끌기 | 도선 지우기. 놓은 소자 위에서 누르면 버리기 |
| 스위치 누르기, 가변저항 위에서 휠 | 여닫기, 5 Ω씩 조절 |
| 가변저항 누르기, 축전기 누르기 | 슬라이더 열기(바깥을 누르면 닫힘), 방전 |
| 놓은 소자 꾹 누르기(0.4초) | 끌어서 옮기기, R로 돌리기(D33) |
| Esc | 멈춤(창을 벗어나도 멈춤) |

놓기 전 확인(D34, `settings.confirm`)은 화면에만 있다. `PlayScreen.spot`이 깜빡이는 칸이고, 다시 누를 때 비로소 `put`이나 `move`를 보낸다. 그래서 규칙에서는 아직 들고 있는 소자(퓨즈가 탄다)이거나 원래 자리의 소자다.

## 챕터 2에서만 쓰는 화면
- `ui/rheoSlider.ts` 가변저항 슬라이더(벨트 위에 뜬다), `ui/answer.ts` 3지선다(PC는 목표 칸 아래, 휴대폰은 오른쪽 콘솔 위), `ui/scope.ts` 파형 창(PC는 목표 칸을 줄이고 그 아래, 휴대폰은 왼쪽 콘솔), `ui/cutin.ts` 휘트스톤 컷인.
- 2-6의 전류는 0.3 mA쯤이라 `BoardView`의 `gain`(1000배)으로 키워 보인다. 값 표시는 키우지 않는다.
- 해설: `N`(다리 양 끝의 전위), `unbridge`(다리 빼기), `charge`(되풀이해 충전), 계산 칸 대신 파형 인쇄지 `ui/printout.ts`(2-6).
- 스테이지 선택은 챕터마다 한 장이고 오른쪽 아래 버튼으로 넘긴다.

## 조작 방법과 보스
- 도선 그리기는 `play/wireStroke.ts`가 손의 자리를 명령(`wire`, `unwire`)으로 바꾼다. 화면의 길잡이는 `BoardView.guide`.
- 정전의 밝기는 `BoardScreen.frame`의 `setDark`(기본 0.08)가 정한다. 셰이더는 판 안팎에 같은 값을 쓴다(전에는 판 안쪽이 0.24 아래로 내려가지 않는 잘못이 있었다).
- 정전의 전구 깨짐은 `BoardScreen.burstLamp`.
- 보스 등장은 `ui/bossCard.ts`(WARNING 경보, 도시 정전, 한 줄 안내).
- 불이 꺼지고 켜지는 도시는 `ui/city.ts`의 `City`. `bg_menu`와 `city_dark`를 `city_zone`(구역 번호와 번짐)대로 섞는다. 끝 장면은 `cityRelit`, `cityLeft`.
- `ui/howCard.ts` 게임 화면 위의 조작 안내(`PlayScreen.begin`에서 띄움). 그림은 `tools/art/howto.py`가 실제 게임 그림으로 만든 `how_<이름>_<pc|touch>.png`. 어느 스테이지에서 무엇을 보일지는 `LESSONS`.
- 챕터 보스는 `ArcadeScreen`에 `boss`를 넘겨 연다(`App.showBoss`, `ui/bossCard.ts`, 결과 `bossResult`).
- 해설의 `swap`(두 저항 자리 바꾸기), `vary`(저항값 차례로 바꾸기), `bare`(저항 없이 바로 잇기)는 `Lab`이 회로를 실제로 고쳐 보인다.
- F는 전체 화면. 지원하는 브라우저에서는 전체 화면에서도 Esc가 멈춤으로 듣는다(`navigator.keyboard.lock`).
- 기록의 이름이 바뀌었다: 예전 1-B, 2-B는 1-10, 2-7(`progress.ts`가 옮긴다).

## 아케이드에서만 쓰는 화면
- 판은 10×7칸이라 0.75배(`ARCADE_SCALE`)로 줄인다. `BoardView`는 안쪽을 늘 칸 96도트로 그리고 `scale`로 줄이며, 그동안 `Atlas.smooth`로 도트가 빠지지 않게 섞는다.
- `render/arcadeView.ts` 전원·주문·측정 단자, 특수 칸, 클리어 연출(빛 → 흩어짐 → 도선 사라짐, 약 1.2초). 그림은 `public/art/arcade.png`에 따로 묶어 아케이드를 열 때 읽는다(`Atlas.extend`).
- `ui/arcadeHud.ts` 점수·레벨·콤보·주문 칸·떠오르는 점수, `ui/arcadeLobby.ts` 시작 전 안내와 최고 기록.
- 계기는 판에 놓인 계측기를 따라 바뀐다: 주문에 걸린 것부터 둘은 크게, 셋째부터 작은 계기(`PanelsView.updateMinis`).
- 버리기 통의 표시등 3개가 남은 용량이다(`BeltView.slots`).
- 검토용 주소: `?arcade=1`, `?arcade=1&level=6`(그 레벨부터, 기록하지 않음).

## 휴대폰 가로 배치
- `app/device.ts`의 `phone`: 손가락이 주된 입력인 기기. PC에서 보려면 주소에 `?mobile=1`.
- 세로는 PC와 같은 720도트, 가로는 화면 비율만큼 1560~2100도트. 판·벨트는 PC와 같은 좌표를 쓰고 양옆에 `Pipeline.side`만큼 더 보인다. DOM은 같은 폭을 CSS `--side`로 쓴다(`ui/phone.css`). 해설은 `setAnchor(true)`로 왼쪽 끝에 맞춘다.
- 위 띠·콘솔 틀은 `PanelsView.spread`, 버튼과 잉크 통은 `ui/touchPad.ts`. 화면 크기가 바뀌면 다시 놓는다.
- 회전 버튼은 `rotate`를 보내고 아래에 지금 방향을 적는다. 들어 올린 소자가 있으면 그 소자만 돌린다.
- 든 소자는 손가락을 떼면 회전 버튼 위 자리에, 끄는 동안에는 손가락 위에 보인다.
- 전체 화면: 시작 버튼들을 누를 때 저절로 켜고 가로로 고정한다. 메인 메뉴의 버튼으로 끄고 켠다. 아이폰은 브라우저가 지원하지 않아 홈 화면에 추가해야 한다(`manifest.webmanifest`).
- 세로로 들면 `ui/turnNotice.ts`가 덮고 게임이 멈춘다. 전체 화면 버튼을 권하고, 전체 화면을 못 쓰거나 이미 켜져 있으면 돌려 달라고만 한다.
