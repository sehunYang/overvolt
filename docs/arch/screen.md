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
| `play/playScreen.ts` | 한 판: 틱 진행, 입력 → 명령, 이벤트 → 연출 |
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
| 오른쪽 단추 · 휠 · R (들고 있을 때) | 돌리기 |
| 판에서 끌기 | 도선 그리기 |
| 오른쪽 단추 끌기 | 도선 지우기. 놓은 소자 위에서 누르면 버리기 |
| 스위치 누르기, 가변저항 위에서 휠 | 여닫기, 5 Ω씩 조절 |
| Esc | 멈춤(창을 벗어나도 멈춤) |
