import { readStore, writeStore } from './settings';

export interface Best {
  stars: number;
  score: number;
}

const KEY = 'overvolt.progress';

/** 저장된 값에서 쓸 수 있는 기록만 고른다. */
export function parseProgress(raw: unknown): Map<string, Best> {
  const out = new Map<string, Best>();
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [id, v] of Object.entries(raw)) {
    if (typeof v !== 'object' || v === null) continue;
    const { stars, score } = v as Record<string, unknown>;
    if (typeof stars !== 'number' || typeof score !== 'number') continue;
    if (stars >= 1 && stars <= 3 && Number.isFinite(score)) {
      out.set(id, { stars: Math.floor(stars), score });
    }
  }
  return out;
}

/** 앞 스테이지를 깨면 다음이 열린다. 이미 깬 스테이지는 늘 열려 있다. */
export function isOpen(ids: readonly string[], id: string, best: ReadonlyMap<string, Best>) {
  const i = ids.indexOf(id);
  return i === 0 || best.has(id) || (i > 0 && best.has(ids[i - 1]!));
}

export const progress = parseProgress(readStore(KEY));

export interface ArcadeBest {
  score: number;
  level: number;
}

const ARCADE_KEY = 'overvolt.arcade';

export function parseArcade(raw: unknown): ArcadeBest | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { score, level } = raw as Record<string, unknown>;
  if (typeof score !== 'number' || typeof level !== 'number') return null;
  return Number.isFinite(score) && score > 0 && level >= 1 ? { score, level } : null;
}

let best = parseArcade(readStore(ARCADE_KEY));
export const arcadeBest = (): ArcadeBest | null => best;

/** 이 기기의 최고 기록이면 남기고 true */
export function recordArcade(score: number, level: number): boolean {
  if (score <= (best?.score ?? 0)) return false;
  best = { score, level };
  writeStore(ARCADE_KEY, best);
  return true;
}

/** 별과 점수는 따로 가장 좋은 값을 남긴다. */
export function record(id: string, stars: number, score: number): void {
  const old = progress.get(id);
  progress.set(id, {
    stars: Math.max(stars, old?.stars ?? 0),
    score: Math.max(score, old?.score ?? score),
  });
  writeStore(KEY, Object.fromEntries(progress));
}
