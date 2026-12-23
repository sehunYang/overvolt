/**
 * 화면 문구. 확정 원문은 선생님이 교정한 해설 문구 문서다(말투 D30, 용어 D31).
 * 화면을 만들면서 그 화면의 문구를 옮긴다.
 */
export const ko = {
  menu: { start: '시작', arcade: '아케이드', settings: '설정' },
  back: '뒤로',
  soon: '준비 중',
  select: {
    chapter: (n: number) => `챕터 ${n}`,
    chapterNames: ['직류 기초', '휘트스톤 브리지'],
    keys: '← → 고르기 · Enter 시작 · Esc 뒤로',
    locked: '잠김',
  },
  /** 개념 카드 아래의 조작 안내. 새 조작이 나오는 스테이지에만 둔다. confirm: 놓기 전에 확인하는 설정 */
  how: (confirm: boolean): Record<string, string[] | undefined> => ({
    '1-1': ['판 위를 끌면 도선이 그려집니다.', '오른쪽 버튼으로 끌면 지워집니다.'],
    '1-2': [
      confirm
        ? '벨트의 부품을 판에 끌어다 놓고, 깜빡일 때 다시 누르세요.'
        : '벨트의 부품을 눌러 집고, 놓을 칸을 누르세요.',
      '놓은 스위치를 누르면 여닫습니다.',
      '놓은 부품을 꾹 누르면 옮기거나 돌릴 수 있습니다.',
    ],
    '1-3': [
      'R을 누르면 벨트의 부품까지 함께 돌아갑니다.',
      '쓰지 않을 부품은 퓨즈가 다 타기 전에 왼쪽 통에 버리세요.',
    ],
    '2-4': ['가변저항에 커서를 올리고 휠을 돌리거나, 눌러서 조절합니다.'],
    '2-5': ['바늘이 0이 되면 Rx의 값을 고를 수 있습니다. 틀리면 게이지가 오릅니다.'],
    '2-6': ['축전기를 누르면 방전됩니다. 저항을 바꾼 뒤 처음부터 다시 잴 수 있습니다.'],
  }),
  /** 휴대폰의 조작 안내 */
  howTouch: (confirm: boolean): Record<string, string[] | undefined> => ({
    '1-1': ['판 위를 손가락으로 끌면 도선이 그려집니다.', '지우개를 켜고 끌면 지워집니다.'],
    '1-2': [
      confirm
        ? '벨트의 부품을 판에 끌어다 놓고, 깜빡일 때 다시 누르세요.'
        : '벨트의 부품을 눌러 집고, 놓을 칸을 누르세요.',
      '놓은 스위치를 누르면 여닫습니다.',
      '놓은 부품을 꾹 누르면 옮기거나 돌릴 수 있습니다.',
    ],
    '1-3': [
      '회전 버튼을 누르면 벨트의 부품까지 함께 돌아갑니다.',
      '쓰지 않을 부품은 퓨즈가 다 타기 전에 왼쪽 통에 버리세요.',
    ],
    '2-4': ['가변저항을 누르면 값을 조절하는 손잡이가 나옵니다.'],
    '2-5': ['바늘이 0이 되면 Rx의 값을 고를 수 있습니다. 틀리면 게이지가 오릅니다.'],
    '2-6': ['축전기를 누르면 방전됩니다. 저항을 바꾼 뒤 처음부터 다시 잴 수 있습니다.'],
  }),
  howTouchDefault: [
    '놓은 부품을 꾹 누르면 옮기거나 돌릴 수 있습니다.',
    '쓰지 않을 부품은 왼쪽 통에 버리세요.',
  ],
  /** 휴대폰의 터치 버튼 */
  touch: {
    wire: '도선',
    erase: '지우개',
    rotate: { h: '회전: 가로', v: '회전: 세로' },
    pause: '멈춤',
    ink: '잉크',
    hint: {
      wire: '판 위를 끌면 도선을 그립니다.',
      erase: '끌면 도선을 지우고, 부품을 누르면 버립니다.',
      confirm: '깜빡이는 부품을 다시 누르면 놓입니다.',
    },
  },
  wheatstone: 'WHEATSTONE BALANCED',
  /** 2-5의 보기 */
  answer: { ask: '숨은 저항 Rx는?', wait: '바늘이 0이 되면 고를 수 있습니다' },
  /** 2-6의 파형 창 */
  scope: {
    cap: '축전기',
    supply: '전원 쪽',
    idle: '스위치를 닫으면 파형을 그립니다.',
    hit: '파형이 띠를 지났습니다.',
    miss: '띠를 벗어났습니다. 축전기를 눌러 방전하고 저항을 바꿔 보세요.',
  },
  phone: {
    immerse: '몰입감 있는 플레이를 위해\n전체 화면으로 즐겨 주세요.',
    turn: '휴대폰을 가로로 돌리면 이어집니다.',
    fullscreen: '전체 화면',
    leaveFullscreen: '전체 화면 끄기',
  },
  settings: {
    title: '설정',
    language: '언어',
    music: '배경음',
    sfx: '효과음',
    confirm: { name: '놓기 전에 확인', hint: '한 번 더 눌러야 놓임' },
    reduceMotion: { name: '모션 줄이기', hint: '화면 흔들림을 끔' },
    arrows: { name: '전류 방향 화살표', hint: '도선에 전류 방향을 표시' },
    bands: { name: '색 띠 모드', hint: '저항값 숫자를 숨김' },
    softDark: { name: '정전 완화', hint: '정전 때 조금 밝게' },
  },
  debrief: {
    title: '해설',
    example: '예시 회로',
    tap: '화면을 누르면 다음 단계',
    work: '계산',
    wave: '축전기 전압',
    restart: '처음부터',
    next: '다음 스테이지',
  },
  goal: {
    title: '목표',
    /** who: 전구 이름표나 개수("A", "2개"). 하나뿐이면 비운다. */
    lit: (who: string, min: number, max: number) =>
      `전구 ${who ? `${who} ` : ''}밝기 ${Math.round(min * 100)}~${Math.round(max * 100)}%`,
    switch: '스위치로 전구를 껐다 켜기',
    now: (v: string) => `지금 ${v}`,
    open: '끊김',
    current: (v: string) => `전류 ${v}`,
    voltage: (v: string) => `전압 ${v}`,
    resistance: (a: string, b: string, v: string) => `${a}-${b} 사이 ${v}`,
    bridge: '검류계로 다리 완성하기',
    galvanometer_zero: '검류계 0',
    /** 같은 종류의 목표가 둘일 때 계기 이름을 앞에 붙인다 */
    named: (id: string, text: string) => `${id} ${text}`,
    needle: '바늘 0',
    answer: '숨은 저항 맞히기',
    waveform: (t: number, v: string) => `충전 ${t}초 뒤 ${v}`,
  },
  play: {
    start: '시작',
    /** 벨트에 소자가 오지 않는 스테이지(1-1) */
    wiresOnly: '부품 없이 도선만 쓰는 스테이지입니다. 판 위를 끌어 전지와 전구를 연결하세요.',
  },
  arcade: {
    title: '아케이드',
    best: '최고 기록',
    noBest: '아직 기록이 없습니다.',
    bestLine: (score: string, level: number) => `${score}점 · 레벨 ${level}`,
    /** 시작 전 안내 */
    rules: [
      '판에 꽂힌 전원 단자로 회로를 만들어 주문을 해결하세요. 해결한 회로는 사라지고 점수가 됩니다.',
      '무엇이든 한 번 터지면 끝납니다. 퓨즈 만료, 타 버린 저항과 전구, 전지 단락이 모두 같습니다.',
      '버리기, 놓은 부품 돌리기와 옮기기는 합쳐서 세 번까지 할 수 있습니다. 8초마다 한 번씩 돌아옵니다.',
      '20초 안에 다음 주문을 해결하면 콤보가 쌓입니다. 복잡한 회로일수록 점수가 큽니다.',
    ],
    orders: '주문',
    waiting: '다음 주문을 기다리는 중',
    lit: (min: number) => `전구 밝기 ${Math.round(min * 100)}% 이상`,
    voltage: (id: string, v: string) => `${id} 전압 ${v}`,
    balance: (id: string) => `${id} 휘트스톤 평형`,
    level: (n: number) => `LEVEL ${n}`,
    lv: (n: number) => `LV ${n}`,
    quick: 'QUICK +10',
    missed: '놓침',
    /** 처음 나올 때 한 번 알린다 */
    notes: {
      bonus: '금색 칸에 전류를 흘려 클리어하면 +150',
      forbidden: '깨진 칸에는 잠시 아무것도 놓을 수 없습니다.',
      hot: '열판 위 저항은 두 배로 뜨거워집니다. 전류를 줄이거나 옮기세요.',
      blackout: '정전! 켜진 전구와 손전등 둘레만 보입니다.',
      dead: '전지가 다 닳았습니다. 5초 뒤 다른 자리에 생깁니다.',
      slots: '세 번을 다 썼습니다. 표시등이 다시 켜질 때까지 기다리세요.',
    },
    newBest: '새 최고 기록!',
    result: {
      level: '레벨',
      time: '버틴 시간',
      clears: '해결한 주문',
      combo: '최고 콤보',
      biggest: '가장 큰 클리어',
      score: '점수',
      count: (n: number) => `${n}번`,
    },
    menu: '메인 메뉴',
    trial: '검토용 시작이라 기록하지 않습니다.',
  },
  pause: {
    title: '멈춤',
    resume: '계속하기',
    restart: '처음부터',
    settings: '설정',
    stages: '스테이지 선택',
  },
  result: {
    stage: (id: string) => `스테이지 ${id}`,
    clear: '클리어',
    inTime: (t: number, par: number) => `제한 시간 안 · ${t}초 / ${par}초`,
    gauge: '게이지 30% 이하 · 폭발 0회',
    gaugeNow: (g: number) => `(게이지 ${g}%)`,
    objectives: (n: number) => `목표 ${n}개`,
    time: (s: number) => `남은 시간 ${s}초 × 20`,
    gaugeScore: (g: number) => `게이지 ${g}%`,
    parts: (n: number) => `부품 ${n}개 이하`,
    special: '휘트스톤 평형',
    discards: (n: number) => `버리기 ${n}번 × 50`,
    total: '합계',
    again: '다시',
    debrief: '해설',
    next: '다음',
  },
  over: {
    fuse: '퓨즈 만료 폭발',
    burnout: '소자 소손',
    short: '전지 단락',
    answer: '3지선다 오답',
    discards: '버린 소자',
    times: (n: number) => `${n}번`,
    hint: {
      fuse: '놓을 곳이 없는 소자는 터지기 전에 버리세요.',
      burnout: '저항에 걸린 전력이 너무 컸습니다. 더 큰 저항을 쓰거나 전류를 나눠 보세요.',
      bulb: '전구에 걸린 전압이 너무 컸습니다. 저항을 한 줄로 연결해 보세요.',
      short: '전지의 두 극이 저항 없이 이어졌습니다. 사이에 소자가 있는지 확인하세요.',
      answer: '바늘이 0일 때 저항의 비를 먼저 계산해 보세요.',
    },
  },
  error: '게임을 불러오지 못했습니다. 새로 고침해 주세요.',
};
