import { phone } from './device';

/** 설정과 진행 기록(spec 8.1). 저장을 막은 브라우저에서도 게임은 된다. */
export interface Settings {
  /** 0..100, 10 단위. 소리는 개발 마지막에 넣는다(D25). */
  music: number;
  sfx: number;
  reduceMotion: boolean;
  arrows: boolean;
  bands: boolean;
  softDark: boolean;
  /** 놓은 소자가 깜빡이고, 한 번 더 눌러야 놓인다(D34) */
  confirm: boolean;
}

const KEY = 'overvolt.settings';

export function readStore(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function writeStore(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 시크릿 창 등에서 저장이 막히면 이번 접속 동안만 기억한다.
  }
}

function load(): Settings {
  const calm =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const s: Settings = {
    music: 80,
    sfx: 100,
    reduceMotion: calm,
    arrows: false,
    bands: false,
    softDark: false,
    confirm: phone,
  };
  const saved = readStore(KEY);
  if (typeof saved !== 'object' || saved === null) return s;
  const o = saved as Record<string, unknown>;
  for (const k of ['reduceMotion', 'arrows', 'bands', 'softDark', 'confirm'] as const) {
    if (typeof o[k] === 'boolean') s[k] = o[k];
  }
  for (const k of ['music', 'sfx'] as const) {
    const v = o[k];
    if (typeof v === 'number' && v >= 0 && v <= 100) s[k] = v;
  }
  return s;
}

/** 지금 설정. 바꾸면 바로 적용된다(화면이 매 프레임 읽는다). */
export const settings: Settings = load();

export function change<K extends keyof Settings>(key: K, value: Settings[K]): void {
  settings[key] = value;
  writeStore(KEY, settings);
}
