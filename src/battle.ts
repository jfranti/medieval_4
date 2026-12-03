/**
 * Live battle.
 *
 * FORMATIONS: each side fights as a battle line: foot in the centre (a second line held in
 * reserve), archers screening in front, horse on the wings. Units keep a slot in the line,
 * meet the enemy front to front, are solid to each other, and suffer badly in flank or rear.
 *
 * GENERAL (lightweight tactical AI): the commander of an AI side picks ONE plan after the lines
 * dress (assault / shoot-then-advance / receive / hammer-and-anvil) from cheap numbers: strength
 * ratio, archer and horse edge, traits. The plan moves through phases on field events. Every few
 * seconds he makes one small adjustment: commit a reserve, or task an idle horse unit. Units keep
 * their jobs until done. The plan can be thrown over once, in a crisis. All of it is announced.
 *
 * LORDS: every unit is a lord's retinue. A resentful lord hesitates, refuses, or turns his coat.
 */
import { PendingBattle, Army, Character } from './model';
import { G, C, has, opinion, clamp, why } from './core';
import { BattleResult, RetinueOutcome } from './war';

type Kind = 'foot' | 'bow' | 'horse';
type Order = 'line' | 'move' | 'attack' | 'hold';
type Side = 'att' | 'def';
interface Unit {
  id: number; side: Side; lord: number; kind: Kind; men: number; start: number;
  x: number; y: number; tx: number; ty: number; face: number; target?: number;
  order: Order; slotY: number; slotX: number; reserve: boolean;
  morale: number; routing: boolean; gone: boolean;
  hesitate: number; refused: boolean; defected: boolean; charged: boolean; kills: number; meleeTime: number;
  lordFate?: 'killed' | 'captured' | 'wounded'; reload: number; wing: -1 | 1; flankStage: number; task?: string;
}
interface Float { x: number; y: number; text: string; t: number; color: string }
interface Arrow { x: number; y: number; tx: number; ty: number; t: number }

const W = 1000, H = 620;
const SPEED: Record<Kind, number> = { foot: 24, bow: 24, horse: 60 };
const ATK: Record<Kind, number> = { foot: 1, bow: 0.45, horse: 1.5 };
const DEF: Record<Kind, number> = { foot: 1.15, bow: 0.7, horse: 0.9 };
const DEPTH = 14;
const front = (u: Unit) => clamp(Math.sqrt(u.start) * 1.9, 26, 62);
const dirOf = (s: Side) => (s === 'att' ? 1 : -1);
const other = (s: Side): Side => (s === 'att' ? 'def' : 'att');
const SECTORS = 3;
const sectorOf = (y: number) => clamp(Math.floor(y / (H / SECTORS)), 0, SECTORS - 1);
const SECTOR_NAME = ['left', 'centre', 'right'];

/**
 * The commander's mind for one side, in three layers:
 *  PLAN       chosen once, after the lines are dressed; it can be thrown over at most once, in a crisis
 *  PHASES     steps inside the plan, moved on by events on the field (contact, archers spent, enemy wavering)
 *  ADJUSTMENT every few seconds: commit one reserve, or give one idle horse unit a job. A unit keeps
 *             its job until the job is done; nothing is re-shuffled just because the clock ticked.
 */
type PlanKind = 'assault' | 'shoot' | 'receive' | 'anvil';
interface Plan { kind: PlanKind; phase: 0 | 1 | 2; why: string; shooting?: number }
const PLAN_NAME: Record<PlanKind, string> = {
  assault: 'a general advance', shoot: 'to let the archers thin the enemy before advancing',
  receive: 'to stand and receive the enemy', anvil: 'to pin the enemy with the foot and strike with the horse',
};

class General {
  plan?: Plan; replanned = false; startRatio = 1;
  next = 3;
  said = new Set<string>();
  constructor(public side: Side, public cmdr: Character, public b: Battle) {}
  /** a good commander checks the field more often, never so often that the army is jerked about */
  get interval() { return clamp(6 - this.cmdr.skills.martial * 0.2, 3, 6); }
  men(us: Unit[]) { return us.reduce((s, u) => s + u.men, 0); }

  /** called each adjustment tick */
  think() {
    const b = this.b, me = this.side, foe = other(me);
    const mine = b.active(me), theirs = b.active(foe);
    const ratio = this.men(mine) / Math.max(1, this.men(theirs));
    if (!this.plan) { this.choosePlan(mine, theirs, ratio); return; }
    if (!this.replanned && b.t > 20 && ratio < this.startRatio * 0.6 && ratio < 0.8) this.crisis(ratio);
    this.advancePhase(mine, theirs);
    this.adjustReserve(mine, theirs);
    this.adjustHorse(mine, theirs);
  }

  choosePlan(mine: Unit[], theirs: Unit[], ratio: number) {
    const c = this.cmdr, m = c.skills.martial;
    const kind = (k: Kind, us: Unit[]) => this.men(us.filter(u => u.kind === k));
    const bowEdge = kind('bow', mine) / Math.max(1, kind('bow', theirs));
    const horseEdge = kind('horse', mine) / Math.max(1, kind('horse', theirs));
    // a poor general sometimes simply doesn't see the advantage he has
    const sees = (p: number) => Math.random() < clamp(0.35 + m * 0.05, 0.35, 1) * p;
    let k: PlanKind = 'assault', why = 'he sees nothing to gain by waiting';
    if ((has(c, 'wrathful') || has(c, 'proud')) && m < 10) { k = 'assault'; why = 'he is impatient for the fight'; }
    else if (this.side === 'def' && ratio < 0.85) { k = 'receive'; why = 'he is outnumbered'; }
    else if (bowEdge > 1.4 && ratio > 0.7 && sees(1)) { k = 'shoot'; why = 'he has the better archers'; }
    else if (horseEdge > 1.4 && kind('horse', mine) >= 40 && sees(1)) { k = 'anvil'; why = 'he has the stronger horse'; }
    else if (has(c, 'craven') || (has(c, 'calm') && ratio < 1)) { k = 'receive'; why = 'he will not risk the first move'; }
    this.plan = { kind: k, phase: 0, why }; this.startRatio = ratio;
    const L = this.b.line[this.side]; L.advance = k !== 'receive'; L.stopAt = k === 'shoot' ? 210 : 55;
    this.announce(`${c.name}'s plan: ${PLAN_NAME[k]} (${why}).`);
  }

  /** phases move on events, not on time */
  advancePhase(mine: Unit[], theirs: Unit[]) {
    const p = this.plan!, b = this.b, L = b.line[this.side];
    const engaged = mine.some(u => u.kind === 'foot' && b.contact(u));
    const fleeing = this.men(b.units.filter(u => u.side !== this.side && !u.gone && u.routing));
    const wavering = fleeing > 0.25 * (fleeing + this.men(theirs)) || theirs.reduce((s, u) => s + u.morale * u.men, 0) / Math.max(1, this.men(theirs)) < 40;
    const go = (phase: 1 | 2, text: string, advance = true) => { p.phase = phase; L.advance = advance; L.stopAt = 55; this.announce(`${this.cmdr.name} ${text}`); };
    if (p.kind === 'shoot' && p.phase === 0) {
      const myBows = mine.filter(u => u.kind === 'bow').length;
      const enemyClose = theirs.some(e => e.kind !== 'horse' && Math.abs(e.x - L.x) < 140);
      const inRange = mine.some(u => u.kind === 'bow' && theirs.some(e => Math.hypot(e.x - u.x, e.y - u.y) < 180));
      if (inRange && !p.shooting) { p.shooting = b.t; this.announce(`${this.cmdr.name}'s archers halt in range and loose.`); }
      if (!myBows) go(1, 'has lost his archers and orders the advance.');
      else if (enemyClose) go(1, 'sees the enemy come on and meets them.');
      else if ((p.shooting && b.t - p.shooting > 30) || b.t > 100 || wavering) go(1, 'judges the enemy thinned enough: the line advances.');
    }
    if (p.kind === 'receive' && p.phase === 0 && (wavering || (b.t > 120 && !engaged)))
      go(1, wavering ? 'sees the enemy waver and orders the counter-attack!' : 'tires of waiting and advances.');
    if (p.kind === 'anvil' && p.phase === 0 && engaged) { p.phase = 1; this.announce(`The foot are locked: ${this.cmdr.name} sends the horse round the flank.`); }
    if (p.phase < 2 && wavering && p.kind !== 'receive' && L.advance) { p.phase = 2; this.announce(`${this.cmdr.name} presses the whole line forward.`); }
  }

  /** the one permitted re-plan: the battle is going badly enough to throw the plan away */
  crisis(ratio: number) {
    const c = this.cmdr, L = this.b.line[this.side]; this.replanned = true;
    if (has(c, 'brave') || has(c, 'wrathful')) { this.plan = { kind: 'assault', phase: 2, why: 'all or nothing' }; L.advance = true; L.stopAt = 55; this.announce(`${c.name} throws away the plan and leads everything forward: all or nothing!`); }
    else { this.plan = { kind: 'receive', phase: 0, why: 'losing' }; L.advance = false; L.stopAt = 55; L.x -= dirOf(this.side) * 40; this.announce(`${c.name} abandons the plan and falls back to hold what he can.`); }
    void ratio;
  }

  /** commit at most one reserve per tick, to the sector under the worst strain */
  adjustReserve(mine: Unit[], theirs: Unit[]) {
    const reserves = mine.filter(u => u.reserve);
    if (!reserves.length || !mine.some(u => this.b.contact(u))) return;
    const press = [0, 1, 2].map(s => {
      const own = mine.filter(u => !u.reserve && u.kind === 'foot' && sectorOf(u.slotY) === s);
      const en = theirs.filter(u => sectorOf(u.y) === s);
      const morale = own.length ? own.reduce((a, u) => a + u.morale, 0) / own.length : 0;
      return { s, p: this.men(en) / Math.max(30, this.men(own)) + (own.length ? (60 - morale) / 40 : 1) };
    }).sort((a, z) => z.p - a.p)[0];
    if (press.p < 1.4) return;
    const y = (press.s + 0.5) * H / SECTORS;
    const r = reserves.sort((a, z) => Math.abs(a.slotY - y) - Math.abs(z.slotY - y))[0];
    r.reserve = false; r.slotX = -dirOf(this.side) * 20; r.slotY = clamp(y, 40, H - 40);
    this.announce(`${this.cmdr.name} commits ${C(r.lord).name}'s men to the ${this.sectorName(press.s)}.`);
  }

  /** horse keep their job until it is done; only idle horse get a new one */
  adjustHorse(mine: Unit[], theirs: Unit[]) {
    const p = this.plan!;
    const released = p.kind === 'assault' || p.phase >= 1 || this.b.t > 45;
    for (const h of mine.filter(u => u.kind === 'horse' && !this.b.contact(u))) {
      if (this.b.mine(h) && h.order !== 'line') continue;            // the player has given this unit orders
      const t = h.target !== undefined ? this.b.units[h.target] : undefined;
      const done = !t || t.gone || t.side === h.side || (t.routing && h.task !== 'pursue') || (h.task === 'pursue' && Math.abs(t.x - W / 2) > W / 2 - 40);
      // the one interruption: enemy horse riding at our foot or archers, and this unit is merely chasing fugitives
      const threat = theirs.find(e => e.kind === 'horse' && !e.routing && mine.some(m => m.kind !== 'horse' && Math.hypot(e.x - m.x, e.y - m.y) < 160));
      if (!done && !(threat && h.task === 'pursue')) continue;
      const job = threat ? { t: threat, task: 'screen' } : released ? this.horseJob(h, theirs) : undefined;
      h.target = job?.t.id; h.task = job?.task; h.flankStage = 0;
      if (job && job.task !== 'pursue') this.announce(`${C(h.lord).name}'s horse ${job.task === 'screen' ? 'rides to meet the enemy horse' : job.task === 'archers' ? 'rides for the enemy archers' : 'swings round to strike the flank'}.`);
      return;                                                         // one new job per tick: the army moves in steps
    }
  }
  horseJob(h: Unit, theirs: Unit[]): { t: Unit; task: string } | undefined {
    const b = this.b, d = (u: Unit) => Math.hypot(u.x - h.x, u.y - h.y);
    const fleeing = b.units.filter(e => e.side !== h.side && e.routing && !e.gone).sort((a, z) => d(a) - d(z))[0];
    if (fleeing && d(fleeing) < 220) return { t: fleeing, task: 'pursue' };
    const exposed = theirs.filter(e => e.kind === 'bow' && !theirs.some(f => f.kind === 'foot' && Math.abs(f.y - e.y) < 50 && Math.abs(f.x - e.x) < 60)).sort((a, z) => d(a) - d(z))[0];
    if (exposed) return { t: exposed, task: 'archers' };
    const pinned = theirs.filter(e => e.kind === 'foot' && b.contact(e)).sort((a, z) => (h.wing < 0 ? a.y - z.y : z.y - a.y))[0];
    if (pinned) return { t: pinned, task: 'flank' };
    return undefined;
  }
  sectorName(s: number) { return this.side === 'att' ? SECTOR_NAME[s] : SECTOR_NAME[2 - s]; }
  announce(s: string) { if (this.said.has(s)) return; this.said.add(s); this.b.log(s); }
}

export class Battle {
  units: Unit[] = []; floats: Float[] = []; arrows: Arrow[] = [];
  t = 0; speed = 1; paused = false; done = false;
  line: Record<Side, { x: number; advance: boolean; stopAt: number }> = { att: { x: 150, advance: false, stopAt: 55 }, def: { x: W - 150, advance: false, stopAt: 55 } };
  generals: Partial<Record<Side, General>> = {};
  sel = new Set<number>(); mySide: Side; commander: number;
  canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; raf = 0; last = 0;
  drag?: { x0: number; y0: number; x1: number; y1: number };
  trees: { x: number; y: number; r: number }[] = [];
  onEnd: (r: BattleResult) => void; onInfo: (html: string) => void;
  feed: string[] = [];

  constructor(public pb: PendingBattle, root: HTMLElement | null, onEnd: (r: BattleResult) => void, onInfo: (html: string) => void) {
    this.onEnd = onEnd; this.onInfo = onInfo;
    const inAtt = pb.attackers.leader === G.player || pb.attackers.retinues.some(r => r.lord === G.player);
    this.mySide = inAtt ? 'att' : 'def';
    this.commander = (inAtt ? pb.attackers : pb.defenders).leader;
    this.canvas = (root ? document.createElement('canvas') : null) as HTMLCanvasElement;
    if (root) { this.canvas.className = 'bf'; root.appendChild(this.canvas); this.ctx = this.canvas.getContext('2d')!; }
    else this.ctx = null as unknown as CanvasRenderingContext2D;
    let s = 1234;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) { const top = r() < 0.5; this.trees.push({ x: r() * W, y: top ? r() * 50 : H - r() * 50, r: 8 + r() * 14 }); }
    this.deploy(pb.attackers, 'att'); this.deploy(pb.defenders, 'def');
    // every side not personally commanded by the player gets a general
    for (const side of ['att', 'def'] as Side[]) {
      const leader = side === 'att' ? pb.attackers.leader : pb.defenders.leader;
      if (!(side === this.mySide && this.commander === G.player)) this.generals[side] = new General(side, C(leader), this);
    }
    if (root) { this.bind(); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
    for (const u of this.units) {
      const L = C(u.lord);
      if (u.kind !== 'bow' && has(L, 'proud') && (has(L, 'brave') || has(L, 'wrathful')) && Math.random() < 0.4) {
        u.order = 'attack'; const e = this.nearestEnemy(u); if (e) u.target = e.id;
        this.say(u, `${L.name} charges without orders!`, '#ffcf5a'); this.log(`${L.name} charges without orders!`);
      }
    }
  }

  /** draw up the army: horse on the wings, foot in the centre with a reserve, archers screening */
  deploy(a: Army, side: Side) {
    const dir = dirOf(side);
    const parts: Unit[] = [];
    let id = this.units.length;
    for (const r of a.retinues) {
      const foot = Math.max(0, r.men - r.cav - r.arch);
      for (const [k, m] of [['foot', foot], ['bow', r.arch], ['horse', r.cav]] as [Kind, number][]) {
        if (m < 12) continue;
        const L = C(r.lord);
        const morale = 70 + (r.ready ? 8 : 0) + (has(L, 'brave') ? 15 : 0) - (has(L, 'craven') ? 15 : 0) + clamp(opinion(r.lord, a.leader) / 5, -10, 10);
        parts.push({
          id: id++, side, lord: r.lord, kind: k, men: Math.round(m), start: Math.round(m), x: 0, y: 0, tx: 0, ty: 0,
          face: dir > 0 ? 0 : Math.PI, order: 'line', slotX: 0, slotY: 0, reserve: false, morale, routing: false, gone: false,
          hesitate: 0, refused: false, defected: false, charged: false, kills: 0, meleeTime: 0, reload: Math.random(), wing: 1, flankStage: 0,
        });
      }
    }
    const foot = parts.filter(u => u.kind === 'foot').sort((a, b) => b.men - a.men);
    const horse = parts.filter(u => u.kind === 'horse').sort((a, b) => b.men - a.men);
    const bows = parts.filter(u => u.kind === 'bow');
    const first: Unit[] = [], second: Unit[] = [];
    let width = 0;
    for (const u of foot) { if (width + front(u) + 8 < (H - 140) * 0.72 || !first.length) { first.push(u); width += front(u) + 8; } else second.push(u); }
    const fan = (arr: Unit[]) => { const out: Unit[] = []; arr.forEach((u, i) => (i % 2 ? out.push(u) : out.unshift(u))); return out; };
    const place = (arr: Unit[], dx: number, gap: number) => {
      const tot = arr.reduce((s, u) => s + front(u) + gap, 0);
      let y = H / 2 - tot / 2;
      for (const u of arr) { u.slotY = y + (front(u) + gap) / 2; u.slotX = dx; y += front(u) + gap; }
      return { top: H / 2 - tot / 2, bottom: H / 2 + tot / 2 };
    };
    const span = place(fan(first), 0, 8);
    place(fan(second), -dir * 70, 14); second.forEach(u => (u.reserve = true));
    place(bows, dir * 45, 6);
    // horse on the wings; when a wing runs out of field, the next squadrons form up in column behind it
    const wing = { up: { y: span.top - 14, col: 0 }, down: { y: span.bottom + 14, col: 0 } };
    horse.forEach((u, i) => {
      const w = i % 2 === 0 ? wing.up : wing.down, sgn = i % 2 === 0 ? -1 : 1;
      if (sgn < 0 ? w.y - front(u) < 24 : w.y + front(u) > H - 24) { w.col++; w.y = sgn < 0 ? span.top - 14 : span.bottom + 14; }
      u.wing = sgn as -1 | 1; u.slotY = w.y + sgn * front(u) / 2; w.y += sgn * (front(u) + 10);
      u.slotX = -dir * (10 + w.col * 34);
    });
    const lx = this.line[side].x;
    for (const u of parts) { u.x = u.tx = lx + u.slotX; u.y = u.ty = u.slotY; this.units.push(u); }
  }

  // ------------------------------------------------------------------------ input
  bind() {
    const c = this.canvas;
    const toWorld = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    c.addEventListener('pointerdown', e => { const p = toWorld(e); this.drag = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; });
    c.addEventListener('pointermove', e => { if (this.drag) { const p = toWorld(e); this.drag.x1 = p.x; this.drag.y1 = p.y; } });
    c.addEventListener('pointerup', e => {
      const d = this.drag; this.drag = undefined; if (!d) return;
      const p = toWorld(e);
      if (Math.abs(d.x1 - d.x0) > 12 || Math.abs(d.y1 - d.y0) > 12) {
        if (!e.shiftKey) this.sel.clear();
        for (const u of this.units) if (this.mine(u) && u.x > Math.min(d.x0, d.x1) && u.x < Math.max(d.x0, d.x1) && u.y > Math.min(d.y0, d.y1) && u.y < Math.max(d.y0, d.y1)) this.sel.add(u.id);
        this.info(); return;
      }
      const hit = this.unitAt(p.x, p.y);
      if (hit && this.mine(hit)) { if (!e.shiftKey) this.sel.clear(); this.sel.add(hit.id); this.info(); return; }
      if (!this.sel.size) { if (hit) this.info(hit); return; }
      if (hit && hit.side !== this.mySide) this.order(u => { u.target = hit.id; u.order = 'attack'; u.flankStage = 1; });
      else {
        const sel = [...this.sel].map(i => this.units[i]);
        const cx = sel.reduce((s, u) => s + u.x, 0) / sel.length, cy = sel.reduce((s, u) => s + u.y, 0) / sel.length;
        this.order(u => { u.target = undefined; u.order = 'move'; u.tx = clamp(p.x + (u.x - cx), 12, W - 12); u.ty = clamp(p.y + (u.y - cy), 12, H - 12); });
      }
    });
    c.addEventListener('contextmenu', e => e.preventDefault());
  }
  mine(u: Unit) {
    if (u.side !== this.mySide || u.gone || u.routing || u.defected) return false;
    return this.commander === G.player || u.lord === G.player;
  }
  unitAt(x: number, y: number) { return this.units.filter(u => !u.gone).find(u => Math.abs(u.x - x) < 16 && Math.abs(u.y - y) < Math.max(14, front(u) / 2)); }

  /** orders pass through each lord's will */
  order(fn: (u: Unit) => void) {
    for (const id of this.sel) {
      const u = this.units[id]; if (!this.mine(u)) continue;
      if (u.lord === this.commander || u.lord === G.player) { fn(u); continue; }
      const L = C(u.lord); const op = opinion(u.lord, this.commander);
      const obey = clamp(0.6 + op / 90 + (has(L, 'calm') ? 0.1 : 0) - (has(L, 'proud') ? 0.1 : 0), 0.1, 1);
      if (Math.random() < obey) { fn(u); u.refused = false; continue; }
      if (op < -30 && !has(L, 'honest')) { u.refused = true; u.order = 'hold'; this.say(u, `${L.name} refuses the order`, '#ff7a6a'); this.log(`${L.name} refused your order (opinion ${op}).`); continue; }
      u.hesitate = 2 + Math.random() * 3; fn(u); this.say(u, `${L.name} hesitates…`, '#ffd28a');
    }
  }
  command(cmd: 'advance' | 'hold' | 'all' | 'line') {
    if (cmd === 'all') { this.sel = new Set(this.units.filter(u => this.mine(u)).map(u => u.id)); this.info(); return; }
    const L = this.line[this.mySide];
    if (cmd === 'advance') { L.advance = true; this.order(u => { u.order = 'line'; u.target = undefined; }); }
    if (cmd === 'hold') { L.advance = false; this.order(u => { u.order = 'line'; u.target = undefined; }); }
    if (cmd === 'line') {
      const sel = [...this.sel].map(i => this.units[i]).filter(u => this.mine(u));
      if (sel.length) L.x = sel.reduce((s, u) => s + u.x - u.slotX, 0) / sel.length;
      L.advance = false; this.order(u => { u.order = 'line'; u.target = undefined; });
    }
  }

  // ------------------------------------------------------------------------ sim
  loop = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000) * this.speed; this.last = now;
    if (!this.paused && !this.done) for (let i = 0; i < 2; i++) this.step(dt / 2);
    this.draw();
    if (!this.done) this.raf = requestAnimationFrame(this.loop);
  };
  active(side: Side) { return this.units.filter(u => u.side === side && !u.gone && !u.routing); }
  nearestEnemy(u: Unit, maxD = 1e9, lane = false) {
    let best: Unit | undefined, bd = maxD;
    for (const e of this.units) {
      if (e.side === u.side || e.gone) continue;
      if (lane && Math.abs(e.y - u.y) > (front(u) + front(e)) / 2 + 25) continue;
      const d = Math.hypot(e.x - u.x, e.y - u.y) + (e.routing ? 150 : 0);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  step(dt: number) {
    this.t += dt;
    for (const g of Object.values(this.generals)) if (g && this.t >= g.next) { g.next = this.t + g.interval; g.think(); }
    const men = (s: Side) => this.active(s).reduce((a, u) => a + u.men, 0);
    const ma = men('att'), md = men('def');
    for (const side of ['att', 'def'] as const) {
      const L = this.line[side]; if (!L.advance) continue;
      const foes = this.active(other(side)).filter(u => u.kind !== 'horse');
      const nearest = foes.reduce((m, e) => Math.min(m, Math.abs(e.x - L.x)), 1e9);
      if (nearest > L.stopAt) L.x = clamp(L.x + dirOf(side) * SPEED.foot * dt, 60, W - 60);
    }
    for (const u of this.units) {
      if (u.gone) continue;
      if (u.hesitate > 0) { u.hesitate -= dt; continue; }
      const L = C(u.lord); const dir = dirOf(u.side);
      const leader = u.side === 'att' ? this.pb.attackers.leader : this.pb.defenders.leader;
      const losing = (u.side === 'att' ? ma / Math.max(1, md) : md / Math.max(1, ma)) < 0.75;
      if (!u.defected && u.lord !== leader && losing && !u.routing && !has(L, 'honest') && opinion(u.lord, leader) < -40 && Math.random() < dt * 0.04) {
        for (const v of this.units) if (v.lord === u.lord && !v.gone) { v.defected = true; v.side = other(v.side); v.target = undefined; v.order = 'attack'; this.sel.delete(v.id); }
        this.say(u, `${L.name} TURNS HIS COAT!`, '#ff4b4b'); this.log(`${L.name} betrayed ${C(leader).name} and switched sides!`);
      }
      const breakAt = has(L, 'craven') ? 45 : has(L, 'brave') ? 18 : 28;
      if (!u.routing && u.morale < breakAt) { u.routing = true; u.target = undefined; this.say(u, `${L.name}'s ${u.kind === 'horse' ? 'horse' : u.kind === 'bow' ? 'archers' : 'men'} break!`, '#ff9a6a'); }
      if (u.routing) {
        u.tx = u.side === 'att' ? -60 : W + 60; u.ty = u.y; u.morale += dt * 1.5;
        if (u.x < -30 || u.x > W + 30) { u.gone = true; continue; }
        if (u.morale > breakAt + 25 && Math.random() < dt * 0.1) { u.routing = false; u.order = 'line'; this.say(u, `${L.name} rallies`, '#cfe9a0'); }
      } else if (!this.mine(u) || u.order === 'line') this.think(u, dir);
      else if (u.order === 'attack') this.attackMove(u);
      else if (u.order === 'hold') { u.tx = u.x; u.ty = u.y; }
      else if (u.order === 'move' && Math.hypot(u.tx - u.x, u.ty - u.y) < 4) u.order = 'hold';
      if (u.kind === 'bow' && !u.routing) { const e = this.archerTarget(u); if (e) this.shoot(u, e, dt); }
      const contact = this.contact(u);
      const dx = u.tx - u.x, dy = u.ty - u.y, dist = Math.hypot(dx, dy);
      const sp = SPEED[u.kind] * (u.routing ? 1.35 : 1) * (u.reserve ? 0.9 : 1);
      if (dist > 1.5 && (!contact || u.routing)) {
        u.x += dx / dist * Math.min(dist, sp * dt); u.y += dy / dist * Math.min(dist, sp * dt);
        u.face = u.routing ? Math.atan2(dy, dx) : turn(u.face, dist > 30 ? Math.atan2(dy, dx) : (dir > 0 ? 0 : Math.PI), dt * 3);
      } else if (contact) u.face = turn(u.face, Math.atan2(contact.y - u.y, contact.x - u.x), dt * 2);
      if (!u.routing) { u.x = clamp(u.x, 14, W - 14); u.y = clamp(u.y, 14, H - 14); }
      u.morale = clamp(u.morale + dt * (u.routing ? 0 : 0.5), 0, 100);
    }
    this.collide();
    this.melee(dt);
    this.floats = this.floats.filter(f => (f.t -= dt / this.speed) > 0);
    this.arrows = this.arrows.filter(a => (a.t -= dt) > 0);
    if (!this.active('att').length || !this.active('def').length || this.t > 240) this.finish();
  }

  /** a unit fighting in the line: hold the slot, engage what's in its lane, follow its general's task */
  think(u: Unit, dir: number) {
    const L = this.line[u.side];
    if (u.refused) { u.tx = u.x; u.ty = u.y; return; }
    if (has(C(u.lord), 'craven') && this.t < 20) { u.tx = L.x + u.slotX - dir * 30; u.ty = u.slotY; return; }
    if (u.kind === 'bow') {
      const close = this.nearestEnemy(u, 70);
      u.tx = L.x + (close ? -dir * 50 : u.slotX); u.ty = u.slotY; return;
    }
    if (u.kind === 'horse') {
      const t = u.target !== undefined ? this.units[u.target] : undefined;
      if (!t || t.gone || t.side === u.side) { u.target = undefined; u.task = undefined; u.tx = L.x + u.slotX; u.ty = u.slotY; return; }
      // flank: ride wide around the end of their line first, then strike from the side
      if (u.task === 'flank' && u.flankStage === 0) {
        const outY = u.wing < 0 ? Math.max(25, t.y - front(t) / 2 - 50) : Math.min(H - 25, t.y + front(t) / 2 + 50);
        u.tx = t.x - dirOf(t.side) * 10; u.ty = outY;
        if (Math.hypot(u.tx - u.x, u.ty - u.y) < 18) u.flankStage = 1;
        return;
      }
      this.attackMove(u); return;
    }
    if (u.reserve) { u.tx = L.x + u.slotX; u.ty = u.slotY; return; }
    const e = this.nearestEnemy(u, 110, true);
    if (e && !e.routing) { u.target = e.id; this.attackMove(u); return; }
    u.target = undefined;
    u.tx = L.x + u.slotX; u.ty = u.slotY;
  }
  /** close with the target, stopping at its edge on the side you come from */
  attackMove(u: Unit) {
    const t = u.target !== undefined ? this.units[u.target] : undefined;
    if (!t || t.gone || t.side === u.side) { u.target = undefined; if (u.order === 'attack') u.order = 'hold'; return; }
    const ang = Math.atan2(u.y - t.y, u.x - t.x);
    u.tx = t.x + Math.cos(ang) * (DEPTH + 4); u.ty = t.y + Math.sin(ang) * (front(t) / 2 + 4) * 0.8;
  }
  /** archers: horse in range first, then enemy archers, then foot about to hit our line */
  archerTarget(u: Unit) {
    const inRange = this.units.filter(e => e.side !== u.side && !e.gone && Math.hypot(e.x - u.x, e.y - u.y) < 180);
    const rank = (e: Unit) => (e.kind === 'horse' ? 0 : e.kind === 'bow' ? 1 : 2) * 200 + Math.hypot(e.x - u.x, e.y - u.y) + (e.routing ? 400 : 0);
    return inRange.sort((a, b) => rank(a) - rank(b))[0];
  }
  contact(u: Unit) {
    for (const e of this.units) {
      if (e.side === u.side || e.gone || u.gone) continue;
      if (Math.abs(e.x - u.x) < DEPTH + 10 && Math.abs(e.y - u.y) < (front(u) + front(e)) / 2 - 4) return e;
    }
  }
  /** units are solid: friends shuffle aside, enemies cannot pass through */
  collide() {
    const us = this.units.filter(u => !u.gone);
    for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
      const a = us[i], b = us[j];
      if (a.routing || b.routing) continue;
      const needY = (front(a) + front(b)) / 2 + (a.side === b.side ? 4 : -6), needX = DEPTH + (a.side === b.side ? 6 : 2);
      const dx = a.x - b.x, dy = a.y - b.y;
      if (Math.abs(dx) >= needX || Math.abs(dy) >= needY) continue;
      const ox = needX - Math.abs(dx), oy = needY - Math.abs(dy);
      if (a.side !== b.side || ox < oy) { const p = ox / 2 * Math.sign(dx || (a.side === 'att' ? -1 : 1)); a.x += p; b.x -= p; }
      else { const p = oy / 2 * Math.sign(dy || 1); a.y += p; b.y -= p; }
    }
  }
  melee(dt: number) {
    for (const a of this.units) {
      if (a.gone || a.routing) continue;
      const b = this.contact(a); if (!b) { if (a.kind === 'horse' && a.charged && Math.random() < dt * 0.25) a.charged = false; continue; }
      a.meleeTime += dt;
      const rel = Math.cos(Math.atan2(a.y - b.y, a.x - b.x) - b.face);   // 1 = struck in front, -1 = rear
      const flank = rel < -0.4 ? 2.2 : rel < 0.35 ? 1.5 : 1;
      let dmg = a.men * ATK[a.kind] * 0.02 * dt / DEF[b.kind] * flank;
      if (a.kind === 'horse' && !a.charged) { dmg *= 4; a.charged = true; b.morale -= 10 * flank; this.say(b, flank > 1 ? 'Charged in the flank!' : 'Charged!', '#fff'); }
      if (a.kind === 'foot' && b.kind === 'horse') dmg *= 1.3;
      if (b.routing) dmg *= 2.5;
      if (has(C(a.lord), 'brave')) dmg *= 1.1;
      if (flank > 1) b.morale -= dt * 4 * flank;
      this.hurt(b, dmg, a);
    }
  }
  shoot(u: Unit, t: Unit, dt: number) {
    u.reload -= dt; if (u.reload > 0) return; u.reload = 1.2;
    this.arrows.push({ x: u.x, y: u.y, tx: t.x + (Math.random() - .5) * front(t) * 0.6, ty: t.y + (Math.random() - .5) * 12, t: 0.5 });
    this.hurt(t, u.men * 0.04 / DEF[t.kind] * (t.kind === 'horse' ? 1.2 : 1), u);
  }
  hurt(b: Unit, dmg: number, by: Unit) {
    const before = b.men;
    b.men = Math.max(0, b.men - dmg); by.kills += before - b.men;
    b.morale -= (dmg / Math.max(1, b.start)) * 120;
    if (b.men < 1) b.gone = true;
    const L = C(b.lord);
    if (!b.lordFate && this.isLordUnit(b)) {
      const p = dmg / Math.max(40, b.start) * (b.routing ? 0.7 : 0.25);
      if (Math.random() < p * 0.25) { b.lordFate = 'killed'; this.say(b, `${L.name} is slain!`, '#ff4b4b'); this.log(`${L.name} was slain.`); this.lordDown(b); }
      else if (Math.random() < p * (b.routing ? 1.2 : 0.3)) { b.lordFate = 'captured'; this.say(b, `${L.name} is taken!`, '#ffb14b'); this.log(`${L.name} was captured.`); this.lordDown(b); }
      else if (Math.random() < p * 0.8) { b.lordFate = 'wounded'; this.say(b, `${L.name} is wounded`, '#ffd28a'); }
    }
  }
  isLordUnit(u: Unit) {
    const mine = this.units.filter(x => x.lord === u.lord && !x.gone);
    const horse = mine.find(x => x.kind === 'horse');
    return (horse ?? mine.sort((a, b) => b.men - a.men)[0])?.id === u.id;
  }
  lordDown(u: Unit) {
    for (const v of this.units) if (v.lord === u.lord) { v.morale -= 30; v.lordFate = u.lordFate; }
    for (const v of this.units) if (v.side === u.side && v.lord !== u.lord && Math.hypot(v.x - u.x, v.y - u.y) < 160) v.morale -= 8;
  }
  say(u: Unit, text: string, color: string) {
    if (!this.ctx) return;
    if (this.floats.some(f => f.text === text)) return;
    const near = this.floats.filter(f => Math.hypot(f.x - u.x, f.y - u.y) < 90).length;
    if (text.startsWith('Charged') && near) return;
    this.floats.push({ x: u.x, y: u.y - 26 - near * 15, text, t: 2.6, color });
    if (this.floats.length > 8) this.floats.shift();
  }
  log(s: string) { this.feed.unshift(s); this.feed = this.feed.slice(0, 8); }

  info(u?: Unit) {
    const list = u ? [u] : [...this.sel].map(i => this.units[i]);
    if (!list.length) { this.onInfo(''); return; }
    const lords = [...new Set(list.map(x => x.lord))];
    this.onInfo(lords.map(l => {
      const L = C(l); const us = this.units.filter(x => x.lord === l && !x.gone);
      const leader = us[0]?.side === 'att' ? this.pb.attackers.leader : this.pb.defenders.leader;
      const op = l === leader ? null : opinion(l, leader);
      return `<div class="bi"><b>${esc(L.name)}</b> · ${L.traits.join(', ')}<br>${us.map(x => `${x.kind}${x.reserve ? ' (reserve)' : ''} ${Math.round(x.men)} · morale ${Math.round(x.morale)}`).join('<br>')}` +
        (op === null ? '' : `<br><span class="${op < -20 ? 'neg' : op > 20 ? 'pos' : ''}">Opinion of commander ${op}</span> <small>${esc(why(l, leader, 2).slice(1).join(';'))}</small>`) + '</div>';
    }).join(''));
  }

  finish() {
    if (this.done) return; this.done = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    const strength = (s: Side) => this.active(s).reduce((a, u) => a + u.men, 0);
    const winner: Side = strength('att') >= strength('def') ? 'att' : 'def';
    const outcomes: RetinueOutcome[] = [];
    for (const r of [...this.pb.attackers.retinues, ...this.pb.defenders.retinues]) {
      const us = this.units.filter(u => u.lord === r.lord);
      const lost = us.reduce((a, u) => a + (u.start - u.men), 0);
      let fate: RetinueOutcome['fate'] = 'held';
      if (us.some(u => u.defected)) fate = 'treason';
      else if (us.some(u => u.routing || u.gone) && us.every(u => u.meleeTime < 3)) fate = 'fled';
      else if (us.reduce((a, u) => a + u.kills, 0) > Math.max(30, lost * 2.5) && us.some(u => u.meleeTime > 15) && (has(C(r.lord), 'brave') || Math.random() < 0.3)) fate = 'valour';
      else if (us.some(u => u.routing)) fate = 'routed';
      outcomes.push({ lord: r.lord, fate, lordFate: us.find(u => u.lordFate)?.lordFate, losses: Math.round(lost) });
    }
    const sideLoss = (a: Army) => outcomes.filter(o => a.retinues.some(r => r.lord === o.lord)).reduce((s, o) => s + o.losses, 0);
    this.onEnd({ winner, outcomes, attLoss: sideLoss(this.pb.attackers), defLoss: sideLoss(this.pb.defenders) });
  }
  destroy() { this.done = true; cancelAnimationFrame(this.raf); this.canvas?.remove(); }

  // ------------------------------------------------------------------------ draw
  draw() {
    const c = this.canvas, ctx = this.ctx;
    const r = c.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.width * dpr * H / W); }
    ctx.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#6f8f4a'); g.addColorStop(1, '#58763a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.ellipse(110 * i + 40, 300 + Math.sin(i) * 160, 90, 40, 0.3, 0, 7); ctx.fill(); }
    for (const t of this.trees) {
      ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(t.x + 4, t.y + 5, t.r, t.r * .6, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2f4d27'; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 7); ctx.fill();
      ctx.fillStyle = '#3e6331'; ctx.beginPath(); ctx.arc(t.x - t.r * .3, t.y - t.r * .3, t.r * .55, 0, 7); ctx.fill();
    }
    const L = this.line[this.mySide];
    ctx.strokeStyle = 'rgba(255,240,200,.18)'; ctx.setLineDash([6, 8]); ctx.beginPath(); ctx.moveTo(L.x, 20); ctx.lineTo(L.x, H - 20); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(40,25,10,.8)'; ctx.lineWidth = 1;
    for (const a of this.arrows) { const k = 1 - a.t / 0.5; ctx.beginPath(); const x = a.x + (a.tx - a.x) * k, y = a.y + (a.ty - a.y) * k - Math.sin(k * Math.PI) * 30; ctx.moveTo(x, y); ctx.lineTo(x - 5, y - 2); ctx.stroke(); }
    for (const u of this.units) if (!u.gone) this.drawUnit(u);
    if (this.drag) {
      const d = this.drag; ctx.strokeStyle = '#fff'; ctx.setLineDash([4, 4]);
      ctx.strokeRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0)); ctx.setLineDash([]);
    }
    ctx.textAlign = 'center'; ctx.font = '600 13px "Alegreya Sans", sans-serif';
    for (const f of this.floats) {
      ctx.globalAlpha = Math.min(1, f.t); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(f.text, f.x, f.y - (2.6 - f.t) * 10);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - (2.6 - f.t) * 10); ctx.globalAlpha = 1;
    }
  }
  drawUnit(u: Unit) {
    const ctx = this.ctx; const L = C(u.lord); const house = G.houses[L.house];
    const fw = front(u) * Math.max(0.45, Math.sqrt(u.men / u.start)), d = u.kind === 'horse' ? DEPTH + 2 : u.kind === 'bow' ? DEPTH - 5 : DEPTH;
    ctx.save(); ctx.translate(u.x, u.y); ctx.rotate(u.face);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-d / 2 + 3, -fw / 2 + 3, d, fw);
    ctx.globalAlpha = u.reserve ? 0.8 : 1;
    ctx.fillStyle = u.routing ? '#8a8a7a' : u.side === this.mySide ? '#2d4f8f' : '#8f2d2d';
    ctx.fillRect(-d / 2, -fw / 2, d, fw);
    ctx.fillStyle = house.color; ctx.fillRect(d / 2 - 3, -fw / 2, 3, fw);
    ctx.fillStyle = 'rgba(255,240,210,.85)';
    const ranks = u.kind === 'bow' ? 1 : u.kind === 'horse' ? 2 : 3;
    const files = Math.max(3, Math.floor(fw / 4));
    for (let rk = 0; rk < ranks; rk++) for (let f = 0; f < files; f++) ctx.fillRect(d / 2 - 6 - rk * 3.8, -fw / 2 + 2 + f * ((fw - 4) / files), 1.8, 1.8);
    if (u.kind === 'horse') { ctx.fillStyle = '#e8d9b0'; ctx.beginPath(); ctx.moveTo(d / 2 + 6, 0); ctx.lineTo(d / 2, -5); ctx.lineTo(d / 2, 5); ctx.fill(); }
    if (u.kind === 'bow') { ctx.strokeStyle = '#e8d9b0'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(d / 2 + 2, 0, 5, -1.2, 1.2); ctx.stroke(); }
    ctx.globalAlpha = 1;
    if (this.sel.has(u.id)) { ctx.strokeStyle = '#ffe58a'; ctx.lineWidth = 2; ctx.strokeRect(-d / 2 - 3, -fw / 2 - 3, d + 6, fw + 6); }
    ctx.restore();
    if (!this.isLordUnit(u)) return;
    ctx.fillStyle = '#2a2016'; ctx.fillRect(u.x - 1, u.y - 26, 1.5, 14);
    ctx.fillStyle = house.color; ctx.fillRect(u.x, u.y - 26, 10, 7);
    ctx.fillStyle = house.color2; ctx.fillRect(u.x + 3, u.y - 26, 3, 7);
    ctx.font = '600 11px "Alegreya Sans", sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.55)';
    const label = `${L.name}${u.refused ? ' ✕' : u.hesitate > 0 ? ' …' : ''}`;
    const ly = u.y + front(u) / 2 + 12;
    ctx.strokeText(label, u.x, ly); ctx.fillStyle = u.defected ? '#ff8a8a' : '#fff'; ctx.fillText(label, u.x, ly);
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(u.x - 14, ly + 3, 28, 3);
    ctx.fillStyle = u.morale > 50 ? '#9be37a' : u.morale > 30 ? '#f2c94c' : '#e2574c'; ctx.fillRect(u.x - 14, ly + 3, 28 * clamp(u.morale, 0, 100) / 100, 3);
  }

  /** run the battle with no canvas (both sides AI): for tests and future auto-resolve */
  simulate(maxT = 240) { while (!this.done && this.t < maxT + 1) this.step(0.05); }
}

function turn(a: number, b: number, k: number) {
  let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  return a + clamp(d, -k, k);
}
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
