// 임시 진입점. 화면(렌더링·UI)은 스타일 가이드 최종 승인 뒤에 만든다.
const app = document.querySelector<HTMLDivElement>('#app');
if (app) app.textContent = 'OVERVOLT — 엔진 개발 중';
