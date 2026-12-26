/** 휴대폰·태블릿 구별과 전체 화면 */

/** 테스트는 브라우저 밖에서 돈다 */
const web = typeof window !== 'undefined';
const query = web ? new URLSearchParams(location.search).get('mobile') : null;

/** 손가락이 주된 입력인 기기. 주소에 ?mobile=1이면 PC에서도 휴대폰 배치로 본다(검토용). */
export const phone: boolean =
  query !== null
    ? query !== '0'
    : web &&
      (matchMedia('(pointer: coarse)').matches ||
        (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)));

/** 주소를 바꿀 때 지켜야 하는 ?mobile 값 */
export const phoneQuery = query === null ? '' : `mobile=${query}`;

export const canFullscreen = (): boolean => document.fullscreenEnabled === true;
export const isFullscreen = (): boolean => document.fullscreenElement !== null;

/** 전체 화면을 손으로 끈 뒤에는 저절로 다시 켜지 않는다 */
let wanted = true;

/** 전체 화면으로 바꾸고 가로로 고정한다. 손가락으로 누른 순간에만 된다. */
export async function enterFullscreen(): Promise<void> {
  if (!canFullscreen()) return;
  wanted = true;
  try {
    if (!isFullscreen()) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
    // 전체 화면에서도 Esc가 멈춤으로 듣게 한다(지원하는 브라우저만). 나갈 때는 F나 Esc를 길게
    const kb = (navigator as { keyboard?: { lock?: (k: string[]) => Promise<void> } }).keyboard;
    void kb?.lock?.(['Escape']).catch(() => undefined);
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o.lock?.('landscape');
  } catch {
    // 거절하거나 지원하지 않는 브라우저는 그대로 둔다.
  }
}

/** 게임을 시작할 때: 휴대폰이면 전체 화면으로 */
export function startFullscreen(): void {
  if (phone && wanted && !isFullscreen()) void enterFullscreen();
}

export function toggleFullscreen(): void {
  if (!isFullscreen()) void enterFullscreen();
  else {
    wanted = false;
    void document.exitFullscreen().catch(() => undefined);
  }
}
