import { SOUNDS, DEFAULT_SOUND, SOUND_MS, SOUND_ON_KEY, VOLUME_KEY } from "./flash.js";

export function soundEnabled() {
  try { return localStorage.getItem(SOUND_ON_KEY) !== "0"; } catch (_) { return true; }
}
export function getVolume() {
  try {
    const v = parseFloat(localStorage.getItem(VOLUME_KEY));
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5;
  } catch (_) { return 0.5; }
}
export function saveSoundEnabled(on) {
  try { localStorage.setItem(SOUND_ON_KEY, on ? "1" : "0"); } catch (_) {}
}
export function saveVolume(v) {
  try { localStorage.setItem(VOLUME_KEY, String(v)); } catch (_) {}
}

const AC = window.AudioContext || window.webkitAudioContext;
let ctx = null;
const buffers = {};

export function getCtx() {
  if (!ctx && AC) ctx = new AC();
  return ctx;
}

// Загружает и раскодирует файл заранее, чтобы звук стартовал без задержки.
export async function preload(id) {
  if (buffers[id]) return buffers[id];
  const def = SOUNDS[id];
  const c = getCtx();
  if (!def || !c) return null;
  const url = new URL(def.file, import.meta.url);
  const res = await fetch(url);
  if (!res.ok) throw new Error("не найден файл " + def.file + " (" + res.status + ")");
  const data = await res.arrayBuffer();
  buffers[id] = await c.decodeAudioData(data);
  return buffers[id];
}

export async function preloadAll() {
  for (const id of Object.keys(SOUNDS)) {
    try { await preload(id); } catch (e) { console.warn("sound preload failed", id, e); }
  }
}

// force = true для кнопки «Проверить звук» (играет, даже если звук выключен галочкой).
export async function playSound(id, { force = false } = {}) {
  if (!force && !soundEnabled()) return "off";
  const vol = getVolume();
  if (vol <= 0) return "muted";
  const key = SOUNDS[id] ? id : DEFAULT_SOUND;
  const c = getCtx();
  if (!c) return "unsupported";
  const buf = await preload(key);
  if (!buf) return "missing";
  if (c.state === "suspended") {
    // Если браузер блокирует звук, resume() молчит вечно, поэтому ждём недолго.
    try { await Promise.race([c.resume(), new Promise((r) => setTimeout(r, 400))]); } catch (_) {}
  }
  if (c.state !== "running") return "blocked";
  const src = c.createBufferSource();
  src.buffer = buf;
  const gain = c.createGain();
  const now = c.currentTime;
  const len = Math.min(buf.duration, SOUND_MS / 1000);
  const fade = Math.min(0.3, len / 2);
  gain.gain.setValueAtTime(vol, now);
  gain.gain.setValueAtTime(vol, now + len - fade);
  gain.gain.linearRampToValueAtTime(0, now + len);
  src.connect(gain).connect(c.destination);
  src.start(now);
  src.stop(now + len + 0.02);
  return "ok";
}

// Состояние общего звукового движка: "running", "suspended" (ждёт нажатия) или "none".
export function audioState() { return ctx ? ctx.state : "none"; }

// Пытается включить звук (работает после любого клика внутри окна расширения).
export async function resumeAudio(waitMs = 400) {
  const c = getCtx();
  if (!c) return "unsupported";
  if (c.state !== "running") {
    try { await Promise.race([c.resume(), new Promise((r) => setTimeout(r, waitMs))]); } catch (_) {}
  }
  return c.state;
}
