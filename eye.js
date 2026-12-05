import { buildEffect } from "https://esm.sh/@owlbear-rodeo/sdk@3";

export const EYE_KEY = "com.fire-extension/eye";              // метаданные комнаты: { level, corner }
export const EYE_ACCEPT_KEY = "com.fire-extension/accept-eye"; // галочка у игрока

export const EYE_OPEN_MS = 800;
export const EYE_CLOSE_MS = 700;

// Цвет = степень. Pulse — скорость пульсации свечения (красный бьётся чаще).
export const EYE_LEVELS = {
  orange: { label: "Оранжевый", tint: { x: 1.0,  y: 0.55, z: 0.08 }, pulse: 1.3 },
  red:    { label: "Красный",   tint: { x: 0.95, y: 0.05, z: 0.04 }, pulse: 3.2 },
};

// anchor: x 0 = лево, 1 = право; y 0 = верх, 1 = низ
export const EYE_CORNERS = {
  "top-right":    { label: "Сверху справа", anchor: { x: 1, y: 0 } },
  "top-left":     { label: "Сверху слева",  anchor: { x: 0, y: 0 } },
  "bottom-right": { label: "Снизу справа",  anchor: { x: 1, y: 1 } },
  "bottom-left":  { label: "Снизу слева",   anchor: { x: 0, y: 1 } },
};
export const DEFAULT_CORNER = "top-right";

export const EYE_SKSL = `
uniform vec2 size;
uniform mat3 view;
uniform float time;
uniform float open;
uniform vec3 tint;
uniform vec2 anchor;
uniform float pulse;

half4 main(float2 coord) {
  vec2 px = (vec3(coord, 1) * view).xy;
  float m = min(size.x, size.y);
  float R = m * 0.07;
  float pad = m * 0.03 + R * 1.4;
  vec2 center = mix(vec2(pad), size - vec2(pad), anchor);
  vec2 d = (px - center) / R;

  // Открытие: сначала вспыхивает тонкая линия и растягивается в стороны,
  // потом веко раскрывается.
  float lineW = max(smoothstep(0.0, 0.22, open), 0.001);
  float lid = smoothstep(0.12, 0.9, open);

  float ph = mod(time, 5.5);
  float blink = 0.0;
  if (ph < 0.22) { blink = sin(ph / 0.22 * 3.14159); }
  float o = lid * (1.0 - 0.92 * blink);

  float u = clamp(d.x / lineW, -1.0, 1.0);
  float h = 0.55 * o * pow(max(1.0 - u * u, 0.0), 0.8);
  float e = abs(d.y) - h;
  float dist = length(vec2(d.x - u * lineW, max(e, 0.0)));

  float xmask = 1.0 - smoothstep(0.97 * lineW, lineW, abs(d.x));
  float inside = (1.0 - smoothstep(-0.02, 0.03, e)) * xmask;

  // Радужка пульсирует (pw), зрачок сужается по мере открытия: глаз «фокусируется».
  float pw = 0.5 + 0.5 * sin(time * pulse);
  float look = 0.12 * sin(time * 0.6) + 0.04 * sin(time * 1.7);
  vec2 q = d - vec2(look, 0.0);
  float r = length(q);
  float irisR = 0.36 + 0.025 * pw;
  float iris = (1.0 - smoothstep(irisR - 0.03, irisR, r)) * smoothstep(0.05, 0.35, lid);
  float focus = smoothstep(0.55, 1.0, open);
  float pupilW = mix(0.13, 0.065, focus) - 0.008 * pw;
  float pupil = 1.0 - smoothstep(0.85, 1.0, length(q / vec2(pupilW, 0.34)));

  float g = 1.0 - smoothstep(0.0, irisR, r);
  vec3 hot = mix(tint, vec3(1.0), 0.3);
  vec3 irisCol = mix(tint * 0.5, hot, g) * (0.85 + 0.3 * pw);

  // Тёмная глубина глаза со свечением у края века.
  float depth = max(-e, 0.0);
  float rimIn = exp(-depth * 9.0);
  vec3 sclera = tint * 0.09 + vec3(0.015) + tint * (rimIn * 0.45);
  vec3 inner = mix(sclera, irisCol, iris);
  inner = mix(inner, vec3(0.0), pupil * iris);

  // Ореол: близкое яркое свечение и широкое мягкое.
  float halo = exp(-dist * 3.0) * (0.24 + 0.28 * pw) + exp(-dist * 8.0) * 0.42;
  halo *= smoothstep(0.0, 0.15, open) * (0.55 + 0.45 * lid);

  float a = clamp(halo * 0.85, 0.0, 1.0);
  vec3 col = tint * a;
  col = inner * inside + col * (1.0 - inside);
  a = inside + a * (1.0 - inside);

  float rim = (1.0 - smoothstep(0.0, 0.07, abs(e))) * xmask;
  float ra = min(rim * 0.95 * (1.0 + 0.5 * (1.0 - lid)), 1.0);
  vec3 rimCol = mix(tint, vec3(1.0), 0.25);
  col = rimCol * ra + col * (1.0 - ra);
  a = ra + a * (1.0 - ra);

  float f = smoothstep(0.0, 0.08, open);
  col = min(col, vec3(a));
  return half4(col * f, a * f);
}
`;

export function makeEye() {
  return buildEffect()
    .effectType("VIEWPORT")
    .sksl(EYE_SKSL)
    .uniforms([
      { name: "time", value: 0 },
      { name: "open", value: 0 },
      { name: "tint", value: EYE_LEVELS.orange.tint },
      { name: "anchor", value: EYE_CORNERS[DEFAULT_CORNER].anchor },
      { name: "pulse", value: 1 },
    ])
    .locked(true)
    .disableHit(true)
    .metadata({ "com.fire-extension/eye-item": true })
    .build();
}
