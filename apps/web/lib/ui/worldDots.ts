/**
 * A small hand-made world map for the login page (docs/specs/FRONT_LOGIN_REDESIGN_SPEC.md, decision 2026-12-11).
 * Equirectangular, 5° cells, 80°N to 55°S: 72 columns × 27 rows, drawn as a 720 × 270 SVG (10 units per cell).
 * LAND lists, per row, the column ranges that are mostly land. Low resolution on purpose: it is decoration.
 */
export const COLS = 72;
export const ROWS = 27;
const TOP = 80;
const CELL = 5;

// Row r covers latitudes TOP - 5r down to TOP - 5(r+1). Column c covers longitudes -180 + 5c to -175 + 5c.
const LAND: [number, number][][] = [
  /* 80–75N */ [[12, 22], [23, 32], [39, 40], [55, 56]],
  /* 75–70N */ [[11, 21], [24, 32], [46, 47], [53, 58]],
  /* 70–65N */ [[3, 8], [9, 23], [25, 31], [38, 41], [42, 71]],
  /* 65–60N */ [[3, 8], [9, 23], [26, 27], [31, 32], [37, 41], [42, 71]],
  /* 60–55N */ [[4, 9], [10, 24], [34, 35], [37, 41], [42, 68]],
  /* 55–50N */ [[10, 24], [34, 35], [36, 44], [44, 64], [67, 67]],
  /* 50–45N */ [[11, 25], [35, 44], [44, 63], [64, 64]],
  /* 45–40N */ [[11, 22], [34, 41], [42, 46], [46, 62], [64, 64]],
  /* 40–35N */ [[11, 21], [34, 35], [39, 40], [41, 44], [44, 51], [51, 60], [61, 61], [63, 64]],
  /* 35–30N */ [[12, 20], [34, 38], [40, 42], [43, 45], [46, 50], [51, 60], [62, 62]],
  /* 30–25N */ [[13, 16], [19, 19], [33, 42], [43, 47], [47, 49], [50, 60]],
  /* 25–20N */ [[14, 16], [19, 20], [32, 43], [43, 47], [49, 54], [54, 59], [60, 60]],
  /* 20–15N */ [[15, 18], [32, 43], [44, 46], [50, 53], [55, 57], [60, 60]],
  /* 15–10N */ [[17, 19], [32, 44], [44, 46], [50, 51], [55, 57], [60, 60]],
  /* 10–5N  */ [[20, 24], [33, 45], [52, 52], [55, 56], [60, 60]],
  /* 5–0N   */ [[20, 26], [37, 44], [55, 59]],
  /* 0–5S   */ [[20, 29], [37, 43], [56, 59], [62, 66]],
  /* 5–10S  */ [[20, 29], [38, 43], [57, 58], [64, 66]],
  /* 10–15S */ [[20, 28], [38, 43], [45, 45], [62, 64]],
  /* 15–20S */ [[21, 28], [38, 43], [44, 45], [60, 65]],
  /* 20–25S */ [[22, 27], [38, 43], [44, 44], [58, 66]],
  /* 25–30S */ [[21, 26], [39, 42], [58, 66]],
  /* 30–35S */ [[21, 25], [39, 41], [59, 66]],
  /* 35–40S */ [[21, 24], [64, 65], [70, 71]],
  /* 40–45S */ [[21, 23], [65, 65], [70, 70]],
  /* 45–50S */ [[21, 23], [69, 69]],
  /* 50–55S */ [[21, 22]],
];

const cellLand = (col: number, row: number) => (LAND[row] ?? []).some(([a, b]) => col >= a && col <= b);
export const isLand = (lon: number, lat: number) => cellLand(Math.floor((lon + 180) / CELL), Math.floor((TOP - lat) / CELL));

const r1 = (v: number) => Math.round(v * 10) / 10;
/** Longitude/latitude to SVG units (720 × 270). */
export const project = (lon: number, lat: number) => ({ x: r1(((lon + 180) / CELL) * 10), y: r1(((TOP - lat) / CELL) * 10) });

/** Centre of every land cell, in SVG units. */
export function landDots() {
  const out: { x: number; y: number }[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (cellLand(c, r)) out.push({ x: c * 10 + 5, y: r * 10 + 5 });
  return out;
}

export type City = { name: string; lon: number; lat: number };
/** The Hub: Hyderabad, where AI Accelerator Hub is based. */
export const HUB: City = { name: 'Hyderabad', lon: 78.5, lat: 17.4 };
/** Learners' cities around the world that the arcs come from (decoration, not data). */
export const CITIES: City[] = [
  { name: 'San Francisco', lon: -122.4, lat: 37.8 }, { name: 'Toronto', lon: -79.4, lat: 43.7 }, { name: 'New York', lon: -74, lat: 40.7 },
  { name: 'Mexico City', lon: -99.1, lat: 19.4 }, { name: 'São Paulo', lon: -46.6, lat: -23.5 }, { name: 'London', lon: -0.1, lat: 51.5 },
  { name: 'Berlin', lon: 13.4, lat: 52.5 }, { name: 'Lagos', lon: 3.4, lat: 6.5 }, { name: 'Cairo', lon: 31.2, lat: 30 },
  { name: 'Nairobi', lon: 36.8, lat: -1.3 }, { name: 'Dubai', lon: 55.3, lat: 25.2 }, { name: 'Singapore', lon: 103.8, lat: 1.35 },
  { name: 'Jakarta', lon: 106.8, lat: -6.2 }, { name: 'Tokyo', lon: 139.7, lat: 35.7 }, { name: 'Sydney', lon: 151.2, lat: -33.9 },
];

/** A curved path from a city to the Hub, bowed upwards by a third of its length. */
export function arcPath(c: City) {
  const a = project(c.lon, c.lat), h = project(HUB.lon, HUB.lat);
  const len = Math.hypot(h.x - a.x, h.y - a.y);
  return `M${a.x} ${a.y} Q${r1((a.x + h.x) / 2)} ${r1((a.y + h.y) / 2 - len / 3)} ${h.x} ${h.y}`;
}
