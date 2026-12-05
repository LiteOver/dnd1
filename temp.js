import { buildEffect } from "https://esm.sh/@owlbear-rodeo/sdk@3";

export const TEMP_KEY = "com.fire-extension/temp";               // метаданные комнаты: { value: -100..100 }
export const TEMP_ACCEPT_KEY = "com.fire-extension/accept-temp"; // галочка у игрока
export const TEMP_EASE_MS = 350;  // чем больше, тем плавнее эффект подтягивается к новому значению

// temp от -1 (лютый холод) до 1 (нестерпимая жара), 0 = ничего.
// Холод: голубой оттенок, иней с краёв, на сильном морозе ледяные трещины.
// Жара: оранжевый оттенок, свечение сверху и по краям, лёгкое марево.
export const TEMP_SKSL = `
uniform vec2 size;
uniform mat3 view;
uniform float clock;
uniform float temp;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm3(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    v += amp * noise(p);
    p = p * 2.0 + vec2(3.1, 1.7);
    amp *= 0.5;
  }
  return v;
}

vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.x, p.y, p.x) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, vec3(q.y, q.z, q.x) + 33.33);
  return fract(vec2((q.x + q.y) * q.z, (q.x + q.z) * q.y));
}

// Границы ячеек Вороного, получаются похожие на трещины во льду линии.
float crack(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash22(i + g);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; }
      else if (d < d2) { d2 = d; }
    }
  }
  return 1.0 - smoothstep(0.0, 0.07, sqrt(d2) - sqrt(d1));
}

half4 main(float2 coord) {
  vec2 px = (vec3(coord, 1) * view).xy;
  vec2 uv = px / size;
  float aspect = size.x / size.y;
  vec2 c = uv * 2.0 - 1.0;
  float v = smoothstep(0.25, 1.25, length(c));

  float cold = clamp(-temp, 0.0, 1.0);
  float hot = clamp(temp, 0.0, 1.0);

  vec3 rgb = vec3(0.0);
  float a = 0.0;

  if (cold > 0.001) {
    float aT = 0.05 + 0.17 * cold + 0.30 * cold * v;
    rgb = vec3(0.35, 0.65, 1.0) * aT;
    a = aT;

    float n = fbm3(vec2(uv.x * aspect, uv.y) * 5.0);
    float frost = smoothstep(0.80 - 0.55 * cold, 1.0, v + (n - 0.5) * 0.55);
    float aF = frost * (0.10 + 0.40 * cold);
    rgb = vec3(0.85, 0.95, 1.0) * aF + rgb * (1.0 - aF);
    a = aF + a * (1.0 - aF);

    if (cold > 0.3) {
      float edge = crack(vec2(uv.x * aspect, uv.y) * 4.0);
      float vis = smoothstep(0.35, 0.85, cold) * smoothstep(0.30, 0.95, v + (n - 0.5) * 0.4);
      float aC = edge * vis * 0.8;
      rgb = vec3(0.92, 0.98, 1.0) * aC + rgb * (1.0 - aC);
      a = aC + a * (1.0 - aC);
    }
  }

  if (hot > 0.001) {
    float aT = 0.06 + 0.16 * hot + 0.34 * hot * v;
    rgb = vec3(1.0, 0.50, 0.10) * aT;
    a = aT;

    float top = pow(clamp(1.0 - uv.y, 0.0, 1.0), 2.0);
    float aS = top * 0.32 * hot;
    rgb = vec3(1.0, 0.78, 0.30) * aS + rgb * (1.0 - aS);
    a = aS + a * (1.0 - aS);

    float n = fbm3(vec2(uv.x * aspect * 6.0, uv.y * 3.0 - clock * 0.4));
    float aH = n * 0.16 * hot * (0.6 + 0.4 * sin(clock * 1.6));
    rgb = vec3(1.0, 0.65, 0.20) * aH + rgb * (1.0 - aH);
    a = aH + a * (1.0 - aH);
  }

  float k = smoothstep(0.0, 0.12, abs(temp));
  rgb = min(rgb * k, vec3(a * k));
  return half4(rgb, a * k);
}
`;

export function makeTemp() {
  return buildEffect()
    .effectType("VIEWPORT")
    .sksl(TEMP_SKSL)
    .uniforms([
      { name: "clock", value: 0 },
      { name: "temp", value: 0 },
    ])
    .locked(true)
    .disableHit(true)
    .metadata({ "com.fire-extension/temp-item": true })
    .build();
}
