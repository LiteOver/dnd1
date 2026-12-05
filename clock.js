// Без SDK: этот файл подключается и в окне часов, и в фоновой странице.
export const CLOCK_CHANNEL = "com.fire-extension/clock";
export const CLOCK_DONE_CHANNEL = "com.fire-extension/clock-done";
export const CLOCK_ACCEPT_KEY = "com.fire-extension/accept-clock";
export const CLOCK_MODAL_ID = "com.fire-extension/clock-modal";
// Если панель ведущего сама играет звук (там есть клик, значит браузер разрешает), окно часов молчит.
export const CLOCK_LOCAL_SOUND_KEY = "com.fire-extension/clock-sound-local";

export const CLOCK_FADE_IN_MS = 900;    // часы проявляются
export const CLOCK_SETTLE_MS = 700;     // стрелка дрожит после остановки
export const CLOCK_HOLD_MS = 1800;      // держим результат
export const CLOCK_FADE_OUT_MS = 900;   // часы гаснут

export const normHour = (h) => {
  const n = Math.round(Number(h));
  return Number.isFinite(n) ? Math.min(12, Math.max(1, n)) : 12;
};
// Чем дальше час, тем дольше «перемотка» времени.
export const clockMoveMs = (hour) => 1300 + hour * 230;
export const clockTotalMs = (hour) =>
  CLOCK_FADE_IN_MS + clockMoveMs(hour) + CLOCK_SETTLE_MS + CLOCK_HOLD_MS + CLOCK_FADE_OUT_MS;

// Когда часовая стрелка проходит каждый час (в мс от начала), по тому же сглаживанию, что и анимация.
const invEase = (s) => s < 0.5 ? Math.cbrt(s / 4) : 1 - Math.cbrt(2 * (1 - s)) / 2;
export function clockTickTimes(hour) {
  const move = clockMoveMs(hour);
  const out = [];
  for (let k = 1; k <= hour; k++) out.push(CLOCK_FADE_IN_MS + invEase(k / hour) * move);
  return out;
}
