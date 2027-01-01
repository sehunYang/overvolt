# OVERVOLT — 이미지 에셋 목록과 Codex 프롬프트

> 근거: [`docs/spec/mvp.md`](../spec/mvp.md) §6.1 (D9 혼합 방식) · 상태: v0.2 — A등급 15종 생성·검수 완료(2026-12-19), 최종 승인 대기
> 생성·검수: **로컬 전환 후 Claude가 선생님 컴퓨터의 Codex CLI로 직접 생성하고 검수**한다. 최종 스타일 승인은 선생님 · 저장 위치: `assets/raw/<파일명>.png`

## 규칙(모든 에셋 공통)
1. **글자 금지.** 생성 이미지는 글자가 자주 깨진다. 계측기의 A/V/G, 수식, 숫자 같은 글자는 전부 코드가 덧그린다.
2. **소자는 가로 방향 하나만** 만든다(세로 회전은 코드가 한다).
3. **소자의 두 단자(도선 끝)는 이미지 왼쪽·오른쪽 가장자리의 정확히 세로 중앙**에 닿아야 한다. 코드가 그 위치에 도선을 이어 붙인다.
4. **값·상태로 바뀌는 부분은 비워 둔다**: 저항 색 띠, 계측기 바늘, 전구 불빛, 축전기 충전 표시는 코드가 그린다.
5. 형식: PNG, 소자·UI 부품은 **투명 배경**. 받은 그대로 올리면 빌드 단계에서 크기 조정·WebP 압축·아틀라스 묶기를 자동으로 한다.
6. 같은 소자는 여러 장 뽑아서 아래 "확인 체크"로 검수하고 가장 나은 것을 고른다. 탈락작은 커밋하지 않는다. 고른 이유를 커밋 메시지에 남긴다.
7. 생성 이미지의 이용 조건은 OpenAI 약관을 따른다. 3차 대중 공개 전에 한 번 확인한다.

## 재질·형태 원칙 (v7 시안 피드백, 모든 요소 공통)
- **화풍은 D17에서 도트로 바뀌었다.** 그림·움직임 규칙은 [`style-guide.md`](style-guide.md) §14를 따르고, 아래 D16 화풍 문장은 색 규칙만 유효하다.
- ~~화풍: 반사실·반그래픽 (D16).~~ 사진 같은 렌더링이 아니라 굵게 단순화한 형태, 또렷한 외곽선, 2~3단 셀 음영과 칼같이 끊기는 하이라이트 띠. 잔 질감·잔 디테일은 줄인다.
- **날카로운 가공 금속.** 건메탈·스틸·크롬. 둥글고 말랑한 장난감 느낌 금지.
- **모서리는 모따기(45°)나 직각.** 둥근 모서리 금지(유리 전구·원통 소자처럼 실제로 둥근 부분만 예외).
- **반사는 경계가 또렷한 띠.** 부드러운 그라데이션 대신 밝은 하이라이트가 칼로 자른 듯 끊긴다.
- 나사는 육각 볼트, 표시창·게이지는 각진 칸, 깔때기·조명 갓은 면이 나뉜 다면체.
- **글꼴 (D18)**: 숫자·영문은 Tektur(모서리를 깎은 각진 기계 글꼴), 한글 제목·버튼은 Black Han Sans, 긴 한글 설명은 Orbit. 제목·버튼 글자는 띠를 나눈 금속색으로 칠한다(`style-guide.md` §7). 둥근 글꼴(Orbitron, Noto Sans KR 등)은 쓰지 않는다.
- **색: 금속 무채색 + 특징 색 두 가지 (D16).** 화면 대부분은 금속 회색 명암으로 만든다. 특징 색은 **전구 노랑**(빛·전류·강조)과 **과열 빨강**(과열·위험)뿐이다. 파랑·시안·보라·마젠타는 쓰지 않는다. 최종 화면 톤 필터(채도 55% · 밝기 88% · 대비 105%, D13)는 그대로 둔다.
  - 팔레트: [`style-guide.md`](style-guide.md) §6 표를 따른다.
  - 어두운 부분을 뭉개지 않는다(대비를 과하게 올리면 벨트·깔때기 디테일이 사라진다).
- 조명: 천장 조명이 위에서 비추고 바깥으로 어두워진다. 이미지 에셋 자체는 위쪽에서 오는 빛을 기준으로 그린다.

## 공통 스타일 문구(모든 프롬프트 앞에 붙임)
```
Game sprite for an industrial arcade puzzle game about electric circuits.
Semi-realistic, semi-graphic stylized illustration: bold simplified shapes, clean dark outlines,
cel-shaded metal with 2 to 3 tone steps and crisp graphic highlight bands, very little texture noise.
Not photorealistic, not a 3D render, no tiny photographic detail.
2.5D view from slightly above, key light from directly overhead.
Machined metal: gunmetal, steel and chrome in neutral greys, chamfered 45-degree edges,
hex bolts, crisp panel seams. No rounded toy-like shapes.
Color palette: neutral metallic greys only. No blue, no cyan, no purple, no magenta, no neon lights.
The only accent colors allowed are warm bulb yellow and overheat red, and only where noted.
High contrast, readable at small size. Centered, no text, no letters, no numbers, no symbols, no logo, no watermark.
```
- 투명 배경이 필요한 에셋에는 끝에 `Transparent background.` 를 붙인다.

---

## A등급 — M2 플레이 테스트 전까지(목표 1/15)
소자: **256×256 px, 투명 배경, 가로 방향**, 단자는 좌우 가장자리 세로 중앙.

| 파일명 | 내용 | 프롬프트(공통 문구 뒤에 붙임) |
|---|---|---|
| `comp_battery.png` | 전지 | `A cylindrical battery cell lying horizontally, clearly a battery not a resistor: thick dark gunmetal body with a ribbed steel collar at the left (negative) end and a raised round positive terminal nub protruding on the right end, no markings, short metal lead wires extending exactly to the left and right edges at vertical center. Transparent background.` |
| `comp_resistor_body.png` | 저항 몸통(색 띠 없음) | `An axial resistor lying horizontally, plain smooth dark ceramic body with NO color bands, thin metal leads extending exactly to the left and right edges at vertical center. Transparent background.` |
| `comp_bulb.png` | 꺼진 전구 | `A small incandescent light bulb seen from above, mounted on a horizontal base, unlit glass with visible filament, metal leads extending exactly to the left and right edges at vertical center. Transparent background.` |
| `comp_bulb_broken.png` | 끊어진 전구 | 위 `comp_bulb.png` 문구 + `The filament is snapped and the glass is slightly smoky.` |
| `comp_switch_open.png` | 열린 스위치 | `A knife switch lying horizontally, lever raised and open, two contact posts, metal leads extending exactly to the left and right edges at vertical center. Transparent background.` |
| `comp_switch_closed.png` | 닫힌 스위치 | 위 문구에서 `lever raised and open` → `lever down and closed, touching both contacts` |
| `comp_rheostat.png` | 가변저항 몸통 | `A slide rheostat lying horizontally: a coil of resistance wire on a dark frame with an empty slider track on top (no slider knob), leads extending exactly to the left and right edges at vertical center. Transparent background.` |
| `comp_meter.png` | 계측기 공통 몸통 | `A round analog panel meter with a blank dark grey dial face (no needle, no markings text, only light tick marks), dark steel bezel, leads extending exactly to the left and right edges at vertical center. Transparent background.` (A/V/G 글자와 바늘은 코드가 그림) |
| `comp_capacitor.png` | 축전기 | `An electrolytic capacitor lying horizontally, dark cylindrical can with a subtle lighter steel stripe on one side, leads extending exactly to the left and right edges at vertical center. Transparent background.` |
| `comp_unknown.png` | 미지 저항 상자 | `A sealed black mystery box component with deep dark panel seams and an empty flat center plate, leads extending exactly to the left and right edges at vertical center. Transparent background.` (물음표는 코드가 그림) |
| `fx_burnt_overlay.png` | 소손 덧씌우기 | `Scorch marks and soot, irregular charred stain shape with a few dull overheat-red embers, semi-transparent, to be overlaid on a burnt electronic component. Only the stain, no component. Transparent background.` |

보드·UI:
| 파일명 | 크기 | 프롬프트 |
|---|---|---|
| `board_pcb_tile.png` | 512×512, **불투명, 이음매 없이 반복** | `Seamless tileable texture of a dark printed circuit board, very subtle traces and vias, low contrast so that bright elements on top stand out. Opaque. This is a full-bleed background texture, not an object: fill the entire frame edge to edge with uniform PCB surface, flat top-down orthographic view, no central object, no frame, no border, no bolts, no lights. Nearly black neutral grey, very low contrast.` |
| `cell_blocked.png` | 256×256, 투명 | `A raised block of dark epoxy with a muted yellow-black hazard edge, filling the whole square tile edge to edge, flat top, no pedestal, meaning this grid cell is blocked. Transparent background.` |
| `ui_conveyor_tile.png` | 256×128, **좌우 이음매 없이 반복** | `Seamless horizontally tileable conveyor belt segment seen from above, dark rubber belt with steel side rails and hex bolts, no lights. Opaque.` |
| `ui_trash_ground.png` | 256×256, 투명 | `A disposal bin designed like an electrical ground terminal, dark steel with a bright chamfered steel rim, no glow. Transparent background.` |

## B등급 — M3까지(목표 1/31)
| 파일명 | 크기 | 내용 |
|---|---|---|
| `cutin_wheatstone.png` | 1920×600, 투명 | 그리지 않고 게임 에셋으로 조합(`tools/art/events9.py`): 가로 저항 4개(`res_on` 켜짐 움직임)를 위·아래 팔에 2개씩, 세로 검류계(`v_galv_balance` 평형 움직임)를 두 팔의 가운데 점 C·D 사이에, 공통 5도트 도선으로 잇고 좌·우 끝 A·B로 전원 도선. 검류계 도선에는 전류 빛이 흐르지 않음 (WHEATSTONE BALANCED 글자는 코드) |
| `concept_*.png` (12장) | 1024×768, 불투명 | 개념 카드 삽화. 회로도 기호가 아니라 **장면 비유 그림**(예: 직렬 = 한 줄로 늘어선 다리, 병렬 = 갈라지는 강). 아래 목록 |

개념 카드 목록: `concept_closed_circuit`, `concept_switch`, `concept_series`, `concept_parallel`, `concept_ohm`, `concept_rating`, `concept_series_resistance`, `concept_parallel_resistance`, `concept_kirchhoff_current`, `concept_voltage_divider`, `concept_wheatstone`, `concept_rc`
- 2026-12-21 생성(v3 도트, 최종 승인 대기): 결과는 `assets/px/b/`, 프롬프트는 `tools/art/prompts/b/`(장면 공통 `scene_common.txt`). 카드 도트 맞춤은 `tools/art/bcards.py`(가운데 4:3을 256×192 도트로, 4배 저장 1024×768). 컷인(480×150 도트, 4배 저장 1920×600)과 그 움직임은 `tools/art/events9.py`(`cutin_in`·`cutin_loop`·`cutin_out`, 시트는 1배 저장).
- 개념 카드 비유는 한 세계로 통일한다(파랑 금지 규칙 때문에 물 비유 대신): 빛나는 노란 구슬 = 전하, 구슬을 끌어 올리는 승강탑(노란 띠) = 전지, 높이 = 전압, 좁고 거친 활강로 = 저항, 구슬이 지나면 켜지는 등 = 전구. 높이가 보이도록 옆에서 본 단면. 공식·힌트 글은 코드(i18n)가 쓰며 문구와 물리 감수는 선생님이 한다.

## C등급 — M4까지(목표 2/14)
| 파일명 | 크기 | 내용 |
|---|---|---|
| `logo_overvolt_mark.png` | 1024×1024, 투명 | 로고 심볼(번개 + 회로 노드 모티프, 글자 없음). "OVERVOLT" 글자는 코드에서 폰트로. 도트판: `assets/px/c/logo_overvolt_mark.png`(256 도트 ×4), 프롬프트 `prompts/c/logo_common.txt` + `logo_a.txt`, 번개는 `logo_bolt_guide.txt`(직접 그린 윤곽을 기준으로 편집) |
| `bg_menu.png` | 1920×1080, 불투명 | 메뉴 배경: 어두운 회로 도시 풍경, 전구 노랑 빛 전류가 흐르는 원경. 도트판: `assets/px/c/bg_menu.png`(480×270 도트 ×4), 프롬프트 `prompts/c/menu_common.txt` + `menu_b.txt` |
| `btn_menu.png` (+ `_on`, `_down`) | 448×128, 투명 | 메뉴 버튼 쇠판(112×32 도트 ×4): 빈 글자 칸, 왼쪽 둥근 표시등, 아래 불빛 띠. 상태 셋(보통·선택·눌림), 글자는 코드. 움직임 `btn_select`·`btn_press`·`btn_light`(켜짐)·`btn_unlight`(꺼짐). 도트판 `assets/px/c/`, 프롬프트 `prompts/c/button_common.txt` + `button.txt` |
| `ui_panel.png` | 204×204, 투명 | 게임 화면 쇠판 틀(9칸 조각, 51×51 도트 ×4, 자르는 선 16도트): 모서리 꺾쇠·볼트, 고른 리벳 변, 평평한 어두운 판. 위 막대·목표·계측값·회로 판·컨베이어 칸에 늘려 씀(CSS `border-image: url() 64 fill round`). 움직임 `panel_appear`(10장). 프롬프트 `prompts/c/panel_common.txt` + `panel.txt` |
| `ui_screen.png` | 188×188, 투명 | 파형 창 화면 테(9칸 조각, 47×47 도트 ×4, 자르는 선 18도트): 모서리 나사, 어두운 유리(격자는 코드). 움직임 `screen_on`(10장). 프롬프트 `prompts/c/panel_common.txt` + `screen.txt` |
| `lamp_ceiling.png` (+ `_off`) | 704×360, 투명 | 천장 전등(176×90 도트 ×4): 케이블, 육각 캡, 넓고 낮은 면 나뉜 금속 갓, 켜진 전구. `_off`는 정전(전구·갓 안쪽 꺼짐). 빛줄기·어둠은 코드. 움직임 `lamp_blackout`(정전 깜빡임 12장), `lamp_dust`(빛줄기 먼지 16장). 프롬프트 `prompts/c/lamp_common.txt` + `lamp.txt` |
| `c/overvolt_meter.png` | 1280×252, 투명 | 과부하(OVERVOLT) 게이지(320×63 도트 ×4): 쇠 틀, 왼쪽 번개 배지판, 아래 경고 띠는 Codex 그림(2장 중 A안). 창(도트 59~297 × 14~47) 안의 기울어진 10칸(기울기 12도트)·칸막이는 코드가 다시 그림, 불빛도 코드(`tools/art/events14.py`의 `fill`). 한 칸 = 10%, 1~6칸 노랑, 7칸 호박색, 8~10칸 빨강. 움직임 `ovr_idle`·`ovr_rise`·`ovr_warn`(70% 이상)·`ovr_full`(100%). 프롬프트 `prompts/c/lamp_common.txt` + `overvolt.txt` |
| `c/star_off.png` · `c/star_on.png` | 592×580, 투명 | 결과 화면 별 받침(148×145 도트 ×4): 리벳 박힌 둥근 쇠 테 + 별 홈. 빈 것은 그을린 빈 홈, 켜진 것은 안에서 빛나는 놋쇠 별. Codex 한 장에 둘을 나란히 그려(A안) 300도트로 맞춘 뒤 나눔. 움직임 `star_earn`(박힘)·`star_shine`(평소). 프롬프트 `prompts/c/lamp_common.txt` + `star.txt` |
| `c/score_tag.png` | 720×208, 투명 | 회로 클리어 점수 이름표(180×52 도트 ×4): 모서리 깎인 쇠 테, 양쪽 리벳, 놋쇠 테두리 안 어두운 유리 창(도트 20~162 × 6~45, 항목·숫자는 코드). 움직임 `tag_pop`·`tag_hot`(`tools/art/events17.py`). 프롬프트 `prompts/c/lamp_common.txt` + `tag.txt`(B안, A안은 가로로 너무 길고 비대칭) |
| `c/clear_banner.png` | 896×356, 투명 | 스테이지 클리어 띠(224×89 도트 ×4): 두꺼운 쇠 테, 네 귀 리벳, 양쪽 표시등, 두 줄 글자가 들어가는 높은 어두운 유리 창(도트 17~206 × 15~72, STAGE 번호·CLEAR는 코드), 놋쇠 테두리. 움직임 `banner_drop`·`banner_hot`(`tools/art/events18.py`). 프롬프트 `prompts/c/lamp_common.txt` + `banner.txt`(두 번째 그림 A안. 첫 그림은 가로로 너무 길어 글자와 맞지 않아 버림) |
| `c/goal_<종류>.png` | 160×160, 투명 | 스테이지 목표 아이콘(40×40 도트 ×4), 종류 `lit`(전구)·`current`(A)·`voltage`(V)·`resistance`(Ω)·`galvo`(0을 가리키는 계기)·`answer`(?)·`waveform`(사인파): 놋쇠 테 둥근 쇠 배지에 놋쇠 기호. 움직임 `goal_idle`·`goal_hold`·`goal_done`(`tools/art/events19.py`). 프롬프트 `prompts/c/goal_common.txt` + `goals.txt`(일곱 개를 한 장에 2벌 그려 1안, 계기 눈금과 기호가 더 또렷함) |
| `c/scope_glass.png` | 624×380, 투명 | 파형 창 화면 유리(156×95 도트 ×4): 어두운 따뜻한 브라운관 유리, 8×6 눈금과 가운데 눈금자, 어두운 둥근 모서리, 반사 한 줄. 눈금은 파형이 돋보이게 30% 눌러 씀. 움직임 `scope_on`, 파형 모습 보기 `scope_demo`(`tools/art/events20.py`). 프롬프트 `prompts/c/lamp_common.txt` + `scope_glass.txt`(2안, 격자가 또렷함) |
| `c/probe_ch1.png`·`c/probe_ch2.png`·`c/probe_com.png` | 180×256, 투명 | 파형 창 프로브(45×64 도트 ×4, D19). **2차 교류 스테이지용 보관(D20), MVP에서는 안 씀**: 약 55° 기울어진 바늘, 왼쪽 아래가 도선에 꽂히는 바늘 끝, 오른쪽 위가 케이블 토막(창까지 선은 코드, 좌우 뒤집어 써도 됨). CH1 노란 손잡이·CH2 쇠빛 흰 손잡이·공통 검은 손잡이. 움직임 `probe_attach`·`probe_live`. 프롬프트 `prompts/c/lamp_common.txt` + `probes.txt`(대각선 둘째 벌 1안, 손잡이 홈과 칼라가 또렷함) |
| `c/rank_1.png`·`c/rank_2.png`·`c/rank_3.png` | 192×192, 투명 | 랭킹 순위 메달(48×48 도트 ×4): 톱니 테의 둥근 판, 리벳 넷, 안쪽 고리, 비워 둔 어두운 가운데(순위 숫자는 코드). 1위 닦은 황동에 전구 노랑 안쪽 고리, 2위 밝은 강철, 3위 어두운 구리. 움직임 `rank_in`(12장, 한 번)·`rank_idle`(16장 반복)(`tools/art/events21.py`). 프롬프트 `prompts/c/goal_common.txt` + `rank_medals.txt`(1안, 톱니가 촘촘하고 가운데가 깨끗함) |
| `c/touch_<종류>.png` | 160×160, 투명 | 모바일 터치 버튼(40×40 도트 ×4, 화면에서는 1도트 = 3 px): 모서리 둥근 쇠판, 비스듬한 테, 리벳 박힌 놋쇠 안쪽 테, 새긴 놋쇠 기호. 종류 `wire`(직각으로 꺾인 도선과 납땜 점, 도선 그리기)·`erase`(지우개)·`rotate`(시계 방향 화살표)·`scope`(사인파 화면, 2-6에서만)·`pause`(멈춤). 움직임 `touch_idle`·`touch_on`(8장 반복)·`touch_press`(6장, 한 번)(`tools/art/events22.py`). 프롬프트 `prompts/c/goal_common.txt` + `touch_buttons.txt`(4장 중 셋째) |
| `c/stage_plate.png` | 704×460, 투명 | 스테이지 선택 판(176×115 도트 ×4): 모서리 리벳 쇠판, 위 가운데 표시등, 가운데 빈 이름 칸(도트 13~161 × 30~74, 번호·제목은 코드), 아래 별 구멍 셋(중심 (52,93)·(87,93)·(121,93)). 표시등·작은 별은 코드(`tools/art/events15.py`). 움직임 `plate_states`·`plate_select`·`plate_unlock`. 프롬프트 `plate.txt`(A안) |
| `c/padlock.png` | 196×256, 투명 | 잠긴 판에 얹는 자물쇠(49×64 도트 ×4). 프롬프트 `padlock.txt`(B안) |
| `c/belt_divider.png` | 40×200, 불투명 | 벨트 구간 이음매(10×50 도트 ×4): 레일 위아래를 잇는 볼트 판 + 가운데 롤러. 벨트는 `conveyor_96` 4타일(192도트)마다 하나, 통 바로 오른쪽과 FEED 앞에도 하나. `tools/art/events13.py`가 코드로 그림 |
| `trash_lamps_96.png` | 292×336, 투명 | 버리기 통(`trash_96` 바탕)의 앞판 두 판·홈을 민판으로 바꾸고 둥근 표시등 3개(11도트, 꺼진 유리)를 단 판. 켜고 끄는 등은 코드(`fxlib.bin_lamp`). 움직임 `trash_count`(3·2·1·0) · `trash_use` · `trash_charging` · `trash_recharge` · `trash_empty`(붉게 거부). `belt_discard`도 이 통을 씀 |
| `gauge_meter.png` | 768×648, 투명 | 왼쪽(D21) 아날로그 계기(192×162 도트 ×4): 각진 쇠 테두리·육각 나사, 크림색 눈금판(눈금 호, 오른쪽 끝 빨간 위험 구간), 아래 빈 숫자 창. 바늘·눈금 숫자·단위 글자·숫자 창 값은 코드. 바늘 축은 눈금판 아래 테두리 뒤(눈금 호 중심 (95, 118.9) 도트, 반지름 86.9, 각도 −149.7°~−30.3°, 바늘은 눈금판 안에서만 보임). 움직임 `gauge_jitter`(떨림 8장)·`gauge_swing`(값 바뀜 14장). 프롬프트 `prompts/c/lamp_common.txt` + `gauge.txt` |
| `c/mini_meter.png` | 376×148, 투명 | 작은 계기(94×37 도트 ×4, 화면 1.5배): 계기 3개째부터 큰 계기 아래에 한 줄에 둘씩 접히는 칸. 쇠판 테·육각 나사, 왼쪽 크림색 아치 다이얼(눈금 17개·빨간 띠는 코드로 다시 그림), 오른쪽 위 이름표 칸, 아래 값 창. 바늘·이름표·값은 코드. 움직임 `mini_in`(12장, 칸이 펼쳐지고 다이얼이 켜지며 바늘이 자리 잡음), `mini_jitter`(8장, 반복), `mini_peg`(12장, 범위 초과로 바늘이 끝에 부딪히고 빨간 띠가 달아오름). `tools/art/events23.py`, 프롬프트 `prompts/c/mini_meter.txt` |
| `c/ink_tube.png` | 92×320, 투명 | 도선 잉크 통(23×80 도트 ×4, 화면 1.5배): 쇠 캡슐, 위에 구리줄 실패와 늘어진 끝, 앞에 빈 유리 창(창 안 20칸은 코드), 아래 황동 발. 움직임 `ink_show`(8장), `ink_draw`(8장, 반복), `ink_empty`(10장, 반복), `ink_refill_fx`(12장, 칸 위에 얹는 덧그림). `tools/art/events24.py`, 프롬프트 `prompts/c/ink_tube.txt` |
| `c/cur_<종류>.png` | 112×112, 투명 | 게임 커서(24도트 그림을 28×28 칸에 ×4, 화면 1.5배 = 42 px, 게임이 직접 그림). 종류: point(화살표), iron(인두: 도선 그리기), erase(지우개), grab(집게: 소자 집기), lamp(정전 손전등). 핫스폿(칸 도트): point (6, 2), iron (4, 25), erase (2, 21), grab (13, 25), lamp (9, 8). 움직임 `cur_point_press`(4장), `cur_iron_hot`(6장, 반복), `cur_erase_rub`(6장, 반복), `cur_grab_close`(5장), `cur_lamp_flicker`(8장, 반복). `tools/art/events25.py`, 프롬프트 `prompts/c/cursors.txt`(손전등은 `prompts/c/cursor_lamp.txt`로 다시 그림) |
| `c/feeder_frame.png`, `c/feeder_die.png`, `c/feeder_flaps.png`, `c/feeder_press.png` | ×4, 투명 | 소자 찍는 기계(공급기, 컨베이어 오른쪽 끝). 게임이 세 장을 겹침: 틀(가로보·기둥·받침·경고등, 168×118도트), 다이(피스톤 막대+다이, 85×20도트), 왼쪽 기둥 앞 고무 날개(23×22도트). 세계 좌표 원점 (1101, 600), 다이 쉬는 자리 (55, 31)·내려찍기 32도트, 날개 (4, 52), 경고등 (148, 2, 15, 12). 벨트는 기둥 뒤로 지남. `feeder_press`는 멈춘 모습(문서용). 움직임(쇳조각 들어옴 → 내려찍기·불티·먼지·번쩍 → 달궈진 소자 식음 → 벨트로 내보냄, 날개 밀림, 경고등 깜빡임)은 코드. `tools/art/events26.py`, 프롬프트 `prompts/c/feeder_press.txt` |
| `c/note_tag.png`, `c/printout.png` | ×4, 투명 | 해설 화면(스펙 §3.7). 값 이름표 `note_tag`(72×52 도트): 쇠판에 놋쇠 테 유리 창(도트 10~60 × 6~19, 값은 코드), 아래 가운데 바늘 끝 (36, 50)이 소자·도선에 닿음. 움직임 `note_pop`(8장, 한 번: 떨어져 바늘이 꽂히고 끝에 불티, 유리 번쩍), `note_idle`(12장 반복: 놋쇠 테를 빛이 한 바퀴), `note_dim`(지난 단계, 어둡게). 전하 구슬 `charge_bead`(13×13 도트, 6장 반복, 개념 카드의 노란 구슬, 코드가 도선을 따라 움직이고 많이 지나갈수록 전류가 큼), 갈림길 빛 고리 `node_pulse`(31×31 도트, 8장, 한 번). 파형 인쇄지 `printout`(320×170 도트): 오른쪽 인쇄 막대에서 종이가 왼쪽으로 나옴(맨 왼쪽이 t = 0), 종이 안쪽 (6, 25)~(313, 145), 눈금 16×8(세로줄 x = 18 + 16k, 가로줄 y = 145 − 15k, 아래 줄이 0 V)은 고르게 다시 찍음. 곡선·목표 띠·표시는 코드. `tools/art/events27.py`, 프롬프트 `prompts/c/note_tag.txt`(2벌째 1번 바늘 다리), `prompts/c/printout.txt`(2안, 세로 그림을 4분의 1 돌림) |
| `c/cap_gauge.png`, `c/rheo_knob.png`, `c/rheo_slider.png`, `c/rheo_thumb.png` | ×4, 투명 | 축전기 충전 표시와 가변저항 조절(스펙 §2.3). 충전 표시판 `cap_gauge`(60×18 도트): 왼쪽 놋쇠 번개, 놋쇠 테 창(11~53 × 4~12) 안에 빈 칸 10개(칸 x = 13 + 4k, 3도트 폭, y 6~10), 코드가 충전량만큼 켬. 가로 축전기는 칸 위 빈자리, 세로는 몸통 오른쪽. 움직임 `cap_gauge_full`(8장 반복, 번개 번쩍·빛이 칸을 훑음), `cap_gauge_warn`(8장 반복, 정격 가까이 테·번개가 붉게), `cap_gauge_drain`(6장, 방전 중 칸 위에 얹는 어두운 물결), 보기용 `cap_gauge_lit`(0~10칸). 가변저항 손잡이 `rheo_knob`(17×21 도트, 구멍 줄 8이 `rheostat` 막대 줄 3에 오게, 손잡이 가운데 x 25(0 Ω)~69(100 Ω)): 코드가 그리던 회색 네모를 대신함. 잡았을 때 `rheo_knob_hold`(6장 반복, 한 도트 들림·테 빛·접점 불티), 움직이는 동안 접점 불티는 기존 `rheo_slide_fx`, 값은 `note_tag`. 모바일 슬라이더 판 `rheo_slider`(200×51 도트, 홈 12~154 × 19~28, 눈금 11개 x = 29, 40, 51, 61, 72, 83, 94, 105, 115, 126, 137 = 엄지 가운데 0~100%, 값 창 158~187 × 14~33)과 엄지 손잡이 `rheo_thumb`(30×24 도트, 가운데 y 23). 움직임 `rheo_slider_open`(8장, 한 번: 아래에서 납작하게 튀어 올라 자리 잡고 손잡이가 떨어져 앉음, 닫을 때 거꾸로), `rheo_thumb_hold`(6장 반복, 놋쇠 손잡이 빛). `tools/art/events28.py`, 프롬프트 `prompts/c/cap_gauge.txt`·`rheo_knob.txt`(각 1벌째 1번)·`rheo_slider.txt`(1안) |
| (움직임만) `switch_arc_1~3`, `v_switch_arc_1~3` | ×4 시트 | 스위치 불꽃(스펙 §2.3a): 전류가 흐르는 중에 열 때 `switch_open_anim` 대신 씀, 전류 크기로 단계를 고름. 셋 다 16장(초당 10장): 닫힘 1장, 레버가 열림 각도의 6·14·24·36·50·66·83·100%로 7장, 열린 채 8장. 아크는 칼날이 물렸던 자리(축에서 닫힌 접점까지의 거리)와 접점 사이. 1: 가는 아크가 3장째에 끊김. 2: 굵은 아크·곁가지, 5장째에 끊기며 불티, 접점이 달았다 식음. 3: 하얀 섬광, 굵게 꿈틀대는 아크가 다 열릴 때까지 붙어 있다 9장째에 끊김, 쇳방울·붉게 단 접점·연기 한 줄. 가로 96×78(위 14도트 여유), 세로 96×96. `tools/art/events29.py`(Codex 그림 없음) |
| `c/pause_box.png`, `c/pause_lever.png`, `c/pause_lever_down.png` | ×4, 투명 | 멈춤 메뉴(주 차단기 상자, 멈춤 = 차단기를 내림). 상자 문 `pause_box`(200×304 도트): 이름판 창 26~143 × 27~55(글자 '멈춤'은 코드), 버튼 자리 20~163 × 66~274(메뉴 버튼 `btn_menu`를 코드가 세로로 놓음: 계속하기·처음부터·설정·스테이지 선택), 빨간 등 가운데 (168, 40) 반지름 7, 오른쪽에 레버 안내 홈. 레버 `pause_lever`(39×84, 축 (19, 64))·`pause_lever_down`(39×83, 축 (19, 18)), 축을 상자의 (180, 153)에 맞춤. 움직임(상자 오른쪽에 레버가 지나갈 40도트 여유, 240×304): `pause_in`(12장, 한 번: 레버가 오른쪽으로 돌아 내려가 쾅, 덜컹·불티, 빨간 등 켜짐), `pause_idle`(16장 반복: 등이 숨 쉬고 이름판에 빛), `pause_out`(9장, 한 번: 레버가 올라가고 등 꺼짐, 작은 불티). 상자가 위에서 떨어지고 빠지는 움직임, 뒤 화면 어둡게 하기는 코드. 화면에서는 1도트 = 2 px(메뉴 버튼과 같은 크기). `tools/art/events30.py`, 프롬프트 `prompts/c/pause_common.txt` + `pause_box.txt`(2벌 중 1벌째) |
| `c/set_panel.png`, `c/set_toggle.png`(+`_on`), `c/set_fader.png`, `c/set_fader_cap.png`, `c/set_key.png`(+`_on`) | ×4, 투명 | 설정 화면(멈춤 상자와 같은 기계의 조작반). `set_panel` 500×327 도트: 이름판 창 100~400 × 28~59, 조작 자리 30~470 × 71~281(글자·부품은 코드가 놓음). `set_toggle` 56×27: 레버 왼쪽 = 끔, 오른쪽 = 켬(홈에 노란 빛). `set_fader` 140×23: 홈 20~119 × 9~12, 음량 0~100이 홈 전체. `set_fader_cap` 17×31, 가운데를 홈에 맞춤. `set_key` 62×35: 언어 키, 눌린 창 8~54 × 10~27. 움직임: `set_panel_idle`(317×48, 16장, 이름판 (92, 20)에 덮는 빛), `set_toggle_turn_on`·`_turn_off`(7장, 한 번)·`set_toggle_glow`(8장 반복, 셋 다 사방 6도트 여유), `set_fader_lit`(8장 반복, 불빛 칸 10개, 코드가 손잡이 왼쪽만 보임), `set_fader_cap_hold`(6장 반복, 사방 3도트 여유), `set_key_press`·`_release`(5장, 한 번)·`set_key_glow`(8장 반복). PC 1도트 = 2 px, 모바일 3 px. `tools/art/events31.py`, 프롬프트 `prompts/c/pause_common.txt` + `set_panel.txt`·`set_parts.txt`(각 2벌 중 1벌째) |
| `c/join_badge.png`, `c/join_press.png`, `c/join_field.png`, `c/join_drum.png`, `c/join_key.png`(+`_on`) | ×4, 투명 | 닉네임·반 코드 입력(출입증 만들기, 스펙 §8.2). 틀은 `set_panel`. `join_badge` 111×171 도트: 전구 메달, 닉네임 띠(가운데 y 115)와 반 이름 띠(가운데 y 143), 글자는 코드(긴 닉네임은 띠 폭 95에 맞춰 줄임). `join_field` 262×51: 닉네임 창. `join_drum` 34×43: 코드 한 글자 창(6~27 × 8~34), 여섯 개를 나란히. `join_key` 40×38: 모바일 코드 자판(0·O·1·I를 뺀 32글자). 움직임: `join_stamp`(150×176, 16장, 한 번. 조작 자리 위 끝에서 시작, 출입증을 (20, 9)에 둠. 5번째 장에 쾅, 그때부터 코드가 글자를 보임: 흰빛 → 노랑 → 빨강 → 검게 새겨짐), `join_badge_light`(6장, 한 번)·`join_badge_glow`(8장 반복), `join_field_on`·`join_drum_on`·`join_drum_ok`(8장 반복, 테에 빛), `join_drum_roll`(5장, 한 번, 글자가 돌아 들어옴), `join_field_err`·`join_drum_err`(8장, 한 번, 좌우 2도트 여유, 붉은 테와 흔들림). `tools/art/events32.py`, 프롬프트 `prompts/c/pause_common.txt` + `join_badge.txt`(2벌 중 1벌째)·`join_parts.txt`(2벌째) |
| `board_power_terminal.png` | 256×256, 투명 | 아케이드 전원 단자(보드 가장자리 소켓) |
| `board_order_port.png` | 256×256, 투명 | 아케이드 주문 단자(목표 부하가 꽂히는 소켓) |

- 2026-12-21 생성(v3 도트, 최종 승인 대기): 로고·메뉴 배경을 Codex로 각 2장 그려 로고는 A안(둥근 쇠판, 번개가 가운데 노드를 꿰뚫고 판이 갈라짐: 48 px로 줄여도 읽힘), 메뉴는 B안(도시 전체가 회로 기판인 원경: 가운데가 비어 제목·버튼 자리가 넉넉함)을 채택. 도트 맞춤은 `tools/art/cfit.py`(로고 64색, 메뉴 96색 + accent), 움직임은 `tools/art/events10.py`(`logo_idle` 16장: 번개 빛 띠·가운데 노드 맥박·양쪽 노드 숨쉬기·틈새 불티 / `menu_loop` 24장, 1배 저장: 회로 길 전류 빛이 지평선 쪽으로 흐름·창 몇 개 꺼졌다 켜짐·경고등 깜빡임).
- 2026-12-21 고침(선생님 의견): ① 로고 번개가 만화 아이콘 같아서 진짜 낙뢰로 다시 그림. 번개만 바꾼 편집 2장(`logo_bolt_edit.txt`)과 새 그림 1장(`logo_c.txt`) 중, 하늘에서 내리꽂는 굵은 줄기가 48 px에서도 읽히는 새 그림을 채택. `logo_idle`은 실제 번개처럼 두 번 번쩍한 뒤 은은히 빛남. ② 메뉴 버튼이 CSS 상자라 화풍과 어긋나서 쇠판 버튼을 새로 그림(2장 중 비율이 맞는 쪽 채택, 48색 + accent). 선택·눌림 상태와 `btn_select`(12장, 표시등 숨쉬기·띠 빛 흐름)·`btn_press`(6장) 움직임은 `events10.py`.
- 2026-12-21 다시 고침(선생님 의견): ① 낙뢰보다 굵은 지그재그가 좋고, 문제는 지그재그의 비례(위는 뭉툭한 쐐기, 아래는 긴 바늘)였음. Codex 편집 3장(`logo_bolt_fix.txt`)도 같은 버릇이 남아서, 번개 윤곽을 직접 다각형으로 그린 기준 그림(위 평평·홈 두 번·끝만 뾰족)을 주고 그 윤곽대로 칠하게 함(`logo_bolt_guide.txt`, 3장 중 판 밖 찌꺼기가 없는 1장 채택). 깜빡임 사이 어두운 장면은 초록 기운이 돌지 않게 호박색으로. ② 버튼 전구가 켜지면 꺼진 유리보다 크게 칠해지던 것을, 꺼진 유리 픽셀만 그대로 칠하도록 고침. 켜짐(8장: 깜빡 붙음 → 꺼짐 → 다시 붙음, 띠가 왼쪽부터 차오름)·꺼짐(6장) 움직임 추가. ③ 글꼴: 금속 질감(띠 나눈 강철색·전구 노랑 충전색, 검은 외곽선) 후보를 보드에서 비교. 추천은 제목 Tektur 900, 한글 Black Han Sans. D13 글꼴 결정을 바꾸는 일이라 고른 뒤 반영.

- 2026-12-21 게임 화면 쇠판 틀(선생님 요청): 화면 칸들이 CSS 상자로 그려지면 버튼 때와 같은 문제가 생겨서, 판 틀과 파형 창 화면 테를 Codex로 각 2장 그려 판은 모서리 꺾쇠·볼트 안, 화면 테는 모서리 나사·고른 리벳 안을 채택. 80도트로 맞춘 뒤(48색 + accent, 푸른 기운은 무채색으로) 모서리 + 리벳 한 간격 + 모서리로 다시 짜서 어떤 크기로 늘려도 리벳이 고르게 되풀이되는 9칸 조각으로 만듦. 화면 테 유리의 격자 찌꺼기는 지우고 코드가 그리게 함. 도구 `tools/art/ui_slices.py`(조각·움직임). 게임에서는 1도트 = 3 px(1920×1080 기준).

- 2026-12-21 게임 화면 고침(선생님 의견): ① 맞춰 보기에서 빠졌던 천장 전등과 어둠을 되살림. 전등은 Codex 2장 중 확정 시안의 갓 모양과 같은 넓고 낮은 면 나뉜 갓을 채택(176 도트, 64색 + accent). 정전용 꺼진 전등, 정전 깜빡임(`lamp_blackout`), 빛줄기 먼지(`lamp_dust`)는 `tools/art/events11.py`. ② 맞춰 보기의 도선이 소자 단자와 어긋났던 것은 소자를 몸통 가운데로 놓았기 때문. 소자는 단자 줄을 칸 가운데(48행·48열)에 맞춰 놓고, 도선은 단자와 같은 5도트 단면으로 그린다(소자마다 단자 줄: 저항 13, 켜진 전구 50, 꺼진 전구 45, 계측기 35, 전지 18, 축전기 12, 가변 저항 17, 닫힌 스위치 19, 열린 스위치 44, 세로 소자는 48열). ③ 버리기 통은 컨베이어 왼쪽 끝, 벨트는 통 쪽으로 흐름. 퓨즈 만료 소자가 버려지는 움직임 `belt_discard`(28장: 붉게 깜빡임 → 작게 펑, 몸통이 탐 → 벨트가 통으로 → 돌며 격자 구멍으로 → 접지 스파크)를 `events11.py`에 추가.

- 2026-12-21 게임 화면 다시 고침(선생님 의견): ① 계측값은 확정 시안(화풍 문서 §8)대로 오른쪽 아날로그 바늘 계기로, 숫자는 계기 아래 숫자 창에 작게. 계기판을 Codex로 2장 그려 눈금 호가 고른 B안 채택(192 도트, 64색 + accent, 테두리의 푸른 기운은 무채색으로), 바늘은 `tools/art/events12.py`. ② 보드를 확정 시안대로 8×5칸, 1도트 = 1.5 px(칸 144 px)로 키움(정수 3배 확대 뒤 절반으로 줄이는 선명한 도트 배율). ③ 벨트는 FEED에서 새 소자가 나올 때만 움직인다. 먼저 와 있던 소자는 통 쪽 멈춤턱에 기대 있고 벨트가 그 밑으로 미끄러진다. 그래서 퓨즈 만료 버림(`belt_discard`)도 벨트가 멈춘 채 소자가 통으로 기울어 떨어지게 고침.

- 2026-12-21 선생님 의견: ① 컨베이어를 구간으로 나눠 특정 구간만 움직이며 배달되게 → `belt_divider` 이음매를 그리고 벨트를 소자 한 자리(4타일)씩 5구간으로 나눔. 새 소자가 지나가는 구간만 돎. ② 남은 버리기 횟수를 에셋으로 → 스펙의 "깔때기 몸체 표시등 3개"를 버리기 통 앞판의 둥근 등 3개로(`trash_lamps_96`), 상태·움직임 5종. 처음 7도트 등은 게임 크기에서 잘 안 보여 11도트로 키움.

- 2026-12-21 과부하 게이지: 화면 위의 임시 막대를 쇠 계기로. Codex 2장 중 칸 10개가 또렷하고 배지판 볼트가 다른 틀과 어울리는 A안. 창 안의 칸 경계는 도트로 줄이면 흐려져 코드로 다시 그림. 게임 화면(1920×1080)에서는 점수 바로 아래, 보드 틀 위(46 px)에 1도트 = 1.5 px. 천장 전등이 위쪽 가운데를 차지해 점수 글자를 조금 줄여 올림.

- 2026-12-21 결과·스테이지 선택 화면: 별 받침·스테이지 판·자물쇠를 Codex로 각 2장 그려 한 장씩 고름. 결과 화면은 플레이 화면을 어둡게 깔고 ui_panel 틀 안에 별 셋(스펙 §3.4 조건, 받은 별은 0.5초 간격으로 박힘), 점수 식 항목별 내역, 단추 셋. 스테이지 선택은 메뉴 배경을 어둡게 깔고 챕터 10판을 지그재그로 두어 도선으로 잇고, 깬 판까지 도선이 빛남. 캔버스 6번 보드(V3f).

- 2026-12-21 선생님 의견: 보스 판 경고 띠가 네모로 둘러져 이름 칸의 깎인 모서리와 어긋남 → 이름 칸 테두리를 따라 4도트 사선 띠로 다시 그림. 스테이지 이름은 나중에 확정(기계적으로 지은 티 나는 이름 금지) → 시안에서 빼고 번호만.

- 2026-12-21 게임 오버(과부하 100%): Codex 그림 없이 코드로 만든 움직임 `overload_blast`(큰 폭발 24장, 320×320 도트, 셀 폭발과 같은 그림법을 크게, 곁 불덩이는 흰 중심 없이 식은 색, 연기는 더 어두운 그을음)와 `ember_fall`(정전 뒤 재와 불티 12장). 화면 순서(연쇄 폭발·섬광·흔들림·정전·실패 결과 판)는 캔버스 6번 보드에 맞춰 봄. 실패 판의 힌트 문구는 나중에 정함.

- 2026-12-21 폭발 불덩이 다시 그림(선생님 피드백 "빨강·주황·노랑 이펙트가 구림, 디테일 올리기"): 색 띠 몇 겹이던 `explode`와 `overload_blast`의 불덩이를 `fxlib.fireball`(겹친 구름 덩이, 덩이마다 빛·그늘, 열 얼룩, 12단 색과 순서 디더, 어두운 테두리, 바깥부터 식으며 위로 오름)로 바꿈. 게임 오버 화면의 재와 불티는 결과 판이 뜬 뒤에도 계속 떨어지게 함.

- 2026-12-21 회로 클리어(아케이드, 스펙 §4): 점수 이름표 `score_tag`(Codex 2장 중 B안)와 움직임 `tag_pop`(작고 하얗게 튀어나와 넘쳤다 자리 잡고, 창이 번쩍, 놋쇠 테를 빛이 한 바퀴)·`tag_hot`(배율 항목, 유리에 빛이 지나감). 구조 등급에 비례하는 덧연출 `clear_grade1~4`(16장, 288 도트): 처음 가는 선 고리로 그렸다가 납작해서, 빛 단계 사이를 디더로 잇는 번짐·열십자 반짝임·두께와 잔광 있는 고리·가지 친 아크로 다시 그림. 화면 순서는 캔버스 6번 보드.
- 2026-12-21 스테이지 클리어: 화면 위 스테이지 클리어 띠 `clear_banner`(Codex 2장 중 A안)와 움직임 `banner_drop`(위에서 떨어져 눌렸다 튐, 유리 번쩍, 표시등 켜짐, 놋쇠 테를 빛이 한 바퀴)·`banner_hot`(표시등 숨 쉼, 유리에 빛이 지나감). 스테이지 모드에서만 쓰고 회로는 지우지 않음. 아케이드 회로 클리어에서는 전원 단자(전지)가 남음(선생님 확인). 글자는 코드, 스테이지 이름은 번호만. 처음 넣은 글자가 띠 유리 창을 넘어서 줄임. 띠가 가로로 너무 길어 글자를 줄여도 맞지 않는다는 지적에 따라, 두 줄 글자에 맞는 비율(약 2.5:1)로 Codex 2장을 다시 그려 A안 채택(쇠 테가 두껍고 표시등이 테 안에 들어감).
- 2026-12-21 클리어 연출 나눔(선생님 결정): 아케이드는 끝없는 모드라 판을 가리는 점수 이름표 대신 빠른 빛·흩어짐·떠오르는 합계로 1.5초 안에 끝내고, 등급별 덧연출 `clear_grade1~4`는 스테이지 클리어로 옮김. 점수 이름표 `score_tag`·`tag_pop`·`tag_hot`은 보류(쓰지 않음).
- 2026-12-21 스테이지 목표 표시: 스펙 §3.2 목표 종류 일곱 가지의 아이콘을 Codex로 한 장에 그려(2벌 중 1안) 잘라 40 도트로 맞춤. 바탕 무늬의 청동 얼룩·긁힘이 기호와 함께 빛나서, 밝은 놋쇠 면과 12점 이상 이어진 덩어리만 기호로 잡음. 달성 빛 고리는 처음 점선처럼 얇아 빛 단계 번짐으로 다시 그림.
- 2026-12-21 파형 창: 화면 유리와 프로브 두 개를 Codex로 각 2장 그려 유리 2안·프로브 1안 채택. 프로브는 처음 48 도트로 맞췄다가 판 위에서 너무 작아 64 도트로 키움. 파형 목표 띠는 처음 너무 작아 넓히고 점선 테를 밝게 함.
- 2026-12-21 파형 창 프로브 고침(D19): 선생님 피드백 "대각선으로 꽂고, 두 지점 사이를 찍으니 기본적으로 도선에 찍는다"에 따라 곧게 선 집게 프로브를 버리고 대각선 바늘 셋(CH1·CH2·공통)을 Codex로 새로 그림(2장 중 1안). 게임 화면에서는 CH2·CH1이 위 도선의 저항 앞뒤, 공통이 아래 도선에 꽂힘. 이어서 손잡이 방향을 자동으로 고르게 함(선생님 피드백 "판을 덜 가리는 쪽은 자동으로 판단"): 소자·다른 프로브·판 밖에 덜 걸리는 쪽, 같으면 판 가운데에서 먼 쪽. 선생님이 "프로브는 교류 스테이지에서 쓴다"고 해서, 교류가 2차인 만큼 프로브도 2차로 미룸(D20). MVP 파형 창은 2-6에서만 프로브 없이 자동 2채널.
- 2026-12-21 랭킹 화면: 그림 에셋은 1~3위 순위 메달만(목록·글자는 코드). Codex 2장 중 1안. 처음 떨어지는 장면이 틀 밖으로 잘리고 1위 불티가 메달 가운데로 들어가 보여, 낙하 거리를 줄이고 불티를 양 발치에서 옆으로 튀게 고침.
- 2026-12-21 스테이지 클리어 덧연출 크게(선생님 의견 "이펙트가 좀 작다"): `clear_grade1~4`를 288 → 480 도트(1.67배)로 다시 그림(`events17.py`의 배율 K). 도트 크기는 그대로 두고 섬광·고리·아크·빛살·티끌의 길이와 굵기를 함께 키움, 티끌 30 → 48개.
- 2026-12-21 모바일 가로 배치: 스펙의 모바일 조작(탭 집기·놓기, 회전 버튼, 지우개 모드, 파형 창 토글)에 맞춰 터치 버튼 다섯 개를 Codex로 그림. 처음 2장은 도선 기호가 지그재그라 저항 기호로 보여서 직각으로 꺾인 도선으로 바꿔 2장 더 그리고 그중 1안을 고름. 켜짐 상태의 기호 안 바둑판 점무늬를 없애고 새김 음영을 살려 고르게 빛나게 고침.
- 2026-12-21 모바일 가로 배치 다시 짬(선생님 의견 "알맹이가 없다"): 판만 작게 있고 양옆이 비어 있던 배치를, PC 화면 부품을 모두 옮겨 다시 짬. 위 띠에 시간·목표·게이지·점수·멈춤, 아래 5구간 벨트와 버리기 깔때기, 양옆 쇠판 콘솔(왼쪽 모드 버튼·잉크 막대, 오른쪽 계기 둘·회전). 장면에 소자를 들고 회전한 뒤 칸에 놓는 흐름을 넣음. 새 그림 에셋 없음.
- 2026-12-21 모바일 버튼 자리(선생님 의견 "자주 쓰는 기능은 오른손 엄지가 닿는 거리에"): 회전·도선·지우개를 오른쪽 아래 엄지 범위로 모으고 회전을 1.3배로 키움. 계기·잉크·파형 창 버튼은 왼쪽으로. 스펙 §7 모바일 줄에 규칙으로 적음.
- 2026-12-21 PC 계기 왼쪽(선생님 의견 "통일감을 주게 컴퓨터 버전도 계기판을 왼쪽에", D21): 게임 화면 합성에서 바늘 계기 둘과 목표·파형 칸을 맞바꿈(판·벨트·전등은 그대로). 이 장면을 바탕으로 쓰는 아케이드 클리어·스테이지 클리어·게임 오버 시트도 다시 합성. 새 그림 에셋 없음. 스펙 §7 배치도와 계측기 줄도 고침.
- 2026-12-21 작은 계기(계기 3개 이상 접힘): Codex로 2장 그려 1안을 고름(다이얼 아치가 커서 작게 줄여도 읽힘). 94도트로 줄이면 눈금이 뭉개져 눈금과 빨간 띠를 지우고, 다이얼에 맞춘 납작한 호를 따라 코드로 다시 그림. 바늘 축은 다이얼 바닥(원래 축은 너무 아래라 끝에서 바늘이 짧게 보였음). 캔버스 8번 보드에 A2·A3를 놓으면 접혀 들어오고 A3이 범위를 넘는 장면.
- 2026-12-21 도선 잉크 통(화풍 문서 §12 미결 항목): Codex로 2장 그려 1안을 고름(창이 넓음). 80도트로 줄이며 사라진 구리줄 끝은 다시 찍고 창 안은 고르게 비움. 캔버스 8번 보드에 도선을 그으며 잉크가 4 → 0, "치직", +5, 한 칸 더 긋고 손을 떼는 장면. 스펙 §1.2(컨베이어 옆 세로 막대)를 바꾸는 제안이었고, 선생님이 커서 옆으로 확정(D22). 스펙 §1.2와 결정 표를 고침.
- 2026-12-21 게임 커서 다섯 종: 시안의 임시 흰 화살표를 대신함. Codex로 다섯 개를 한 장에 2벌 그려 1안을 고르고(화살표 황동 테가 뚜렷, 지우개가 큼) 하나씩 잘라 24도트로 맞춤. 핫스폿은 도구가 그림에서 찾음. 캔버스 8번 보드에 실제 크기(판 위)와 4배 견본.
- 2026-12-21 손전등 커서 다시 그림(선생님: 모양이 별로): 짧고 굵은 몸통에 큰 황동 테 렌즈, 빛줄기 없음. 핫스폿 (9, 8).
- 2026-12-21 소자 찍는 기계: 공급기(FEED) 빈 상자를 프레스로 바꿈(선생님 요청: 공장에서 소자를 찍어내는 느낌). Codex 2벌 중 2안. 파형 창 아래 자리가 좁아 실린더 윗부분을 빼고 다이 가운데를 줄였으며 경고등은 오른쪽 기둥 위로. 게임 화면·클리어·게임 오버 시안 그림에도 들어감.
- 2026-12-22 해설 화면: 값 이름표(Codex 세 가지 다리 × 2벌 중 2벌째 바늘 다리, 유리 반사가 없어 글자 창이 깨끗함)와 파형 인쇄지(2장 중 2안)를 그리고, 전하 구슬·갈림길 빛 고리는 코드로 찍음. 인쇄지는 원래 세로로 늘어진 종이라 시간축이 위아래가 되어 4분의 1 돌렸고, 도트로 줄이며 눈금 간격이 고르지 않아 지우고 16×8로 다시 찍음. 구슬은 처음 9도트가 도선 이음점과 헷갈려 13도트에 어두운 테를 둘러 다시 그림. 시안은 2-1(가지 전류)·2-6(충전, 파형 스냅샷) 두 화면, 캔버스 9번 보드.
- 2026-12-22 축전기 충전 표시·가변저항 손잡이와 모바일 슬라이더: Codex로 손잡이 셋·충전 표시판 셋을 한 장에 각 2벌, 슬라이더 판 2장을 그려 고름. 60도트 표시판은 놋쇠 테를 자동으로 찾지 못해 픽셀 지도에서 읽은 자리로 창을 고정하고 칸 10개를 고르게 다시 찍음. 슬라이더 판은 그려져 있던 엄지 손잡이를 따로 잘라 내고 그 자리를 오른쪽 판으로 메움, 눈금도 고르게 다시 찍음. 손잡이는 처음에 가변저항 끝 기둥과 어둡게 섞여서 조금 밝히고 1도트 어두운 윤곽을 두름. 캔버스 9번 보드 v3.71.
- 2026-12-22 스위치 불꽃: 기존 스위치 그림과 레버 회전에 아크·빛·불티·연기만 도트로 찍어 세 단계로 만듦. 처음엔 아크 끝을 레버에서 축과 가장 먼 점(손잡이 끝)에 붙여 허공에 걸렸음 → 레버 방향을 따라 닫혔을 때 접점까지의 거리로 고침. 캔버스 9번 보드 v3.72.
- 2026-12-22 멈춤 메뉴: 멈춤을 '주 차단기 내림'으로 잡고 Codex로 차단기 상자 문과 레버(올림·내림)를 한 장에 2벌 그림. 1벌째가 이름판과 버튼 자리가 넓고 레버 안내 홈이 또렷해서 고름. 레버가 돌아가는 중간 그림은 올린 레버를 축으로 돌려 만들고, 끝 그림만 Codex의 내린 레버(빛 방향이 맞음). 쾅 걸릴 때 불티가 처음엔 너무 작아 두 군데서 더 크게. 캔버스 9번 보드 v3.73.
- 2026-12-22 설정 화면: 스펙에 흩어진 여섯 항목(언어·음량·모션 줄이기·전류 방향 화살표·색 띠 모드·정전 완화)을 한 조작반에 모음. 음량은 배경음·효과음 둘로 나눔. 색 수를 줄일 때 조작반의 쇠가 누렇게 물들어서, 쇠는 정해 둔 회색 단계로만 찍고 놋쇠·경고 띠만 색을 남김(`events31.py`의 `dots`). 작은 항목 이름은 금속 글자가 뭉개져 단색으로. 캔버스 10번 보드 v3.74(9번은 길이가 차서 새 보드).
- 2026-12-22 닉네임·반 코드 입력: 발전소 출입증을 만드는 화면으로 잡음. Codex 2벌 중 출입증·도장은 1벌째(2벌째는 배경이 흰 얼룩으로 남음), 입력 부품은 코드 창이 긴 2벌째. 오류 테가 처음에 주황으로 보여 과열 빨강으로 고침. 모바일은 휴대폰 자판이 아래 절반을 덮으므로 닉네임 칸을 맨 위에 두고, 반 코드는 게임 자판으로 넣음. 색을 줄이는 `dots`를 `fxlib.py`로 옮겨 함께 씀. 캔버스 10번 보드 v3.75.
- 2026-12-22 모바일 시안의 임시 잉크 막대를 잉크 통 `ink_tube`로 바꿈(D22, 새 그림 없음). 5배는 구리줄 끝이 콘솔 틀 밖으로 나가고 도트가 옆 계기보다 굵어 보여 4배로 정함. 캔버스 8번 보드 v3.76(10번 보드의 모바일 배경에도 반영).

---

## 확인 체크(Claude 검수 기준, 커밋 전)
- [ ] 단자가 좌우 가장자리 세로 중앙에 닿는가(빌드 스크립트가 경고를 띄움)
- [ ] 글자·숫자가 들어가지 않았는가
- [ ] 투명 배경 에셋의 가장자리에 흰 테두리가 남지 않았는가
- [ ] 파랑·시안·보라·마젠타가 없고, 특징 색은 전구 노랑·과열 빨강뿐인가(검사 스크립트가 경고)
- [ ] 반사실·반그래픽 화풍(외곽선, 2~3단 음영)이 다른 에셋과 같은가
- [ ] 상태가 다른 짝(전구·끊어진 전구 등)이 겹쳐 놓았을 때 몸통이 어긋나지 않는가

---

## 생성 기록

### A등급 v2 (2026-12-19) — 15종 통과, `assets/raw/`
- v1(사실적 렌더링 + 시안·마젠타 띠)은 선생님 피드백으로 폐기: "지나치게 사실적", "파랑·보라 계열이 구림" → D16.
- 공통 문구를 위 v2로 바꾸고 15종을 다시 생성(26장 + 시험 3장 + 짝 4장 = 33장). 파랑·보라 계열 픽셀은 33장 모두 0.
- 전지는 기호 없이 **형태로 극성**을 보이게 했다(왼쪽 주름 고리, 오른쪽 돌출 단자). 계측기 문자판은 어두운 회색.
- 짝 에셋(`comp_bulb_broken`, `comp_switch_closed`)은 고른 원본을 참조 이미지로 넣고 바뀌는 부분만 편집시킨 뒤 몸통을 정합했다.
- 후처리(그림은 건드리지 않고 배치만):
  - 소자: 정사각형으로 맞추고, 두 단자가 정확히 세로 중앙에 오도록 위치를 옮기거나 여백을 더한다. 짝은 같은 방식으로. 여백 때문에 단자가 짧아지면 단자 끝에서 6px 안쪽 열을 복제해 늘린다(맨 끝 열은 외곽선이라 검게 늘어남).
  - `board_pcb_tile`: 반 칸 밀어 겹치는 방식으로 상하좌우 이음매 제거.
  - `ui_conveyor_tile`: 벨트 무늬 주기에 맞는 폭으로 2:1을 잘라 이음매 제거. v2 벨트는 방향 없는 빗살 무늬라 좌우 반전이 필요 없다.
  - `cell_blocked`: 칸을 가장자리까지 꽉 채운 평판이라 투명 부분이 없다(의도대로).
  - 저장 크기는 게임 크기의 2배(소자 512, PCB 1024, 컨베이어 512×256). 1배·WebP·아틀라스는 빌드 단계에서.

### A등급 v3 도트 (2026-12-20) — `assets/px/`, D17
- 레퍼런스 보드에서 H(Wesnoth)·F(Shattered PD)·D(Luanti)를 골라 도트로 전환. 프롬프트는 `tools/art/prompts/`(공통 `common.txt` + 에셋별 본문).
- 생성: 후보 2장씩, 짝 상태는 원본을 참조 이미지로 넣어 편집. 가변 저항은 1차에서 가는 권선이 96 도트에서 뭉개져 "굵고 또렷한 12바퀴"로 다시 생성.
- 도트 격자 맞춤(`pixelize.py`): 긴 변 96 도트, 48색, 디더 없음, 4배로 저장.
- 짝 정합: 스위치 닫힘은 열림 그림에 레버 부분만, 꺼진·끊어진 전구는 같은 받침에 유리만 바꿔 합성. 처음엔 켜진 전구의 받침을 공유했더니 꺼진 전구 소켓에 노란 반사가 남아, 꺼진 받침을 기준으로 바꿨다.
- 컨베이어: 벨트 무늬 주기(48 도트)로 잘라 이음매 제거.
- 바닥은 PCB 타일 대신 녹슨 금속판 `floor_r2b`.
- 2026-12-20 가변 저항 다시 그림: `tools/art/prompts/rheostat_v2.txt`로 Codex 3장 생성, 1번 채택(감긴 선이 도자기 통 위에 또렷함). 96 도트로 맞추고 단자를 5도트로 다시 그림 → `assets/px/rheostat_96.png`.
- 2026-12-20 소자 세로 방향: 가로 그림(`assets/px/*_96.png`)을 참고로 `tools/art/prompts/vertical_*.txt`로 Codex 편집 생성. 축전기(첫 장의 끝 십자 무늬는 가로 원본에도 있음)·가변 저항(`v_rheo2`, 미끄럼 막대가 또렷)은 다시 생성해 골랐다. 96 도트로 맞추되 계측기·미지 부품은 하우징이 가로판과 같은 크기가 되게 더 촘촘한 격자(119·108)로 맞춘 뒤 96으로 잘랐다. 단자를 5도트로 다시 그리고 96×96 칸 가운데에 맞춤 → `assets/px/v_*_96.png`.
- 2026-12-20 세로 상태 움직임: 켜진 전구·끊어진 전구 세로판을 `v_bulb_96.png`에서 Codex 편집으로 만들고(`prompts/vertical_bulb_lit.txt`·`vertical_bulb_broken.txt`, 각 2장 중 첫 장), 단자를 다시 그려 `assets/px/v_bulb_lit_96.png`·`v_bulb_broken_96.png`. 움직임 시트 40가지는 `tools/art/vstates.py`가 만든다.
- 2026-12-20 세로 전구 필라멘트: 세로 전구 세 장(`v_bulb`·`v_bulb_lit`·`v_bulb_broken`)의 필라멘트가 서 있던 것을, 전구와 함께 옆으로 눕도록(꼭지가 왼쪽 소켓에서 나오고 고리가 오른쪽을 향함) `prompts/vertical_bulb*_fil.txt`로 Codex 편집해 다시 만듦(각 2장 중 첫 장). 끊어진 전구에 남은 옛 꼭지 자국은 주변 유리색으로 덮음. 끊어짐 스파크 위치도 옆으로 누운 꼭지 끝(75, 47)으로 옮김.
- 2026-12-20 특수 칸: 금지 칸(`prompts/forbidden.txt`, 깨진 철판 + 붉은 X; 두 번째 장은 생성 실패)과 과열 칸 열판(`prompts/hotplate.txt`, 두 장 중 굵은 코일인 첫 장)을 Codex로 새로 그려 96 도트로 맞춤 → `assets/px/forbidden_96.png`·`hotplate_96.png`. 움직임은 `tools/art/events5.py`.
- 2026-12-21 아케이드 판: 보너스 칸(`prompts/bonus.txt`), 전원 단자(`prompts/power_terminal.txt`), 주문 단자(`prompts/order_port.txt`)를 Codex로 각 2장 그려 모두 첫 장 채택(보너스는 모따기가 또렷함, 전원 단자는 전지가 잘 읽힘, 주문 단자는 다른 칸과 색이 맞음). 96 도트로 맞춤 → `assets/px/bonus_96.png`·`power_terminal_96.png`·`order_port_96.png`. 단자 둘은 노란 띠·신호등 테두리가 색 줄이기에서 바래지 않도록 `pixelize.py`에 색 수와 `accent`(진한 노랑·빨강 점 보존) 인자를 더해 64색 + accent로 맞춤. C등급 목록의 `board_power_terminal`·`board_order_port`(256 투명)는 이 도트판으로 대신한다.
- 2026-12-21 측정 단자: 코드 대조에서 그림이 없던 측정 단자(`BoardState.addTerminal`, 네 방향 도선이 붙는 고정 칸)를 `prompts/probe_terminal.txt`로 Codex 2장 그려 첫 장 채택(도선 끝 고리와 톱니 테두리가 또렷함). 96 도트(64색 + accent) → `assets/px/probe_96.png`, 네 도선은 `leads.py`로 48행·48열 공통 단면에 맞춤. 움직임은 `events7.py`.
- 2026-12-21 고정 소자 표시: 스테이지가 놓은 옮길 수 없는 소자(`PlacedPart.fixed`)를 구별하는 모서리 꺾쇠를 `prompts/fixed_clamps.txt`로 Codex 2장 그려 첫 장 채택(네 꺾쇠가 이미지 모서리에 정확히 닿음). 96 도트(48색 + accent) → `assets/px/fixed_96.png`. 가로·세로 소자 여덟 장(가장 큰 계측기·세로 전구 포함)과 겹치는 점이 없음을 확인. 움직임은 `events8.py`.
- 2026-12-21 B등급: 휘트스톤 컷인 1장과 개념 카드 12장을 Codex로 각 1장 그려(1536×1024) 모두 채택. 컷인은 첫 그림에서 검류계가 좌·우 꼭짓점(전원 쪽)과도 가로 막대로 이어져 있어 물리적으로 틀리므로 `prompts/b/cutin_fix.txt`로 편집해 위·아래 꼭짓점에만 잇게 고침(편집 2장 중 한 장은 참조 이미지를 읽지 못해 실패, 나머지 한 장 채택). 도트 맞춤은 96색 + accent.
- 2026-12-21 B등급 고침: ① 컷인의 저항·검류계가 게임 에셋과 달라서, Codex 그림을 버리고 게임 에셋(가로 저항, 세로 검류계, 공통 도선)만으로 다시 조합(`events9.py`; 쓰지 않게 된 컷인 프롬프트 3개는 지움). ② 키르히호프 전류 카드는 아래 가지가 빽빽해야 무게(중력) 느낌과 맞아서, 위 가지 구슬을 덜어 내고 아래 가지에 채움(`tools/art/kirchhoff_dense.py`, 구슬 위 8 : 아래 16, I₁이 아래 가지).
- 2026-12-26 첫 플레이 피드백: 메인 제목 글씨를 Codex로 두 안 2장씩(`prompts/c/title_a·b.txt`) 그려 필라멘트 간판(B안 1번) 채택 → `c/title.png`(240 도트, 배경과 같은 1도트 = 4 px), 움직임 `title_idle`(24장, 글자마다 숨 쉬고 낡은 두 글자가 가끔 깜빡임). 조작 그림용 마우스·장갑 손 `c/in_mouse`·`in_mouse_l`·`in_mouse_r`·`in_hand`(`prompts/c/input_icons.txt`). `tools/art/events34.py`. 메뉴 배경 움직임 `menu_loop`를 32장으로 다시 만듦: 경고등 다섯이 유리·심지·번짐까지 함께 서서히 켜지고 꺼짐, 빛은 도선에만 흐름(전에는 저항 몸통·칩 다리·하늘도 번쩍임), 창문은 진짜 창문만 꺼짐. 공급기 등 `press_lamp`(6단계), 꺼진 천장 전구의 하얀 심 없앰, 해설 단계 등 `step_lamp`. `tools/art/events33.py`.
- 2026-12-26 조작 방법 그림 `how_*`(11종 × PC·터치, 288×192 도트): `tools/art/howto.py`.
- 2026-12-26 보스 방: Codex로 보스마다 2장(`prompts/c/boss_common.txt` + `boss_1·2.txt`)을 그려 모두 첫 장 채택 → `b/boss_1.png`(발전기 괴물), `b/boss_2.png`(저울 계기), 480×270 도트. 움직임 `boss_*_dark`(잠듦)·`wake`(10장, 눈이나 계기부터 켜짐)·`loop`(16장, 경보 빛·번개·열기), 경고 띠 `hazard`. `tools/art/events35.py`.
- 2026-12-26 셋째 피드백: 클리어 고리(`clear_grade2~4`)가 끊어지며 사라질 때 왼쪽 아래가 크게 비어 그림이 잘린 듯 보여, 고리 전체가 고르게 옅어지게 고침(`events17.py`). 깨진 천장 전구 `c/lamp_ceiling_broken.png`, 터짐 `lamp_burst`(22장), 불티 `lamp_spark`(`events33.py`). 플레이 중의 보스 `boss_*_face`·`weak`·`hit`(156×134 도트)와 폭발 `boss_*_die`(24장, `events35.py`).
- 2026-12-26 보스 기계 그림(`boss_1`, `boss_2`와 거기서 만든 움직임 전부)은 선생님이 폐기해 저장소에서 지움. 경고 띠 `hazard`만 남김.
- 2026-12-26 Boss Stage의 도시: 새 그림 없이 `c/bg_menu.png`에서 불 꺼진 도시 `city_dark`와 구역 지도 `city_zone`(6구역)을 만듦. `tools/art/events36.py`.
- 메인 제목 `c/title.png`를 같은 원화에서 480 도트로 다시 뽑음(전에는 240). 화면에서 1도트 = 2 px로, 배경보다 두 배 촘촘하다. `tools/art/events34.py`.
