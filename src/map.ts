import { County } from './model';
import { G, C, opinion, tierOf, countiesOf, CULTURES } from './core';

export type MapMode = 'realm' | 'holder' | 'duchy' | 'opinion' | 'culture';

const LON0 = -9.6, LON1 = 18.8, LAT0 = 57.75, LAT1 = 36.3, KX = 0.72, S = 100;
export const MW = Math.round((LON1 - LON0) * KX * S), MH = Math.round((LAT0 - LAT1) * S);
export const px = (lon: number, lat: number) => ({ x: (lon - LON0) * KX * S, y: (LAT0 - lat) * S });
type LL = [number, number][];

// Atlantic: west of Brittany, the Bay of Biscay, and the Cantabrian shore
const ATL: LL = [[-9.7, 48.6], [-4.75, 48.6], [-4.75, 48.0], [-4.4, 47.8], [-3.3, 47.6], [-2.6, 47.45], [-2.18, 47.28], [-2.05, 47.05], [-1.98, 46.85],
  [-1.78, 46.52], [-1.38, 46.32], [-1.22, 46.16], [-1.2, 45.95], [-1.12, 45.72], [-1.18, 45.5], [-1.24, 45.2], [-1.2, 44.8], [-1.26, 44.4], [-1.34, 44.0],
  [-1.44, 43.66], [-1.53, 43.44], [-1.8, 43.36], [-2.6, 43.3], [-3.8, 43.45], [-5.0, 43.55], [-6.0, 43.57], [-7.0, 43.72], [-7.7, 43.76],
  [-8.3, 43.5], [-9.25, 43.2], [-9.3, 42.9], [-8.9, 42.3], [-8.85, 41.9], [-8.75, 41.4], [-8.65, 41.0], [-8.9, 40.3], [-9.3, 39.5], [-9.4, 39.0], [-9.45, 38.75], [-9.15, 38.68],
  [-8.95, 38.5], [-8.85, 38.0], [-8.8, 37.5], [-8.95, 37.0], [-8.6, 37.1], [-7.9, 37.0], [-7.4, 37.2], [-6.95, 37.2], [-6.4, 36.8], [-6.25, 36.5], [-6.0, 36.2], [-9.9, 36.2]];
// Mediterranean shore from Valencia to Provence; the sea lies south and east
const MED: LL = [[-5.0, 36.2], [-4.9, 36.5], [-4.42, 36.72], [-3.52, 36.72], [-2.46, 36.84], [-2.19, 36.72], [-1.9, 36.95], [-1.6, 37.35],
  [-0.98, 37.6], [-0.69, 37.63], [-0.75, 37.9], [-0.48, 38.35], [0.23, 38.73], [0.1, 38.84], [-0.3, 39.3],
  [-0.25, 39.7], [0.1, 40.2], [0.3, 40.5], [0.9, 40.75], [1.2, 41.05], [1.9, 41.25], [2.2, 41.37], [2.8, 41.65], [3.2, 41.9],
  [3.2, 42.25], [3.05, 42.45], [3.05, 42.8], [3.1, 43.1], [3.4, 43.28], [3.75, 43.45], [4.1, 43.55], [4.5, 43.45], [4.9, 43.38], [5.8, 43.2], [6.4, 43.15],
  [6.9, 43.5], [7.4, 43.72], [8.1, 43.9], [8.48, 44.3], [8.93, 44.41], [9.4, 44.3], [9.83, 44.08], [10.2, 43.95], [10.3, 43.55], [10.5, 42.95],
  [11.1, 42.4], [11.8, 42.08], [12.25, 41.73], [12.6, 41.45], [13.05, 41.23], [13.57, 41.21], [14.05, 40.8], [14.25, 40.83], [14.4, 40.62],
  [14.77, 40.67], [14.95, 40.4], [15.27, 40.03], [15.65, 40.0], [16.0, 39.4], [16.1, 38.95], [15.85, 38.65], [15.65, 38.2], [15.65, 37.95],
  [16.06, 37.92], [16.55, 38.4], [16.55, 38.75], [17.12, 39.05], [17.15, 39.4], [16.5, 39.75], [16.85, 40.4], [17.25, 40.45], [17.98, 40.05],
  [18.36, 39.8], [18.52, 40.15], [17.95, 40.65], [16.87, 41.13], [16.28, 41.32], [15.92, 41.62], [16.18, 41.9], [15.65, 41.93], [15.0, 42.0],
  [14.5, 42.25], [14.21, 42.47], [13.85, 42.9], [13.6, 43.5], [13.5, 43.62], [12.57, 44.06], [12.3, 44.42], [12.28, 45.22], [12.35, 45.44],
  [12.8, 45.6], [13.4, 45.7], [13.77, 45.62], [13.6, 45.25], [13.85, 44.85], [14.2, 45.2], [14.44, 45.33], [14.9, 45.05], [15.23, 44.12],
  [15.9, 43.6], [16.44, 43.5], [17.4, 43.05], [18.1, 42.65], [18.9, 42.35], [18.9, 36.2], [-5.0, 36.2]];
// the northern seas: everything north of the French and Flemish coasts...
const NORTH: LL = [[-9.7, 48.6], [-4.75, 48.6], [-3.5, 48.8], [-2.6, 48.65], [-1.6, 48.7], [-1.35, 49.7], [-0.3, 49.35], [0.2, 49.45], [0.6, 49.85],
  [1.55, 50.2], [1.58, 50.75], [1.85, 50.97], [2.4, 51.06], [3.3, 51.38], [4.3, 51.45], [4.0, 51.9], [4.6, 52.5], [4.8, 53.0], [5.5, 53.4], [6.7, 53.5],
  [7.2, 53.7], [8.1, 53.7], [8.1, 58.2], [-9.7, 58.2]];
// ...and Ireland
const IRELAND: LL = [[-6.0, 52.2], [-6.4, 52.18], [-7.0, 52.1], [-7.8, 51.95], [-8.5, 51.6], [-9.5, 51.5], [-9.9, 51.7], [-9.9, 52.5], [-9.6, 53.3], [-9.9, 54.1],
  [-8.6, 54.3], [-8.4, 54.6], [-8.3, 55.2], [-7.3, 55.35], [-6.2, 55.2], [-5.7, 54.7], [-5.5, 54.3], [-6.1, 53.9], [-6.2, 53.4], [-6.0, 52.9], [-6.0, 52.2]];
// land in the Mediterranean: the islands, and the African shore
const ISLANDS: LL[] = [
  [[15.55, 38.2], [15.65, 38.27], [15.24, 38.22], [14.02, 38.04], [13.36, 38.13], [12.73, 38.18], [12.5, 38.02], [12.43, 37.8], [12.6, 37.65],
    [13.08, 37.5], [13.58, 37.27], [13.93, 37.1], [14.25, 37.06], [14.85, 36.72], [15.1, 36.69], [15.29, 37.07], [15.22, 37.23], [15.09, 37.5], [15.29, 37.85]],   // Sicily
  [[9.17, 41.24], [9.5, 40.92], [9.82, 40.53], [9.7, 39.94], [9.52, 39.1], [9.11, 39.2], [8.98, 38.9], [8.4, 39.0], [8.42, 39.45], [8.5, 39.9],
    [8.47, 40.3], [8.3, 40.56], [8.22, 40.95], [8.7, 40.92]],                                                                                     // Sardinia
  [[9.4, 43.0], [9.45, 42.7], [9.53, 42.2], [9.4, 41.85], [9.28, 41.6], [9.16, 41.38], [8.9, 41.67], [8.72, 41.92], [8.58, 42.13], [8.75, 42.57], [9.3, 42.68]],  // Corsica
  [[2.35, 39.6], [2.95, 39.95], [3.2, 39.95], [3.47, 39.72], [3.25, 39.35], [2.75, 39.38]],                                                    // Majorca
  [[-1.0, 36.2], [-1.0, 36.3], [1.0, 36.5], [3.06, 36.78], [5.08, 36.76], [6.5, 37.05], [7.76, 36.95], [8.75, 36.95], [9.87, 37.3], [10.3, 36.9],
    [11.04, 37.1], [10.6, 36.2]],                                                                                                               // Africa
];
// ...except Britain
const BRITAIN: LL = [[-5.7, 50.05], [-5.0, 50.15], [-4.2, 50.35], [-3.5, 50.6], [-3.0, 50.7], [-2.45, 50.6], [-1.95, 50.7], [-1.4, 50.78], [-0.8, 50.75],
  [0.0, 50.78], [0.6, 50.85], [1.0, 50.95], [1.4, 51.15], [1.42, 51.38], [0.9, 51.45], [0.6, 51.5], [1.0, 51.75], [1.3, 51.95], [1.7, 52.2], [1.75, 52.6],
  [1.6, 52.9], [0.9, 52.95], [0.3, 52.85], [0.2, 53.1], [0.3, 53.5], [-0.1, 53.6], [-0.2, 54.0], [-0.4, 54.3], [-1.0, 54.6], [-1.3, 54.75], [-1.5, 55.1],
  [-1.7, 55.6], [-2.0, 55.85], [-2.6, 56.0], [-3.4, 56.02], [-2.7, 56.2], [-2.6, 56.55], [-2.1, 57.0], [-1.8, 57.5], [-2.0, 57.7], [-3.5, 57.68],
  [-4.2, 57.5], [-4.1, 57.9], [-1.5, 58.3], [-6.6, 58.3], [-6.6, 57.6], [-5.7, 57.2], [-5.6, 56.6], [-5.6, 56.0], [-4.9, 55.7], [-4.6, 55.5], [-4.9, 55.0],
  [-5.0, 54.7], [-4.4, 54.7], [-3.6, 54.9], [-3.3, 54.6], [-3.6, 54.4], [-3.0, 54.1], [-3.05, 53.6], [-3.1, 53.3], [-3.6, 53.3], [-4.3, 53.4], [-4.7, 52.8],
  [-4.1, 52.5], [-4.3, 52.0], [-5.2, 51.85], [-4.9, 51.6], [-4.2, 51.55], [-3.3, 51.45], [-2.7, 51.5], [-3.0, 51.22], [-3.7, 51.2], [-4.2, 51.15],
  [-4.6, 51.0], [-5.0, 50.6], [-5.7, 50.05]];
const RIVERS: LL[] = [
  [[0.25, 49.45], [1.1, 49.4], [1.5, 49.1], [2.0, 48.95], [2.35, 48.86], [2.9, 48.55], [3.5, 48.5], [4.07, 48.3], [4.6, 47.8]],          // Seine
  [[0.85, 40.7], [0.4, 41.2], [-0.4, 41.5], [-0.88, 41.65], [-1.6, 42.06], [-2.4, 42.5], [-3.2, 42.9]],                                // Ebro
  [[4.7, 43.4], [4.8, 44.5], [4.85, 45.75], [4.83, 46.3], [4.85, 46.78], [5.0, 47.3], [5.6, 47.7]],                                    // Rhône, Saône
  [[-2.15, 47.28], [-1.55, 47.21], [-0.95, 47.36], [-0.55, 47.38], [0.1, 47.3], [0.69, 47.4], [1.35, 47.6], [1.9, 47.9], [2.5, 47.7], [2.95, 47.3], [3.15, 46.9]], // Loire
  [[-1.1, 45.62], [-0.75, 45.25], [-0.58, 44.84], [-0.1, 44.5], [0.3, 44.3], [0.62, 44.2], [1.1, 43.85], [1.44, 43.6], [1.0, 43.3], [0.7, 43.05]],
  [[-0.65, 45.05], [-0.2, 44.88], [0.45, 44.85], [0.95, 44.88], [1.6, 45.0], [2.2, 45.35], [2.5, 45.6]],
  [[-1.18, 46.0], [-0.7, 45.85], [-0.2, 45.7], [0.16, 45.65], [0.3, 45.95], [0.25, 46.1]],
  [[0.6, 47.38], [0.55, 46.9], [0.34, 46.58], [0.2, 46.3]],
  [[-1.9, 51.7], [-1.25, 51.75], [-1.12, 51.6], [-0.6, 51.48], [-0.12, 51.5], [0.6, 51.48]],                                            // Thames
  [[-3.0, 52.5], [-2.25, 52.2], [-2.24, 51.86], [-2.6, 51.6]],                                                                          // Severn
  [[-1.0, 54.0], [-1.08, 53.96], [-0.9, 53.7], [-0.7, 53.65]],                                                                          // Ouse
  [[-2.5, 41.8], [-3.7, 41.6], [-4.72, 41.65], [-5.5, 41.5], [-6.6, 41.1]],                                                             // Duero
  [[-1.8, 40.4], [-3.0, 40.1], [-4.02, 39.86], [-5.0, 39.9], [-6.6, 39.6]],                                                             // Tagus
  [[-3.9, 56.12], [-3.43, 56.4], [-3.2, 56.4]],                                                                                          // Tay/Forth
  [[7.65, 45.07], [8.2, 45.1], [8.9, 45.05], [9.7, 45.1], [10.4, 45.0], [11.2, 44.95], [11.8, 44.95], [12.35, 44.95]],                    // Po
  [[11.9, 43.75], [11.25, 43.77], [10.8, 43.7], [10.3, 43.68]],                                                                         // Arno
  [[12.1, 43.3], [12.4, 42.8], [12.5, 42.2], [12.47, 41.9], [12.25, 41.73]],                                                             // Tiber
  [[-3.6, 37.9], [-4.78, 37.88], [-5.4, 37.6], [-5.98, 37.39], [-6.25, 36.9]],                                                           // Guadalquivir
  [[-3.2, 39.0], [-4.5, 38.95], [-5.9, 38.9], [-6.97, 38.88], [-7.4, 38.5], [-7.45, 37.6], [-7.4, 37.2]],                               // Guadiana
];
type MapView = { cx: number; cy: number; z: number };
/** the camera: centre in world coordinates and a zoom over the whole-map fit */
export const view: MapView = { cx: MW / 2, cy: MH / 2, z: 1 };
export function centreOn(lon: number, lat: number, z = view.z) { const p = px(lon, lat); view.cx = p.x; view.cy = p.y; view.z = z; }

let cache: { key: string; img: HTMLCanvasElement } | undefined;
function inPoly(x: number, y: number, poly: { x: number; y: number }[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
const P = (l: LL) => l.map(([lo, la]) => px(lo, la));
const ATLP = P(ATL), MEDP = P(MED), NORTHP = P(NORTH), BRITP = P(BRITAIN), IRLP = P(IRELAND), ISLP = ISLANDS.map(P);
const sea = (x: number, y: number) => (inPoly(x, y, MEDP) && !ISLP.some(q => inPoly(x, y, q))) || inPoly(x, y, ATLP) || (inPoly(x, y, NORTHP) && !inPoly(x, y, BRITP) && !inPoly(x, y, IRLP)) || x < 0 || y < 0 || x > MW || y > MH;
const mountains = (x: number, y: number) => { const p = px(-1.8, 43.0), q = px(3.1, 42.45); if (x < p.x - 20 || x > q.x) return false; const ly = p.y + (q.y - p.y) * ((x - p.x) / (q.x - p.x)); return Math.abs(y - ly) < 22; };

export function colorOf(k: County, mode: MapMode): string {
  const h = C(k.holder);
  if (mode === 'holder') return G.houses[h.house].color;
  if (mode === 'culture') return CULTURES[k.culture]?.color ?? '#999';
  if (mode === 'duchy') { const t = G.titles.find(t => t.tier === 3 && t.dejure.includes(k.id)); return t ? t.color : '#b8ad97'; }
  if (mode === 'opinion') {
    if (k.holder === G.player) return '#e9c46a';
    const o = opinion(k.holder, G.player);
    return o >= 0 ? `hsl(110 ${30 + o / 2}% ${62 - o / 5}%)` : `hsl(4 ${30 - o / 2}% ${62 + o / 6}%)`;
  }
  // realm: the highest lord below the crown
  let c = h, g = 0;
  while (c.liege !== undefined && tierOf(c.liege) < 4 && g++ < 8) c = C(c.liege);
  return G.houses[c.house].color;
}

/** the whole map at a fixed resolution. Ownership (which seat is nearest each pixel) never changes,
 *  so it is computed once; only the colours are repainted when holdings change. */
const RS = 1.4;
let owners: { n: number; own: Int16Array; sea: Uint8Array } | undefined;
function ownership() {
  if (owners && owners.n === G.counties.length) return owners;
  const w = Math.round(MW * RS), h = Math.round(MH * RS);
  const own = new Int16Array(w * h), seaM = new Uint8Array(w * h);
  const sites = G.counties.map(k => px(k.lon, k.lat));
  // a lordship's ground belongs to the county it lies in, so its pin always sits inside that county
  const parentIx = G.counties.map((k, i) => k.within === undefined ? i : G.counties.findIndex(x => x.id === k.within));
  // bucket sites into a coarse grid so each pixel checks only nearby seats
  const CELL = 75, gw = Math.ceil(MW / CELL), gh = Math.ceil(MH / CELL);
  const grid: number[][] = Array.from({ length: gw * gh }, () => []);
  sites.forEach((s, i) => { const gx = Math.floor(s.x / CELL), gy = Math.floor(s.y / CELL); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = gx + dx, Y = gy + dy; if (X >= 0 && Y >= 0 && X < gw && Y < gh) grid[Y * gw + X].push(i); } });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const wx = x / RS, wy = y / RS, i = y * w + x;
    if (sea(wx, wy)) { own[i] = -1; seaM[i] = 1; continue; }
    const cand = grid[Math.min(gh - 1, Math.floor(wy / CELL)) * gw + Math.min(gw - 1, Math.floor(wx / CELL))];
    let best = -2, bd = 110 * 110;
    for (const j of cand) { const dx = sites[j].x - wx, dy = sites[j].y - wy; const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = j; } }
    own[i] = best >= 0 ? parentIx[best] : best;
  }
  return (owners = { n: G.counties.length, own, sea: seaM });
}
function render(mode: MapMode) {
  const key = mode + G.counties.map(k => k.holder + ':' + C(k.holder).liege).join(',') + G.titles.map(t => `${t.holder}-${t.dejure.length}`).join() + (mode === 'opinion' ? G.turn + ':' + G.player : '');
  if (cache?.key === key) return cache.img;
  const { own } = ownership();
  const w = Math.round(MW * RS), h = Math.round(MH * RS);
  const cv = cache?.img ?? document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d')!; const img = ctx.createImageData(w, h);
  const cols = G.counties.map(k => hexOf(colorOf(k, mode)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, o = i * 4, a = own[i];
    if (a === -1) { const n = (Math.sin(x / RS * .9 + y / RS * .3) + 1) * 3; img.data[o] = 58 + n; img.data[o + 1] = 92 + n; img.data[o + 2] = 112 + n; img.data[o + 3] = 255; continue; }
    if (a === -2) { const n = (x * 7 + y * 13) % 5; img.data[o] = 196 - n; img.data[o + 1] = 187 - n; img.data[o + 2] = 165 - n; img.data[o + 3] = 255; continue; }
    const [r, g, b] = cols[a]; const shade = mountains(x / RS, y / RS) ? 0.78 : 1;
    img.data[o] = r * shade; img.data[o + 1] = g * shade; img.data[o + 2] = b * shade; img.data[o + 3] = 255;
  }
  // borders and coasts
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, a = own[i]; if (a < 0) continue;
    const r = own[i + 1], d = own[i + w];
    const edge = (n: number) => n !== a && n >= 0;
    if (edge(r) || edge(d)) {
      const nb = edge(r) ? r : d;
      const realmEdge = cols[a].join() !== cols[nb].join();
      const o = i * 4; const f = realmEdge ? 0.35 : 0.72;
      img.data[o] *= f; img.data[o + 1] *= f; img.data[o + 2] *= f;
    }
    if (own[i - 1] === -1 || own[i + 1] === -1 || own[i - w] === -1 || own[i + w] === -1) { const o = i * 4; img.data[o] = 70; img.data[o + 1] = 58; img.data[o + 2] = 40; }
  }
  ctx.putImageData(img, 0, 0);
  ctx.setTransform(RS, 0, 0, RS, 0, 0);
  ctx.strokeStyle = 'rgba(60,96,120,.85)'; ctx.lineWidth = 1.6; ctx.lineJoin = ctx.lineCap = 'round';
  for (const r of RIVERS) { ctx.beginPath(); r.forEach(([lo, la], i) => { const p = px(lo, la); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }); ctx.stroke(); }
  ctx.fillStyle = 'rgba(70,55,40,.35)';
  for (let lo = -1.6; lo < 3.0; lo += 0.2) {
    const p = px(lo, 43.0 - (lo + 1.8) * 0.112 + Math.sin(lo * 7) * .06);
    ctx.beginPath(); ctx.moveTo(p.x - 7, p.y + 6); ctx.lineTo(p.x, p.y - 6); ctx.lineTo(p.x + 7, p.y + 6); ctx.fill();
  }
  cache = { key, img: cv };
  return cv;
}

function hexOf(c: string): [number, number, number] {
  const cv = hexOf.cv ??= document.createElement('canvas').getContext('2d')!;
  cv.fillStyle = '#000'; cv.fillStyle = c; const v = cv.fillStyle as string;
  if (v.startsWith('#')) return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
  const m = v.match(/\d+/g)!; return [+m[0], +m[1], +m[2]];
}
hexOf.cv = undefined as CanvasRenderingContext2D | undefined;

function camera(W: number, H: number) {
  view.z = Math.max(1, Math.min(6, view.z));
  const sc = Math.min(W / MW, H / MH) * view.z;
  // keep the map on screen
  const halfW = W / sc / 2, halfH = H / sc / 2;
  view.cx = MW <= halfW * 2 ? MW / 2 : Math.max(halfW, Math.min(MW - halfW, view.cx));
  view.cy = MH <= halfH * 2 ? MH / 2 : Math.max(halfH, Math.min(MH - halfH, view.cy));
  return { sc, ox: W / 2 - view.cx * sc, oy: H / 2 - view.cy * sc };
}
export function drawMap(cv: HTMLCanvasElement, mode: MapMode, selected?: number, hover?: number) {
  const r = cv.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
  const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const ctx = cv.getContext('2d')!;
  const { sc, ox, oy } = camera(W, H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#3a5c70'; ctx.fillRect(0, 0, W, H);
  const img = render(mode);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, ox, oy, MW * sc, MH * sc);
  ctx.setTransform(sc, 0, 0, sc, ox, oy);
  const ducal = new Set(G.titles.filter(t => t.holder !== undefined).map(t => t.seat));
  const mine = new Set(countiesOf(G.player).map(k => k.id));
  for (const k of G.counties) {
    const p = px(k.lon, k.lat); const h = k.holdings;
    if (k.within !== undefined) {
      // a lordship: a small keep in its holder's colours
      const hs = G.houses[C(k.holder).house];
      if (k.id === selected || k.id === hover) { ctx.strokeStyle = k.id === selected ? '#fff6c8' : 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(p.x, p.y - 2, 9, 0, 7); ctx.stroke(); }
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(p.x - 3.2, p.y - 4, 7.4, 7.4);
      ctx.fillStyle = hs.color; ctx.strokeStyle = mine.has(k.id) ? '#ffd24a' : '#2a1d10'; ctx.lineWidth = mine.has(k.id) ? 1.4 : .8;
      ctx.beginPath(); ctx.moveTo(p.x - 4, p.y + 3); ctx.lineTo(p.x - 4, p.y - 5); ctx.lineTo(p.x - 2.4, p.y - 5); ctx.lineTo(p.x - 2.4, p.y - 3.5); ctx.lineTo(p.x - .8, p.y - 3.5); ctx.lineTo(p.x - .8, p.y - 5); ctx.lineTo(p.x + .8, p.y - 5); ctx.lineTo(p.x + .8, p.y - 3.5); ctx.lineTo(p.x + 2.4, p.y - 3.5); ctx.lineTo(p.x + 2.4, p.y - 5); ctx.lineTo(p.x + 4, p.y - 5); ctx.lineTo(p.x + 4, p.y + 3); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (k.occupiedBy || G.wars.some(w => w.county === k.id)) { ctx.fillStyle = '#d6332a'; ctx.beginPath(); ctx.moveTo(p.x - 11, p.y - 5); ctx.lineTo(p.x - 6, p.y); ctx.lineTo(p.x - 11, p.y + 5); ctx.fill(); }
      if (sc > 0.9 || k.id === selected || k.id === hover) {
        ctx.font = 'italic 600 7.5px "Alegreya Sans", sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(250,244,228,.8)'; ctx.strokeText(k.seat, p.x, p.y + 11);
        ctx.fillStyle = '#3a2a18'; ctx.fillText(k.seat, p.x, p.y + 11);
      }
      continue;
    }
    const rad = 2.5 + h.town * 1.1;
    if (k.id === selected || k.id === hover) { ctx.strokeStyle = k.id === selected ? '#fff6c8' : 'rgba(255,255,255,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, rad + 8, 0, 7); ctx.stroke(); }
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(p.x + .8, p.y + 1, rad, 0, 7); ctx.fill();
    ctx.fillStyle = '#f4ead2'; ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, 7); ctx.fill(); ctx.stroke();
    if (mine.has(k.id)) { ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(p.x, p.y, rad + 2.5, 0, 7); ctx.stroke(); }
    // glyphs: castle, abbey, port
    let gx = p.x + rad + 2;
    if (h.castle) { ctx.fillStyle = '#4a3a2a'; ctx.fillRect(gx, p.y - 3, 5, 5); ctx.fillRect(gx, p.y - 5, 1.4, 2); ctx.fillRect(gx + 1.8, p.y - 5, 1.4, 2); ctx.fillRect(gx + 3.6, p.y - 5, 1.4, 2); gx += 7; }
    if (h.abbey) { ctx.fillStyle = '#f4ead2'; ctx.fillRect(gx + 1.6, p.y - 5, 1.6, 7); ctx.fillRect(gx, p.y - 3, 5, 1.6); gx += 7; }
    if (h.port) { ctx.strokeStyle = '#1f3d55'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(gx + 2.5, p.y - 0.5, 2.5, 0.2, Math.PI - 0.2); ctx.moveTo(gx + 2.5, p.y - 5); ctx.lineTo(gx + 2.5, p.y + 2); ctx.stroke(); }
    if (ducal.has(k.id)) {
      ctx.fillStyle = '#ffd24a'; ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = .8;
      ctx.beginPath(); const y0 = p.y - rad - 3; ctx.moveTo(p.x - 5, y0); ctx.lineTo(p.x - 5, y0 - 5); ctx.lineTo(p.x - 2.5, y0 - 2.5); ctx.lineTo(p.x, y0 - 6); ctx.lineTo(p.x + 2.5, y0 - 2.5); ctx.lineTo(p.x + 5, y0 - 5); ctx.lineTo(p.x + 5, y0); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    if (k.occupiedBy || G.wars.some(w => w.county === k.id)) { ctx.fillStyle = '#d6332a'; ctx.beginPath(); ctx.moveTo(p.x - rad - 8, p.y - 6); ctx.lineTo(p.x - rad - 2, p.y); ctx.lineTo(p.x - rad - 8, p.y + 6); ctx.fill(); }
    if (C(k.holder).raised !== undefined && countiesOf(k.holder)[0]?.id === k.id) {
      const hs = G.houses[C(k.holder).house];
      ctx.fillStyle = '#2a1d10'; ctx.fillRect(p.x - rad - 6, p.y - rad - 14, 1.4, 14);
      ctx.fillStyle = hs.color; ctx.beginPath(); ctx.moveTo(p.x - rad - 4.6, p.y - rad - 14); ctx.lineTo(p.x - rad + 6, p.y - rad - 11); ctx.lineTo(p.x - rad - 4.6, p.y - rad - 8); ctx.fill();
    }
    if (k.building) { ctx.fillStyle = '#ffffff'; ctx.font = '700 7px sans-serif'; ctx.fillText('⚒', p.x - 3, p.y + rad + 8); }
    ctx.font = `${k.holdings.town >= 3 ? 700 : 600} ${k.holdings.town >= 3 ? 11 : 9.5}px "Alegreya Sans", sans-serif`; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(250,244,228,.85)'; ctx.strokeText(k.seat, p.x, p.y + rad + 11);
    ctx.fillStyle = '#21180f'; ctx.fillText(k.seat, p.x, p.y + rad + 11);
  }
  return { sc, ox, oy };
}

export function countyAt(cv: HTMLCanvasElement, cx: number, cy: number): County | undefined {
  const r = cv.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
  const W = r.width * dpr, H = r.height * dpr; const { sc, ox, oy } = camera(W, H);
  const wx = ((cx - r.left) * dpr - ox) / sc, wy = ((cy - r.top) * dpr - oy) / sc;
  if (sea(wx, wy)) return;
  // a lordship pin under the cursor wins; otherwise the map county whose ground it is
  const pick = 10 / Math.max(1, sc);
  for (const k of G.counties) if (k.within !== undefined) { const p = px(k.lon, k.lat); if ((p.x - wx) ** 2 + (p.y - wy - 1) ** 2 < Math.max(36, pick * pick)) return k; }
  const { own } = ownership(); const w = Math.round(MW * RS);
  const a = own[Math.round(wy * RS) * w + Math.round(wx * RS)];
  return a >= 0 ? G.counties[a] : undefined;
}
