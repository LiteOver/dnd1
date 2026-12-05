// Звук часов целиком синтезируется в браузере: гул синтезатора, щелчки хода, тяжёлый удар и колокол.
// Громкость и галочка «Звук у меня» общие с вспышкой (те же ключи в localStorage).
import { CLOCK_FADE_IN_MS, clockMoveMs, clockTotalMs, clockTickTimes, normHour } from "./clock.js";

const SOUND_ON_KEY = "com.fire-extension/sound-on";
const VOLUME_KEY = "com.fire-extension/volume";

function enabled() {
  try { return localStorage.getItem(SOUND_ON_KEY) !== "0"; } catch (_) { return true; }
}
function volume() {
  try {
    const v = parseFloat(localStorage.getItem(VOLUME_KEY));
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5;
  } catch (_) { return 0.5; }
}

function noiseBuffer(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function impulse(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return buf;
}

// Возвращает null, если звук выключен, тихий или заблокирован браузером.
export async function createClockSound(opts = {}) {
  if (!enabled() || volume() <= 0) return null;

  // Можно передать уже включённый общий движок (opts.ctx), тогда свой не создаём.
  let ctx = opts.ctx || null;
  const ownCtx = !ctx;
  if (ownCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // Если автозапуск заблокирован, resume() не отвечает вообще (ни да, ни нет),
    // поэтому ждём не дольше 0,3 с и идём дальше без звука.
    if (ctx.state === "suspended") {
      try { await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]); } catch (_) {}
    }
  }
  if (ctx.state !== "running") {
    console.warn("звук часов заблокирован браузером");
    if (ownCtx) { try { ctx.close(); } catch (_) {} }
    return null;
  }

  const master = ctx.createGain();
  master.gain.value = volume() * 0.9;
  master.connect(ctx.destination);

  const rev = ctx.createConvolver();
  rev.buffer = impulse(ctx, 2.4);
  const revGain = ctx.createGain();
  revGain.gain.value = 0.35;
  rev.connect(revGain).connect(master);

  const bus = ctx.createGain();
  bus.connect(master);
  bus.connect(rev);

  const noise = noiseBuffer(ctx, 0.6);
  let stopped = false;

  function drone(dur, t) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 1.2);
    g.gain.setValueAtTime(0.32, Math.max(t + 1.3, t + dur - 1.4));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 6;
    lp.frequency.setValueAtTime(110, t);
    lp.frequency.exponentialRampToValueAtTime(700, t + dur * 0.6);
    lp.frequency.exponentialRampToValueAtTime(180, t + dur);

    for (const [type, f, gain] of [["sawtooth", 55, 0.5], ["sawtooth", 55.5, 0.5], ["sine", 27.5, 0.8]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const og = ctx.createGain();
      og.gain.value = gain;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(t + dur + 0.1);
    }
    lp.connect(g).connect(bus);
  }

  // Щелчок хода: шумовой «тик» и короткий глухой стук. Чем дальше, тем выше тон.
  function tick(i, t) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1700 + i * 120;
    bp.Q.value = 9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(bp).connect(g).connect(bus);
    src.start(t);
    src.stop(t + 0.06);

    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.06);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.35, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(og).connect(bus);
    o.start(t);
    o.stop(t + 0.09);
  }

  // Остановка: тяжёлый удар и низкий колокольный звон.
  function land(t) {
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(62, t);
    o.frequency.exponentialRampToValueAtTime(32, t + 0.8);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.9, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    o.connect(og).connect(bus);
    o.start(t);
    o.stop(t + 1.1);

    const src = ctx.createBufferSource();
    src.buffer = noise;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 400;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.5, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    src.connect(lp).connect(ng).connect(bus);
    src.start(t);
    src.stop(t + 0.5);

    const base = 146.8;
    [[1, 0.30], [2.01, 0.18], [2.76, 0.14], [4.07, 0.08], [5.4, 0.05]].forEach(([ratio, amp]) => {
      const bo = ctx.createOscillator();
      bo.type = "sine";
      bo.frequency.value = base * ratio;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(amp, t);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
      bo.connect(bg).connect(bus);
      bo.start(t);
      bo.stop(t + 3.3);
    });
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    try {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0.0001, t + 0.3);
    } catch (_) {}
    setTimeout(() => {
      try { master.disconnect(); } catch (_) {}
      if (ownCtx) { try { ctx.close(); } catch (_) {} }
    }, 600);
  }

  // Весь звук ставится в расписание сразу: гул, щелчки на каждом часе, удар на остановке.
  function timeline(hourRaw, delaySec = 0) {
    const hour = normHour(hourRaw);
    const base = ctx.currentTime + delaySec;
    const total = clockTotalMs(hour);
    drone(total / 1000, base);
    clockTickTimes(hour).forEach((ms, idx) => tick(idx + 1, base + ms / 1000));
    land(base + (CLOCK_FADE_IN_MS + clockMoveMs(hour)) / 1000);
    setTimeout(stop, delaySec * 1000 + total + 300);
  }

  return { timeline, stop };
}
