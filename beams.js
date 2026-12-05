// Чистая геометрия лучей, без SDK: поэтому её можно проверять тестами.
// Координаты как в Owlbear: x вправо, y вниз, угол в градусах по часовой стрелке.
// Угол 0 означает направление вправо.

const EPS = 1e-6;
const RAD = Math.PI / 180;
const cross = (ax, ay, bx, by) => ax * by - ay * bx;

// Пересечение луча (p + t*d, t > 0) с отрезком a-b. Возвращает t или null.
export function raySegment(px, py, dx, dy, ax, ay, bx, by) {
  const sx = bx - ax, sy = by - ay;
  const denom = cross(dx, dy, sx, sy);
  if (Math.abs(denom) < 1e-9) return null;
  const qx = ax - px, qy = ay - py;
  const t = cross(qx, qy, sx, sy) / denom;
  const u = cross(qx, qy, dx, dy) / denom;
  return (t > EPS && u >= 0 && u <= 1) ? t : null;
}

export function rayCircle(px, py, dx, dy, cx, cy, r) {
  const ox = px - cx, oy = py - cy;
  const b = ox * dx + oy * dy;
  const c = ox * ox + oy * oy - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  const t1 = -b - sq, t2 = -b + sq;
  if (t2 < 0) return null;
  return t1 < 0 ? 0 : t1;           // старт внутри: упирается сразу
}

// Повёрнутый прямоугольник: центр x,y, полуразмеры hw,hh, угол angle.
export function rayBox(px, py, dx, dy, b) {
  const a = -(b.angle || 0) * RAD;
  const ca = Math.cos(a), sa = Math.sin(a);
  const ox = px - b.x, oy = py - b.y;
  const lx = ox * ca - oy * sa, ly = ox * sa + oy * ca;
  const ldx = dx * ca - dy * sa, ldy = dx * sa + dy * ca;
  let tmin = -Infinity, tmax = Infinity;
  for (const [o, d, h] of [[lx, ldx, b.hw], [ly, ldy, b.hh]]) {
    if (Math.abs(d) < 1e-12) {
      if (o < -h || o > h) return null;
    } else {
      let t1 = (-h - o) / d, t2 = (h - o) / d;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  if (tmax < 0) return null;
  return tmin < 0 ? 0 : tmin;       // старт внутри: упирается сразу
}

function hitObstacle(px, py, dx, dy, o) {
  if (o.kind === "seg") return raySegment(px, py, dx, dy, o.ax, o.ay, o.bx, o.by);
  if (o.kind === "circle") return rayCircle(px, py, dx, dy, o.x, o.y, o.r);
  return rayBox(px, py, dx, dy, o);
}

/*
  sources:   [{ id, x, y, angle, color }]
  mirrors:   [{ id, x, y, angle, len }]     отрезок длиной len через центр
  obstacles: [{ kind:"box", x,y,hw,hh,angle } | { kind:"circle", x,y,r } | { kind:"seg", ax,ay,bx,by }]
  targets:   [{ id, x, y, r }]
  Возвращает { legs, hits, litTargets, litMirrors }.
*/
export function traceAll({ sources, mirrors, obstacles, targets }, opts = {}) {
  const maxBounces = opts.maxBounces ?? 16;
  const maxLen = opts.maxLen ?? 10000;

  const segs = mirrors.map((m) => {
    const tx = Math.cos(m.angle * RAD), ty = Math.sin(m.angle * RAD);
    const h = m.len / 2;
    return { id: m.id, ax: m.x - tx * h, ay: m.y - ty * h, bx: m.x + tx * h, by: m.y + ty * h, tx, ty };
  });

  const legs = [], hits = [];
  const litTargets = new Set(), litMirrors = new Set();

  for (const s of sources) {
    let px = s.x, py = s.y;
    let dx = Math.cos(s.angle * RAD), dy = Math.sin(s.angle * RAD);
    let skip = null;

    for (let i = 0; i <= maxBounces; i++) {
      let best = { t: maxLen, kind: null, ref: null };

      for (const m of segs) {
        if (m.id === skip) continue;
        const t = raySegment(px, py, dx, dy, m.ax, m.ay, m.bx, m.by);
        if (t !== null && t < best.t) best = { t, kind: "mirror", ref: m };
      }
      for (const o of obstacles) {
        const t = hitObstacle(px, py, dx, dy, o);
        if (t !== null && t < best.t) best = { t, kind: "obstacle", ref: o };
      }
      for (const g of targets) {
        const t = rayCircle(px, py, dx, dy, g.x, g.y, g.r);
        if (t !== null && t < best.t) best = { t, kind: "target", ref: g };
      }

      const ex = px + dx * best.t, ey = py + dy * best.t;
      if (best.t > 0.5) legs.push({ x1: px, y1: py, x2: ex, y2: ey, source: s.id, color: s.color });

      if (best.kind === "mirror") {
        litMirrors.add(best.ref.id);
        hits.push({ x: ex, y: ey, type: "mirror", color: s.color });
        const dot = dx * best.ref.tx + dy * best.ref.ty;
        const nx = 2 * dot * best.ref.tx - dx;
        const ny = 2 * dot * best.ref.ty - dy;
        const len = Math.hypot(nx, ny) || 1;
        dx = nx / len; dy = ny / len;
        px = ex; py = ey; skip = best.ref.id;
        continue;
      }
      if (best.kind === "target") {
        litTargets.add(best.ref.id);
        hits.push({ x: ex, y: ey, type: "target", id: best.ref.id, color: s.color });
      } else if (best.kind === "obstacle") {
        hits.push({ x: ex, y: ey, type: "obstacle", color: s.color });
      }
      break;
    }
  }
  return { legs, hits, litTargets, litMirrors };
}
