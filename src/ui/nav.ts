type Dir = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';
const STEP: Record<Dir, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

const usable = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>('button:enabled, input:enabled')].filter(
    (e) => e.offsetParent !== null,
  );

/**
 * 화살표로 버튼을 옮겨 다니고 Esc로 나간다(Enter는 브라우저가 누른다).
 * root가 화면에서 사라지면 스스로 멈춘다. top이면 아래에 깔린 화면으로 키를 넘기지 않는다.
 */
export function keyNav(root: HTMLElement, onEsc?: () => void, top = false): void {
  const abort = new AbortController();
  window.addEventListener(
    'keydown',
    (e) => {
      if (!root.isConnected) {
        abort.abort();
        return;
      }
      // F(전체 화면)는 어느 화면에서나 듣는다.
      if (top && e.code !== 'KeyF') e.stopImmediatePropagation();
      if (e.code === 'Escape' && onEsc) {
        if (!e.repeat) onEsc();
        return;
      }
      const step = STEP[e.code as Dir];
      if (!step) return;
      const now = document.activeElement as HTMLElement | null;
      // 음량 손잡이는 좌우 화살표를 직접 쓴다.
      if (now instanceof HTMLInputElement && step[0]) return;
      e.preventDefault();
      const all = usable(root);
      if (!now || !all.includes(now)) {
        all[0]?.focus();
        return;
      }
      const from = now.getBoundingClientRect();
      const cx = from.x + from.width / 2;
      const cy = from.y + from.height / 2;
      let best: HTMLElement | null = null;
      let score = Infinity;
      for (const el of all) {
        if (el === now) continue;
        const r = el.getBoundingClientRect();
        const dx = r.x + r.width / 2 - cx;
        const dy = r.y + r.height / 2 - cy;
        const ahead = dx * step[0] + dy * step[1];
        const aside = Math.abs(dx * step[1]) + Math.abs(dy * step[0]);
        if (ahead < 4) continue;
        if (ahead + aside * 3 < score) {
          score = ahead + aside * 3;
          best = el;
        }
      }
      best?.focus();
    },
    { signal: abort.signal, capture: top },
  );
}
