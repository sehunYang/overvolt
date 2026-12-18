# Steam 레퍼런스 게임 목록 — 비슷한 디자인 컨셉

> 조사일: 2026-12-18 · 방법: Steam 상점 검색 결과 기반(가격·평가는 수시로 바뀌므로 링크에서 확인)
> 목적: OVERVOLT의 **게임 루프, 손맛·연출, 회로 표현**을 다듬을 때 참고할 게임 모음. 에셋·UI를 베끼는 용도가 아니다.

## 한눈에 보기 — OVERVOLT의 자리
| 축 | 가까운 게임 | OVERVOLT가 다른 점 |
|---|---|---|
| 실제 회로 계산 | SHENZHEN I/O, 101 Circuits, Analog Bench | 이들은 차분한 설계 퍼즐. OVERVOLT는 **시간 압박 아케이드** |
| 시간 압박 배치 | Pipe Mania, Mini Metro, Neo-Node | 이들은 회로 물리가 없음. OVERVOLT는 **실제 V = IR** |
| 네온 손맛·연출 | Tetris Effect, Lumines, TETR.IO | 이들은 블록 퍼즐. OVERVOLT는 **회로 완성 = 클리어** |
- 이번 검색 범위에서는 **실제 회로 계산 + 아케이드 시간 압박 + 네온 손맛**을 모두 가진 게임을 찾지 못했다(빈자리로 보임).

---

## A. 회로·전자 퍼즐 — 물리 표현과 계측 UI 참고
| 게임 | 특징 | OVERVOLT가 배울 점 |
|---|---|---|
| [SHENZHEN I/O](https://store.steampowered.com/app/504210/SHENZHEN_IO/) (Zachtronics, 2016) | 마이크로컨트롤러·논리 게이트·LCD로 회로를 만들고 어셈블리로 프로그래밍. 30쪽이 넘는 데이터시트 매뉴얼 | 부품의 "실물감"(데이터시트, 기판), 해답 효율 비교 히스토그램 |
| [Turing Complete](https://store.steampowered.com/app/1444480/Turing_Complete/) (2021, 앞서 해보기) | NAND 게이트 하나에서 CPU까지 단계적으로 쌓아 올림 | **잘게 쪼갠 단계 진행**(스펙의 챕터 구성과 같은 방향) |
| [101 Circuits](https://store.steampowered.com/app/5314720/101_Circuits/) (2026) | 부품을 연결해 **오실로스코프 출력이 목표 신호와 같아지게** 만드는 퍼즐 101개 | 파형 목표 판정(스테이지 2-6 RC), 파형 창 UI |
| [Analog Bench](https://store.steampowered.com/app/5562220) (2026) | 실시간 오실로스코프·멀티미터로 측정값이 목표를 맞추는지 검사 | **아날로그 계측기·측정 기반 목표**(D8 "계측기를 붙여야 값이 보인다") |
| [Circuit Warz](https://store.steampowered.com/app/656620/Circuit_Warz/) (2017) | 시간 압박 속에 회로를 고쳐 레이저 시스템 수리 | 회로 지식 + 시간 압박 결합의 선례 |
| [Chip Builder](https://store.steampowered.com/app/5095670/Chip_Builder/) | 신입 엔지니어 스토리, 진리표로 채점, AND 게이트부터 CPU까지 | 스토리 틀로 학습 진행 감싸기 |
| [Circuits: VLSI](https://store.steampowered.com/app/5481550) | 실리콘 층을 그려 배선→트랜지스터→논리→메모리, 퍼즐 100개 | 2차 트랜지스터 챕터 구성 참고 |
| [Ones and Zeroes](https://store.steampowered.com/app/879600/Ones_and_Zeroes/) (2018) | 논리 회로 샌드박스 + 퍼즐 | 샌드박스 모드 |
| [Prime Mover](https://store.steampowered.com/app/693700/Prime_Mover/) (2018) | 회로 기판을 설계해 논리 문제 풀기 | 기판 미학 |
| [Electric](https://store.steampowered.com/app/1829130/Electric/) | 위에서 보는 시점, 전선을 옮겨 닫힌 회로를 만듦, 타임어택 요소 | **닫힌 회로 + 타임어택**의 가장 가까운 선례 |
| [Electric Road](https://store.steampowered.com/app/3586870/Electric_Road/) | 제한된 예산 안에서 타일로 발전소→공장 송전 | 자원 제한(도선 잉크 D1)과 유사 |

## B. 시간 압박 배치 아케이드 — 게임 루프 참고
| 게임 | 특징 | OVERVOLT가 배울 점 |
|---|---|---|
| [Pipe Mania](https://store.steampowered.com/app/1385320/Pipe_Mania/) (리메이크) | 흐름이 다가오는 동안 격자에 파이프를 깔기 | 고전 "흐름 압박" 루프. **흐름(전류)이 눈에 보이는 압박** |
| [Pipe Dreams](https://store.steampowered.com/app/2327670/Pipe_Dreams/) | 파이프를 회전시켜 연결, 절차적 맵 50단계+ | 회전 조작 감각 |
| [Mini Metro](https://store.steampowered.com/app/287980/Mini_Metro/) (2015) | 도시가 자라는 동안 지하철 노선을 그림 | 절제된 미니멀 UI 속 압박, 점점 늘어나는 요구 |
| [Mini Motorways](https://store.steampowered.com/app/1127500/Mini_Motorways/) (2021) | 도로망을 그려 성장하는 도시를 감당 | **그리는 자원 제한**(도로 타일 = 도선 잉크) |
| [Neo-Node](https://store.steampowered.com/app/4717660) (2026) | 네온 아케이드, 떨어지는 L자 조각으로 2×2 노드 만들기, 연쇄 폭발, 실시간 글로벌 랭킹 | **네온 + 배치 + 압박 + 랭킹**이 가장 비슷한 최신작 |
| [Sushiman](https://store.steampowered.com/app/2173350/Sushiman/) | 컨베이어로 손님에게 접시를 제때 보내기 | **컨베이어 + 시간 압박** 읽기 쉬움 |
| [Ready, Steady, Ship!](https://store.steampowered.com/app/2225610/Ready_Steady_Ship/) | 효율적인 컨베이어 배치로 물건 흐름 유지 | 컨베이어 물성 표현 |

## C. 네온 아케이드 손맛·연출 — 이펙트·음악 반응 참고
| 게임 | 특징 | OVERVOLT가 배울 점 |
|---|---|---|
| [Tetris® Effect: Connected](https://store.steampowered.com/app/1003590/) (2021) | 조작마다 음악·파티클이 반응하는 블록 퍼즐 | **상황 반응형 음악(D6)**, 입력 = 소리 |
| [LUMINES REMASTERED](https://store.steampowered.com/app/851670/LUMINES_REMASTERED/) (2018) | 음악 박자에 맞춰 지워지는 블록, 스킨마다 음악·비주얼 전환 | 박자 동기화된 클리어(회로 클리어 연출) |
| [Rez Infinite](https://store.steampowered.com/app/636450/Rez_Infinite/) (2017) | 사격이 곧 음악이 되는 레일 슈터 | 효과음의 음악화 |
| [Thumper](https://store.steampowered.com/app/356400) (2016) | 강렬한 리듬 액션, 묵직한 타격감 | 폭발·과부하의 "무게감" |
| Geometry Wars 3: Dimensions ([출시 공지](https://store.steampowered.com/oldnews/16265), 2015) | 네온 벡터 아케이드 슈터 | 네온 파티클·격자 왜곡 |
| [NEON HEX](https://store.steampowered.com/app/4226480) (출시 예정) | 육각 격자 퍼즐, 신스웨이브, 스코어 어택 콤보 | 신스웨이브 콤보 UI |

## D. 공장·컨베이어 자동화 — 컨베이어 물성 참고
| 게임 | 특징 | OVERVOLT가 배울 점 |
|---|---|---|
| [shapez](https://store.steampowered.com/app/1318690/shapez/) | 무한 확장 자동화 공장 | 벨트 위 물건 흐름의 가독성 |
| [Factorybelts 2](https://store.steampowered.com/app/755530/Factorybelts_2/) | 벨트 배치 퍼즐 | 벨트 방향·속도 표현 |

## 참고: TETR.IO
- 우리 이펙트 레퍼런스인 TETR.IO는 **Steam에 없다.** 웹과 데스크톱(Windows·Linux·macOS) 클라이언트로 배포된다([TETR.IO 위키](https://tetris.wiki/TETR.IO)).

---

## 다음에 하면 좋은 것
1. 가장 가까운 5개(Neo-Node, Electric, 101 Circuits, Analog Bench, Tetris Effect)의 **상점 영상**을 보고 "가져올 감각 / 피할 것"을 한 줄씩 정리.
2. Steam 태그 조합(`Arcade` + `Puzzle` + `Electronics`, `Score Attack`)으로 추가 탐색.
