import OBR, { buildShape, buildLine } from "https://esm.sh/@owlbear-rodeo/sdk@3";

export const MIRROR_KEY = "com.fire-extension/mirror-role";       // метаданные предмета: { role, color }
export const BEAM_TAG = "com.fire-extension/beam-local";          // метка локальных линий луча
export const BEAM_ACCEPT_KEY = "com.fire-extension/accept-beams"; // галочка у игрока

export const ROLE_LABELS = {
  source: "Источник света",
  mirror: "Зеркало",
  target: "Цель",
  wall: "Препятствие",
};

export const BEAM_COLORS = {
  gold: { label: "Золотой", core: "#fff6c8", mid: "#ffd54a", glow: "#ff9d1c" },
  red:  { label: "Красный", core: "#ffe0e0", mid: "#ff4a4a", glow: "#c40000" },
  blue: { label: "Синий",   core: "#e6f6ff", mid: "#5ac8ff", glow: "#1a6bff" },
};

const DEG = Math.PI / 180;

// ---------- создание предметов с нужной ролью ----------
export function makeRoleItem(role, { cx, cy, cell, color }) {
  const c = BEAM_COLORS[color] || BEAM_COLORS.gold;
  let w, h, rot = 0, shape = "RECTANGLE", fill, stroke, strokeW = 3;

  if (role === "source")      { w = cell * 0.6; h = cell * 0.3; fill = c.mid; stroke = "#ffffff"; }
  else if (role === "mirror") { w = cell; h = Math.max(8, cell * 0.07); rot = 45; fill = "#cfe8ff"; stroke = "#ffffff"; strokeW = 2; }
  else if (role === "target") { w = h = cell * 0.6; shape = "CIRCLE"; fill = "#1d3b3a"; stroke = "#7be0c9"; }
  else                        { w = cell; h = Math.max(14, cell * 0.1); fill = "#3a3a44"; stroke = "#9a9aa8"; strokeW = 2; }

  // Позиция прямоугольника это его угол, поворот идёт вокруг него:
  // подбираем угол так, чтобы центр фигуры оказался в (cx, cy).
  const ca = Math.cos(rot * DEG), sa = Math.sin(rot * DEG);
  const pos = shape === "CIRCLE"
    ? { x: cx, y: cy }
    : { x: cx - (ca * w / 2 - sa * h / 2), y: cy - (sa * w / 2 + ca * h / 2) };

  return buildShape()
    .shapeType(shape)
    .width(w)
    .height(h)
    .position(pos)
    .rotation(rot)
    .fillColor(fill)
    .fillOpacity(0.95)
    .strokeColor(stroke)
    .strokeOpacity(1)
    .strokeWidth(strokeW)
    .layer("PROP")
    .metadata({ [MIRROR_KEY]: { role, color } })
    .build();
}

// ---------- перевод предметов сцены в геометрию для расчёта ----------
async function boundsOf(it) {
  try {
    const b = await OBR.scene.items.getItemBounds([it.id]);
    if (b && b.center) return b;
  } catch (_) {}
  // запасной вариант, если границы получить не удалось
  const rot = (it.rotation || 0) * DEG;
  const sx = Math.abs(it.scale ? it.scale.x : 1), sy = Math.abs(it.scale ? it.scale.y : 1);
  const w = it.type === "SHAPE" ? Math.abs(it.width) * sx : 0;
  const h = it.type === "SHAPE" ? Math.abs(it.height) * sy : 0;
  return {
    center: {
      x: it.position.x + Math.cos(rot) * w / 2 - Math.sin(rot) * h / 2,
      y: it.position.y + Math.sin(rot) * w / 2 + Math.cos(rot) * h / 2,
    },
    width: w, height: h,
  };
}

export async function resolveGeometry(items, cell) {
  const sources = [], mirrors = [], obstacles = [], targets = [];
  const bounds = await Promise.all(items.map(boundsOf));

  items.forEach((it, i) => {
    const meta = it.metadata[MIRROR_KEY];
    const role = meta && meta.role;
    const b = bounds[i];
    const cx = b.center.x, cy = b.center.y;
    const sx = Math.abs(it.scale ? it.scale.x : 1), sy = Math.abs(it.scale ? it.scale.y : 1);
    const isShape = it.type === "SHAPE";
    const w = isShape ? Math.abs(it.width) * sx : b.width;
    const h = isShape ? Math.abs(it.height) * sy : b.height;
    const rot = it.rotation || 0;

    if (role === "source") {
      sources.push({ id: it.id, x: cx, y: cy, angle: rot, color: (meta && meta.color) || "gold" });
    } else if (role === "mirror") {
      mirrors.push({ id: it.id, x: cx, y: cy, angle: rot, len: isShape ? w : cell });
    } else if (role === "target") {
      targets.push({ id: it.id, x: cx, y: cy, r: Math.max(4, Math.min(w, h) / 2) });
    } else if (role === "wall") {
      if (it.type === "LINE") {
        const ca = Math.cos(rot * DEG), sa = Math.sin(rot * DEG);
        const tf = (p) => ({
          x: it.position.x + ca * p.x * sx - sa * p.y * sy,
          y: it.position.y + sa * p.x * sx + ca * p.y * sy,
        });
        const a = tf(it.startPosition), e = tf(it.endPosition);
        obstacles.push({ kind: "seg", ax: a.x, ay: a.y, bx: e.x, by: e.y });
      } else if (isShape && it.shapeType === "RECTANGLE") {
        obstacles.push({ kind: "box", x: cx, y: cy, hw: w / 2, hh: h / 2, angle: rot });
      } else if (isShape && it.shapeType === "CIRCLE") {
        obstacles.push({ kind: "circle", x: cx, y: cy, r: Math.min(w, h) / 2 });
      } else {
        // любые другие предметы: грубо, по габаритной рамке
        obstacles.push({ kind: "box", x: cx, y: cy, hw: b.width / 2, hh: b.height / 2, angle: 0 });
      }
    }
  });
  return { sources, mirrors, obstacles, targets };
}

// Признак изменений: пересчитываем лучи только если поменялось что-то важное.
export function signature(items) {
  return JSON.stringify(items.map((it) => [
    it.id, it.type, it.position.x, it.position.y, it.rotation,
    it.scale ? it.scale.x : 1, it.scale ? it.scale.y : 1,
    it.width, it.height, it.shapeType,
    it.startPosition ? [it.startPosition.x, it.startPosition.y] : 0,
    it.endPosition ? [it.endPosition.x, it.endPosition.y] : 0,
    it.metadata[MIRROR_KEY],
  ]));
}

// ---------- рисование луча локальными линиями ----------
function line(a, b, color, width, opacity) {
  return buildLine()
    .startPosition(a)
    .endPosition(b)
    .strokeColor(color)
    .strokeWidth(width)
    .strokeOpacity(opacity)
    .layer("ATTACHMENT")
    .locked(true)
    .disableHit(true)
    .metadata({ [BEAM_TAG]: true })
    .build();
}

function burst(x, y, r0, r1, rays, color, width) {
  const out = [];
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + 0.3;
    out.push(line(
      { x: x + Math.cos(a) * r0, y: y + Math.sin(a) * r0 },
      { x: x + Math.cos(a) * r1, y: y + Math.sin(a) * r1 },
      color, width, 0.95
    ));
  }
  return out;
}

export function buildBeamItems(res, cell) {
  const items = [];
  for (const leg of res.legs) {
    const c = BEAM_COLORS[leg.color] || BEAM_COLORS.gold;
    const a = { x: leg.x1, y: leg.y1 }, b = { x: leg.x2, y: leg.y2 };
    items.push(line(a, b, c.glow, Math.max(10, cell * 0.11), 0.18));
    items.push(line(a, b, c.mid, Math.max(5, cell * 0.055), 0.45));
    items.push(line(a, b, c.core, Math.max(2, cell * 0.022), 0.95));
  }
  for (const h of res.hits) {
    const c = BEAM_COLORS[h.color] || BEAM_COLORS.gold;
    if (h.type === "target") items.push(...burst(h.x, h.y, cell * 0.1, cell * 0.42, 8, c.core, 3));
    else if (h.type === "obstacle") items.push(...burst(h.x, h.y, cell * 0.03, cell * 0.16, 5, "#ff6a3d", 3));
  }
  return items;
}
