import { Character, County, CouncilSeat, HoldingKind, TRAIT_INFO, dateStr, Game, Title } from './model';
import {
  G, setGame, C, age, has, living, isLanded, countiesOf, vassalsOf, courtOf, opinion, opinionParts, apparentOpinion,
  demeanour, seesThrough, income, demesneLimit, realmCounties, tierOf, titlesOf, styleOf, rank, kin, houseHead,
  countyIncome, countyLevy, fmt, councilSkill, isAbove, adjacentCounties, memStrength, primaryTitle, why, homageOwed, homageDue, CULTURES, cultureOf,
  marriageBloc, closeKin, landedLords, remember,
} from './core';
import * as A from './actions';
import * as F from './family';
import * as HX from './history';
import * as PP from './papacy';
import { newGame, START_HOUSES } from './setup';
import { endSeason, resolveDecision, AMBITION_TEXT } from './sim';
import { drawMap, countyAt, MapMode, view, centreOn, MW as MAP_W, MH as MAP_H } from './map';
const mapDims = () => ({ MW: MAP_W, MH: MAP_H });
import { Battle } from './battle';
import { applyBattle, autoResolve, armySize, BattleResult, raiseArmy } from './war';
import { heirsOf } from './life';

type Sel = { type: 'char' | 'county'; id: number };
type Tab = 'char' | 'county' | 'realm' | 'family' | 'chron' | 'codex';
const ui = {
  sel: undefined as Sel | undefined, tab: 'realm' as Tab, mode: 'realm' as MapMode, chron: 'mine' as 'mine' | 'all' | 'war' | 'court',
  hover: undefined as number | undefined, toast: '' as string, toastT: 0 as any, battle: undefined as Battle | undefined,
};
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const H = new Map<string, () => void>(); let hn = 0;
const h = (fn: () => void) => { const k = 'h' + hn++; H.set(k, fn); return k; };
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const rich = (s: string) => esc(s)
  .replace(/\[\[(\d+)\|([^\]]+)\]\]/g, (_, id, n) => `<a class="cl" data-c="${id}">${n}</a>`)
  .replace(/\{\{(\d+)\|([^}]+)\}\}/g, (_, id, n) => `<a class="kl" data-k="${id}">${n}</a>`);
const cl = (c: Character | number | undefined) => { const x = typeof c === 'number' ? C(c) : c; return x ? `<a class="cl" data-c="${x.id}">${esc(x.name)}${x.alive ? '' : ' †'}</a>` : '—'; };
const kl = (k: County) => `<a class="kl" data-k="${k.id}">${esc(k.seat)}</a>`;
const sgn = (v: number) => `<span class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${fmt(v)}</span>`;

export function shield(houseId: number, size = 28) {
  const hs = G.houses[houseId]; if (!hs) return '';
  const v = houseId % 4;
  const div = v === 0 ? `<rect x="12" y="0" width="12" height="30" fill="${hs.color2}"/>` : v === 1 ? `<rect x="0" y="10" width="24" height="9" fill="${hs.color2}"/>`
    : v === 2 ? `<path d="M0 0 L24 22 L24 30 L0 8Z" fill="${hs.color2}"/>` : `<circle cx="12" cy="13" r="6" fill="${hs.color2}"/>`;
  return `<svg class="sh" width="${size}" height="${size * 1.2}" viewBox="0 0 24 29" aria-hidden="true"><clipPath id="s${houseId}"><path d="M1 1h22v12c0 8-6 13-11 15C7 26 1 21 1 13z"/></clipPath><g clip-path="url(#s${houseId})"><rect width="24" height="30" fill="${hs.color}"/>${div}</g><path d="M1 1h22v12c0 8-6 13-11 15C7 26 1 21 1 13z" fill="none" stroke="#2a1d10" stroke-width="1.2"/></svg>`;
}

// ------------------------------------------------------------------------ boot
export function boot(saved?: Game) {
  document.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const hk = t.closest('[data-h]') as HTMLElement | null;
    if (hk) { const fn = H.get(hk.dataset.h!); if (fn) { e.preventDefault(); fn(); } return; }
    const c = t.closest('[data-c]') as HTMLElement | null; if (c) { select({ type: 'char', id: +c.dataset.c! }); return; }
    const k = t.closest('[data-k]') as HTMLElement | null; if (k) { select({ type: 'county', id: +k.dataset.k! }); return; }
  });
  window.addEventListener('resize', () => G && paintMap());
  const ro = new ResizeObserver(() => G && paintMap()); ro.observe($('#mapwrap'));
  const cv = $<HTMLCanvasElement>('#map');
  // pan by dragging, zoom with the wheel or a pinch; a click without a drag selects
  let drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | undefined;
  const pts = new Map<number, { x: number; y: number }>(); let pinch0 = 0, z0 = 1;
  const worldPerPx = () => { const r = cv.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1; const { MW, MH } = mapDims(); return 1 / (Math.min(r.width * dpr / MW, r.height * dpr / MH) * view.z) * dpr; };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy, moved: false };
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); z0 = view.z; } });
  cv.addEventListener('pointermove', e => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && pinch0) { const [a, b] = [...pts.values()]; view.z = z0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch0; if (drag) drag.moved = true; paintMap(); return; }
    if (drag && pts.size === 1) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
      if (drag.moved) { const k = worldPerPx(); view.cx = drag.cx - dx * k; view.cy = drag.cy - dy * k; paintMap(); return; }
    }
    const k = countyAt(cv, e.clientX, e.clientY); if (k?.id !== ui.hover) { ui.hover = k?.id; paintMap(); }
  });
  const up = (e: PointerEvent) => {
    pts.delete(e.pointerId); if (pts.size < 2) pinch0 = 0;
    if (drag && !drag.moved && pts.size === 0) { const k = countyAt(cv, e.clientX, e.clientY); if (k) select({ type: 'county', id: k.id }); }
    if (pts.size === 0) drag = undefined;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const r = cv.getBoundingClientRect(); const k = worldPerPx();
    // zoom about the cursor
    const wx = view.cx + (e.clientX - r.left - r.width / 2) * k, wy = view.cy + (e.clientY - r.top - r.height / 2) * k;
    const nz = Math.max(1, Math.min(6, view.z * Math.exp(-e.deltaY * 0.0015)));
    const f = view.z / nz; view.z = nz; view.cx = wx - (wx - view.cx) * f; view.cy = wy - (wy - view.cy) * f; paintMap();
  }, { passive: false });
  document.addEventListener('keydown', e => {
    if (ui.battle) { if (e.key === ' ') { ui.battle.paused = !ui.battle.paused; e.preventDefault(); } return; }
    if (e.key === 'Enter' && G && !$('#sheet').classList.contains('on') && document.activeElement?.tagName !== 'INPUT') next();
  });
  if (saved) { setGame(saved); start(); } else startScreen();
}

function startScreen() {
  let saved: Game | undefined;
  try { const s = localStorage.getItem('dyn-save'); if (s) saved = JSON.parse(s); } catch { /* storage unavailable */ }
  newGame(1, 'w9'); // a scratch world so shields can be drawn
  const houses = START_HOUSES.map(s => {
    const hid = Object.values(G.houses).find(x => x.name === s.house)!.id;
    return `<button class="pick" data-h="${h(() => { setGame(newGame(Date.now() % 2147483646 || 7, s.key)); start(); })}">
      ${shield(hid, 40)}<span><b>House of ${esc(s.house)}</b><em>${esc(s.difficulty)}</em><small>${esc(s.blurb)}</small></span></button>`;
  }).join('');
  $('#sheet').innerHTML = `<div class="card start"><h1>The Aquitaine Inheritance</h1>
    <p class="lede">Spring, 1125. Duke Guillaume the Troubadour rules from Poitiers over a patchwork of proud counts, viscounts and castellans. Choose the house you will carry through the generations.</p>
    ${saved ? `<button class="btn primary wide" data-h="${h(() => { setGame(saved!); start(); })}">Continue saved game: ${esc(dateStr(saved.turn))}</button>` : ''}
    <div class="picks">${houses}</div>
    <p class="fine">A prototype with placeholder art. People and places are loosely historical; most characters and all events after 1125 are generated.</p></div>`;
  $('#sheet').classList.add('on');
}

/** console / test hook: dyn.G(), dyn.select({type:'county',id}), dyn.next() */
(window as any).dyn = {
  G: () => G, select: (s: Sel) => select(s), next: () => next(),
  /** dev: march on a neighbouring county and go straight to the battle prompt */
  testBattle: (seat = 'Toulouse') => {
    const k = G.counties.find(x => x.seat === seat)!; A.startWar(G.player, k.holder, 'conquest', k);
    const w = G.wars[G.wars.length - 1];
    G.pendingBattle = { war: w.id, county: k.id, attackers: raiseArmy(w, 'att'), defenders: raiseArmy(w, 'def') } as any; battlePrompt();
  },
};

function start() {
  $('#sheet').classList.remove('on');
  window.claude?.hot?.snapshot?.(() => G);
  ui.sel = { type: 'char', id: G.player }; ui.tab = 'realm';
  const home = G.counties.find(k => k.holder === G.player) ?? G.counties[0];
  centreOn(home.lon, home.lat, 2.6);
  render();
}

function save() { try { localStorage.setItem('dyn-save', JSON.stringify(G)); } catch { /* ignore */ } }

function select(s: Sel) { ui.sel = s; ui.tab = s.type === 'char' ? 'char' : 'county'; render(); }
function toast(msg: string) {
  ui.toast = msg; clearTimeout(ui.toastT);
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  ui.toastT = setTimeout(() => t.classList.remove('on'), 3200);
}
function done(r: A.Res | string) { const m = typeof r === 'string' ? r : r.msg; closeSheet(); if (m) toast(m); render(); }

// ------------------------------------------------------------------------ season
function next() {
  if (G.over) return;
  if (G.pendingBattle) { battlePrompt(); return; }
  for (const d of [...G.decisions]) resolveDecision(d.id, d.options[d.options.length - 1].act);
  const before = G.log.length;
  endSeason();
  save();
  const news = G.log.slice(before).filter(e => e.mine && e.kind !== 'court').length;
  render();
  if (G.over) { sheet(`<h2>The end of a house</h2><p>${esc(G.over)}</p><button class="btn primary" data-h="${h(() => { try { localStorage.removeItem('dyn-save'); } catch { } location.reload(); })}">Begin again</button>`); return; }
  if (G.pendingBattle) battlePrompt();
  else if (news) toast(`${dateStr(G.turn)}: ${news} new entr${news === 1 ? 'y' : 'ies'} in your chronicle`);
}

// ------------------------------------------------------------------------ render
export function render() {
  H.clear(); hn = 0;
  const P = C(G.player);
  const inc = income(P.id);
  $('#top').innerHTML = `
    <div class="who">${shield(P.house, 30)}<div><b>${esc(rank(P).title)} ${esc(P.name)}${P.epithet ? ' ' + esc(P.epithet) : ''}</b><small>House of ${esc(G.houses[P.house].name)} · ${esc(styleOf(P))}</small></div></div>
    <div class="stats"><span title="Treasury and income per season"><b>${Math.floor(P.gold)}</b> gold <small>${fmt(inc)}</small></span>
      <span title="House prestige"><b>${Math.round(G.houses[P.house].prestige)}</b> prestige</span>
      <span title="Counties held / demesne limit"><b>${countiesOf(P.id).length}/${demesneLimit(P)}</b> demesne</span></div>
    <div class="date"><b>${esc(dateStr(G.turn))}</b><button class="btn primary" data-h="${h(next)}">${G.pendingBattle ? 'To battle' : 'End season'}</button></div>`;
  const tabs: [Tab, string][] = [['realm', 'Realm'], ['char', 'Person'], ['county', 'County'], ['family', 'House'], ['chron', 'Chronicle'], ['codex', 'Action types']];
  $('#tabs').innerHTML = tabs.map(([t, l]) => `<button class="tab${ui.tab === t ? ' on' : ''}" data-h="${h(() => { ui.tab = t; render(); })}">${l}${t === 'realm' && G.decisions.length ? ` <i class="dot">${G.decisions.length}</i>` : ''}</button>`).join('');
  $('#modes').innerHTML = (['realm', 'holder', 'duchy', 'culture', 'opinion'] as MapMode[]).map(m => `<button class="chip${ui.mode === m ? ' on' : ''}" data-h="${h(() => { ui.mode = m; paintMap(); render(); })}">${{ realm: 'Realms', holder: 'Houses', duchy: 'Duchies', culture: 'Cultures', opinion: 'Opinion of you' }[m]}</button>`).join('');
  const body = ui.tab === 'char' ? charView(ui.sel?.type === 'char' ? ui.sel.id : G.player)
    : ui.tab === 'county' ? countyView(ui.sel?.type === 'county' ? ui.sel.id : countiesOf(G.player)[0]?.id ?? G.counties[0].id)
      : ui.tab === 'family' ? familyView() : ui.tab === 'chron' ? chronView() : ui.tab === 'codex' ? codexView() : realmView();
  $('#panel').innerHTML = body;
  paintMap();
}
function paintMap() { drawMap($<HTMLCanvasElement>('#map'), ui.mode, ui.sel?.type === 'county' ? ui.sel.id : undefined, ui.hover); }

// ------------------------------------------------------------------------ action sheet
function sheet(html: string) { $('#sheet').innerHTML = `<div class="card">${html}<button class="x" aria-label="Close" data-h="${h(closeSheet)}">×</button></div>`; $('#sheet').classList.add('on'); }
function closeSheet() { $('#sheet').classList.remove('on'); }

/** Confirm sheet with the reaction preview for an action type */
function confirmAct(actId: string, ctx: A.Ctx, title: string, run: () => A.Res | string, note = '') {
  const def = A.ACTIONS[actId]; const base = A.BASE_TYPES[def.base];
  const rows = A.preview(actId, ctx).map(p => `<tr><td>${esc(p.label)}<small>${p.ids.slice(0, 5).map(i => esc(C(i).name)).join(', ')}${p.ids.length > 5 ? ` +${p.ids.length - 5}` : ''}</small></td>
    <td>${esc(p.text)}${p.aboutTarget ? ' <small>(about them)</small>' : ''}</td><td class="num">${sgn(p.value)}</td></tr>`).join('');
  sheet(`<p class="kicker">${esc(base.label)}: ${esc(base.desc)}</p><h2>${esc(title)}</h2>${note ? `<p>${note}</p>` : ''}
    ${rows ? `<table class="rx"><thead><tr><th>Who reacts</th><th>Memory</th><th class="num">Opinion</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="fine">No one will much care.</p>'}
    <div class="row"><button class="btn primary" data-h="${h(() => done(run()))}">Do it</button><button class="btn" data-h="${h(closeSheet)}">Not now</button></div>`);
}
function choose<T>(title: string, items: T[], label: (t: T) => string, fn: (t: T) => void, note = '') {
  sheet(`<h2>${esc(title)}</h2>${note ? `<p>${note}</p>` : ''}<div class="opts">${items.map(i => `<button class="opt" data-h="${h(() => fn(i))}">${label(i)}</button>`).join('') || '<p class="fine">Nobody suitable.</p>'}</div>`);
}

// ------------------------------------------------------------------------ person
function charView(id: number): string {
  const c = C(id); if (!c) return '';
  const P = G.player; const me = id === P;
  const t = rank(c);
  const ap = me ? undefined : apparentOpinion(P, id, P);
  const parts = me ? [] : opinionParts(id, P).filter(p => ap!.masked ? !p.secret : true);
  const myOp = me ? 0 : opinion(P, id);
  const fam = [
    c.father !== undefined ? `Father ${cl(c.father)}` : '', c.mother !== undefined ? `Mother ${cl(c.mother)}` : '',
    c.spouse !== undefined ? `Spouse ${cl(c.spouse)}` : '', c.betrothed !== undefined ? `Betrothed to ${cl(c.betrothed)}` : '',
    c.regency ? `Ward of ${cl(c.regency.guardian)} <small>(guardian since ${esc(dateStr(c.regency.since))}, has taken ${Math.round(c.regency.took)} gold)</small>` : '',
    (() => { const ws = living().filter(x => x.regency?.guardian === id); return ws.length ? `Guardian of ${ws.map(cl).join(', ')}` : ''; })(),
    c.children.length ? `Children ${c.children.map(cl).join(', ')}` : '',
    (() => { const b = marriageBloc(id); return b.length ? `Joined by marriage to ${b.map(x => `${cl(x.c)} <small>(${esc(x.text.toLowerCase())})</small>`).join(', ')}` : ''; })(),
  ].filter(Boolean).join('<br>');
  const nat = c.native !== undefined ? G.counties.find(k => k.id === c.native) : undefined;
  const ks = countiesOf(id); const ts = titlesOf(id);
  // strongest feelings this person has: the people they love and hate
  const known = seesThrough(P, id);
  const rels = living().filter(x => x.id !== id && c.memories.some(m => m.about === x.id)).map(x => ({ x, o: opinion(id, x.id) }))
    .filter(r => Math.abs(r.o) >= 20).sort((a, b) => Math.abs(b.o) - Math.abs(a.o)).slice(0, 6);
  return `<div class="pv">
    <div class="ph">${shield(c.house, 46)}<div><h2>${esc(c.name)}${c.epithet ? ' ' + esc(c.epithet) : ''} <small>${c.alive ? age(c) : `† ${c.died}`}</small></h2>
      <p>${esc(t.title)}${ts.length ? ` of ${ts.map(x => esc(x.short)).join(' and ')}` : ''} · House of ${esc(G.houses[c.house].name)}${c.prisonerOf !== undefined ? ` · <b class="neg">prisoner of ${cl(c.prisonerOf)}</b>` : ''}${c.wounded ? ' · wounded' : ''}</p>
      <p>${nat ? `Of a ${esc(nat.name)} family · ` : ''}${c.liege !== undefined ? `${isLanded(c) ? 'Vassal' : 'Courtier'} of ${cl(c.liege)}` : 'Independent'}${ks.length ? ` · holds ${ks.map(kl).join(', ')}` : ''}</p></div></div>
    <div class="traits">${c.traits.map(tr => `<span class="tr" title="${esc(TRAIT_INFO[tr].desc)}">${TRAIT_INFO[tr].label}</span>`).join('')}<span class="tr" title="Culture">${esc(CULTURES[cultureOf(c)]?.name ?? cultureOf(c))}</span>${c.bastard ? '<span class="tr" title="Acknowledged, but cannot inherit">Bastard</span>' : ''}${c.excommunicated !== undefined ? '<span class="tr neg" title="Cast out of the Church">Excommunicate</span>' : ''}${c.exiled ? `<span class="tr" title="Banished by ${esc(C(c.exiled.by)?.name ?? '?')}">Exile</span>` : ''}${c.hostageOf ? `<span class="tr" title="Hostage of ${esc(C(c.hostageOf.holder)?.name ?? '?')} until ${esc(dateStr(c.hostageOf.until))}">Hostage</span>` : ''}${HX.isUpstart(c.id) && isLanded(c) ? '<span class="tr" title="Low-born: favour shown them is resented twice over">Upstart</span>' : ''}</div>
    <div class="skills">${(['martial', 'diplomacy', 'stewardship', 'intrigue'] as const).map(s => `<span><small>${s}</small><b>${c.skills[s]}</b></span>`).join('')}
      <span><small>gold</small><b>${Math.floor(c.gold)}</b></span><span><small>prestige</small><b>${Math.round(c.prestige)}</b></span></div>
    ${c.ambition && (known || me) ? `<p class="amb">${esc(AMBITION_TEXT[c.ambition.kind])}${c.ambition.target !== undefined ? `: ${cl(c.ambition.target)}` : ''}</p>` : ''}
    ${me ? '' : `<div class="op"><div><small>${ap!.masked ? 'They seem' : 'They feel'}</small><b class="${ap!.value < -10 ? 'neg' : ap!.value > 10 ? 'pos' : ''}">${demeanour(ap!.value)} ${ap!.masked ? '' : `(${fmt(ap!.value)})`}</b></div><div><small>You feel</small><b>${fmt(myOp)}</b></div></div>
      <details ${Math.abs(ap!.value) > 20 ? 'open' : ''}><summary>Why ${esc(c.name)} feels this way${ap!.masked ? ' (what you can see)' : ''}</summary><ul class="why">${parts.sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 10).map(p => `<li>${esc(p.text)} ${sgn(p.value)}</li>`).join('') || '<li>Nothing in particular</li>'}</ul>${ap!.masked ? `<p class="fine">${esc(c.name)} is harder to read than your intrigue allows. A better spymaster would reveal more.</p>` : ''}</details>`}
    ${known && rels.length ? `<h3>Their strongest feelings</h3><ul class="rels">${rels.map(r => `<li>${cl(r.x)} ${sgn(r.o)} <small>${esc(topReason(id, r.x.id))}</small></li>`).join('')}</ul>` : ''}
    ${fam ? `<h3>Family</h3><p class="fam">${fam}</p>` : ''}
    ${c.alive && !me ? `<h3>Actions</h3><div class="acts">${actionsFor(c)}</div>` : ''}
    ${me ? `<h3>Your actions</h3><div class="acts">${selfActions()}</div>` : ''}
  </div>`;
}
function topReason(of: number, about: number) {
  const p = opinionParts(of, about).filter(x => !x.secret || seesThrough(G.player, of)).sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0];
  return p ? p.text : '';
}

function btn(label: string, fn: () => void, disabled?: string) {
  return disabled ? `<button class="btn" disabled title="${esc(disabled)}">${esc(label)}<small>${esc(disabled)}</small></button>` : `<button class="btn" data-h="${h(fn)}">${esc(label)}</button>`;
}

function actionsFor(c: Character): string {
  const P = G.player, me = C(P); const out: string[] = [];
  const free = A.canAct(me) ? undefined : 'You are not free to act';
  out.push(btn('Send gift (30)', () => confirmAct('gift', { actor: P, target: c.id }, `Send 30 gold to ${c.name}`, () => A.gift(P, c.id, 30)), free ?? (me.gold < 30 ? 'Not enough gold' : undefined)));
  out.push(btn('Insult', () => confirmAct('insult', { actor: P, target: c.id }, `Insult ${c.name}`, () => A.insult(P, c.id)), free));
  // marriage
  if (c.spouse === undefined && c.betrothed === undefined && !c.regency && c.house !== me.house) {
    const mine = living().filter(x => x.house === me.house && x.spouse === undefined && x.betrothed === undefined && x.sex !== c.sex && (age(x) >= 15 || age(x) >= 1 && age(c) < 30) && Math.abs(age(x) - age(c)) < 16);
    const young = (x: Character) => age(x) < 15 || age(c) < 15;
    out.push(btn(age(c) < 15 ? 'Propose a betrothal' : 'Propose a marriage', () => choose(`Promise ${c.name} to…`, mine, x => {
      const w = A.marryWillingness(P, x.id, c.id);
      return `${esc(x.name)} (${age(x)}) <small>${young(x) ? 'betrothal' : 'marriage'} · their answer ${w.score >= 0 ? 'likely yes' : 'likely no'} (${w.score}): ${esc(w.reasons.join(', '))}</small>`;
    }, x => confirmAct(young(x) ? 'betrothal' : 'marriage', { actor: P, target: houseHead(c.house)?.id ?? c.id }, `${young(x) ? 'Betroth' : 'Marry'} ${x.name} to ${c.name}`,
      () => young(x) ? F.betroth(P, x.id, c.id) : A.marry(P, x.id, c.id))), mine.length ? free : 'No unpromised kin of a suitable age'));
  }
  if (c.betrothed !== undefined && (c.house === me.house && houseHead(me.house)?.id === P)) {
    out.push(btn('Break the betrothal', () => confirmAct('break_betrothal', { actor: P, target: houseHead(C(c.betrothed!).house)?.id ?? c.betrothed! }, `Break ${c.name}'s betrothal to ${C(c.betrothed!).name}`, () => F.breakBetrothal(P, c.id)), free));
  }
  // lord of this person
  if (c.liege === P) {
    const myKs = countiesOf(P).filter(k => !titlesOf(P).some(t => t.seat === k.id));
    out.push(btn('Grant a county', () => choose(`Grant a county to ${c.name}`, myKs, k => `${esc(k.seat)} <small>${esc(k.name)}, income ${countyIncome(k).toFixed(1)}</small>`,
      k => confirmAct('grant_county', { actor: P, target: c.id, county: k }, `Grant ${k.seat} to ${c.name}`, () => A.grantCounty(P, k, c.id))), myKs.length > 1 ? free : 'No spare county'));
    out.push(btn('Appoint to council', () => choose(`Appoint ${c.name} to…`, ['marshal', 'steward', 'spymaster', 'chancellor'] as CouncilSeat[],
      s => `${s} <small>${G.council[P]?.[s] !== undefined ? `replacing ${esc(C(G.council[P]![s]!)?.name)}, ` : ''}skill ${c.skills[A_SKILL[s]]}</small>`,
      s => confirmAct('appoint', { actor: P, target: c.id }, `Make ${c.name} your ${s}`, () => A.appoint(P, s, c.id))), free));
    if (isLanded(c)) {
      out.push(btn('Revoke a county', () => choose(`Take land from ${c.name}`, countiesOf(c.id), k => esc(k.seat),
        k => confirmAct('revoke_county', { actor: P, target: c.id, county: k }, `Revoke ${k.seat}`, () => A.revokeCounty(P, k),
          opinion(c.id, P) < -30 ? `<b class="neg">${esc(c.name)} resents you (${opinion(c.id, P)}) and may revolt rather than yield.</b>` : '')), free));
      if (tierOf(P) >= 3 && tierOf(c.id) < 3) {
        const ok = realmCounties(c.id).filter(k => k.within === undefined).length >= 2 && countiesOf(c.id).some(k => k.within === undefined);
        out.push(btn('Create a ducal seat', () => choose(`Which county becomes the ducal seat?`, countiesOf(c.id).filter(k => k.within === undefined), k => `${esc(k.seat)} <small>Duchy of ${esc(k.name)}</small>`,
          k => confirmAct('create_duchy', { actor: P, target: c.id, title: { name: `Duchy of ${k.name}`, tier: 3 } as Title, dispossessed: dispossessedBy(c.id) },
            `Raise ${c.name} to Duke of ${k.name}`, () => A.createDuchy(P, c.id, k), 'Costs 100 gold. The new duchy takes its lands from any duchy they belonged to.')),
          free ?? (!ok ? 'Needs a realm of 2+ counties, not lordships' : me.gold < 100 ? 'Costs 100 gold' : undefined)));
      }
      for (const t of titlesOf(c.id)) out.push(btn(`Revoke ${t.short}`, () => confirmAct('revoke_duchy', { actor: P, target: c.id, title: t }, `Strip ${c.name} of the ${t.name}`, () => A.revokeDuchy(P, t)), free));
    }
    const spare = titlesOf(P).filter(t => t.tier === 3);
    if (spare.length && tierOf(c.id) < 3 && titlesOf(P).filter(t => t.tier >= 3).length >= 2) {
      out.push(btn('Grant a duchy', () => choose(`Grant which duchy to ${c.name}?`, spare, t => esc(t.name),
        t => confirmAct('grant_duchy', { actor: P, target: c.id, title: t }, `Grant the ${t.name} to ${c.name}`, () => A.grantDuchy(P, t, c.id))), free));
    }
    if (c.prisonerOf === undefined) {
      const just = G.plots.some(p => p.discovered && p.target === P && (p.owner === c.id || p.members.includes(c.id)));
      out.push(btn('Imprison', () => confirmAct(just ? 'imprison_just' : 'imprison', { actor: P, target: c.id }, `Imprison ${c.name}`, () => A.imprison(P, c.id), just ? 'They were caught plotting: the realm will call it justice.' : 'Without cause, the realm will call it tyranny.'), free));
    }
  }
  if (c.hostageOf?.holder === P) out.push(btn('Put the hostage to death', () => confirmAct('execute_hostage', { actor: P, target: c.id }, `Kill ${c.name}, hostage of ${C(c.hostageOf!.from).name}`, () => HX.execute(P, c.id), '<b class="neg">A child. The Church will excommunicate you.</b>'), free));
  if (c.prisonerOf === P) {
    out.push(btn('Release', () => confirmAct('release', { actor: P, target: c.id }, `Release ${c.name}`, () => A.release(P, c.id))));
    out.push(btn('Demand ransom', () => confirmAct('ransom', { actor: P, target: c.id }, `Ransom ${c.name}`, () => A.ransom(P, c.id))));
    out.push(btn('Exile', () => confirmAct('exile', { actor: P, target: c.id, county: countiesOf(c.id)[0] }, `Banish ${c.name}`, () => HX.exile(P, c.id), 'Their lands become yours, but they will find a host abroad who may fight to restore them.')));
    out.push(btn('Execute', () => confirmAct('execute', { actor: P, target: c.id }, `Put ${c.name} to death`, () => HX.execute(P, c.id), `<b class="neg">Their kin will never forgive it.</b>${closeKin(me).some(k => k.id === c.id) || age(c) < 16 ? ' <b class="neg">The Church will excommunicate you.</b>' : ''}`)));
  }
  if (me.liege === c.id && isLanded(me)) {
    out.push(btn('Revolt', () => confirmAct('revolt', { actor: P, oldLiege: c.id }, `Rise against ${c.name}`, () => A.revolt(P), `Your strength: ${realmCounties(P).length} counties. Theirs: ${realmCounties(c.id).length - realmCounties(P).length}.`), free));
  }
  if (isLanded(me) && me.liege !== undefined && A.fealtyCandidates(P).some(x => x.id === c.id)) {
    out.push(btn('Swear fealty to them', () => confirmAct('transfer_fealty', { actor: P, oldLiege: me.liege, newLiege: c.id }, `Break with ${C(me.liege!).name} and swear to ${c.name}`, () => A.transferFealty(P, c.id)), free));
  }
  if (!G.plots.some(p => p.owner === P)) {
    out.push(btn('Plot their murder', () => sheet(`<h2>Plot to murder ${esc(c.name)}</h2><p>Your intrigue ${me.skills.intrigue} against theirs ${c.skills.intrigue}. Each season the plot advances; each season it may be discovered.</p><div class="row"><button class="btn primary" data-h="${h(() => { G.plots.push({ id: G.nextId++, kind: 'murder', owner: P, target: c.id, members: [], progress: 0, discovered: false, started: G.turn }); done('The knives are being sharpened.'); })}">Begin</button></div>`), free));
  }
  return out.join('');
}
const A_SKILL: Record<CouncilSeat, keyof Character['skills']> = { marshal: 'martial', steward: 'stewardship', spymaster: 'intrigue', chancellor: 'diplomacy' };
function dispossessedBy(id: number) {
  const ids = realmCounties(id).map(k => k.id);
  return G.titles.filter(t => t.tier === 3 && t.holder !== undefined && t.dejure.some(x => ids.includes(x))).map(t => t.holder!);
}

function selfActions(): string {
  const P = G.player; const me = C(P); const out: string[] = [];
  out.push(btn(`Hold a feast (${20 + vassalsOf(P).length * 4})`, () => confirmAct('feast', { actor: P }, 'Hold a great feast', () => A.feast(P))));
  if (me.excommunicated !== undefined) out.push(btn(`Do penance (${HX.penanceCost(P)} gold)`, () => confirmAct('penance', { actor: P }, 'Seek absolution', () => HX.penance(P)), me.gold < HX.penanceCost(P) ? 'Not enough gold' : undefined));
  if (me.spouse !== undefined) out.push(btn('Seek an annulment', () => confirmAct('annul', { actor: P, target: me.spouse! }, `Set aside ${C(me.spouse!).name}`, () => HX.annul(P), countiesOf(me.spouse!).length ? `<b class="neg">${esc(C(me.spouse!).name)}'s lands go with her.</b>` : ''), me.excommunicated !== undefined ? 'The Church will not hear you' : undefined));
  const kids = me.children.map(C).filter(x => x?.alive);
  out.push(btn('Find a match for your kin', () => {
    const singles = living().filter(x => x.house === me.house && !x.cleric && x.spouse === undefined && age(x) >= 15);
    choose('Whom do you wish to marry off?', singles, x => `${esc(x.name)} (${age(x)})`, x => {
      const pool = living().filter(y => y.house !== x.house && y.sex !== x.sex && y.spouse === undefined && age(y) >= 15 && Math.abs(age(y) - age(x)) < 15)
        .map(y => ({ y, w: A.marryWillingness(P, x.id, y.id) })).sort((a, b) => (tierOf(houseHead(b.y.house)?.id ?? b.y.id) - tierOf(houseHead(a.y.house)?.id ?? a.y.id)) || b.w.score - a.w.score).slice(0, 12);
      choose(`A match for ${x.name}`, pool, o => `${esc(o.y.name)} of ${esc(G.houses[o.y.house].name)} (${age(o.y)}) <small>${esc(styleOf(o.y))} · ${o.w.score >= 0 ? 'likely yes' : 'likely no'} (${o.w.score})</small>`,
        o => confirmAct('marriage', { actor: P, target: houseHead(o.y.house)?.id ?? o.y.id }, `Marry ${x.name} to ${o.y.name}`, () => A.marry(P, x.id, o.y.id)));
    });
  }));
  void kids;
  return out.join('');
}

/** the Pope: who he is, how he stands with you, and what your gold can buy from him */
function holySeeBlock(P: number): string {
  const me = C(P); if (!PP.christian(me)) return '';
  const p = PP.pope(), a = PP.antipope();
  if (!p && !a) return `<h3>The Holy See</h3><p class="fine">The throne of Saint Peter is empty${G.papacy?.cands?.length ? `: ${G.papacy.cands.map(x => cl(x.cand)).join(', ')} stand for election` : ''}.</p>`;
  const f = PP.favour(me); const mine = f.p;
  const who = (x: Character) => `${cl(x)} <small>${esc(x.epithet ?? '')} · aged ${age(x)}</small> ${sgn(opinion(x.id, P))}`;
  const acts: string[] = [];
  if (mine) {
    acts.push(btn('Send gifts to Rome (50 gold)', () => confirmAct('gift_rome', { actor: P, target: mine.id }, `Send 50 gold to ${mine.name}`, () => PP.giftToRome(P)), me.gold < 50 ? 'Not enough gold' : undefined));
    acts.push(btn(`Ask for an excommunication (${PP.excommCost} gold)`, () => {
      const ts = landedLords().filter(x => x.id !== P && PP.christian(x) && x.excommunicated === undefined && tierOf(x.id) >= 2 && !x.cleric)
        .map(x => ({ x, o: opinion(mine.id, x.id) })).sort((u, v) => u.o - v.o).slice(0, 14);
      choose(`Whom should ${mine.name} cast out?`, ts, o => `${esc(o.x.name)} <small>${esc(styleOf(o.x))} · the Pope's opinion ${o.o}</small>`,
        o => confirmAct('seek_excommunication', { actor: P, target: o.x.id }, `Ask ${mine.name} to excommunicate ${o.x.name}`, () => PP.askExcommunication(P, o.x.id, (id, why, by) => HX.excommunicate(id, why, by)),
          `He needs to favour you (30 or more; you have ${f.value}) and to think a good deal worse of them than of you. If he refuses, the gold is gone.`),
        'The Pope does nothing for those he thinks better of than you.');
    }, me.gold < PP.excommCost ? 'Not enough gold' : f.value < 30 ? `He does not favour you enough (${f.value} of 30)` : undefined));
    const bastards = living().filter(x => x.bastard && (x.father === P || x.mother === P || x.house === me.house));
    if (bastards.length) acts.push(btn(`Legitimise a bastard (${PP.legitCost} gold)`, () => choose('Whom should the Pope make legitimate?', bastards, x => `${esc(x.name)} <small>${age(x)}</small>`,
      x => confirmAct('legitimise', { actor: P, target: x.id }, `Legitimise ${x.name}`, () => PP.legitimise(P, x.id), 'A legitimate child inherits in their turn.')), me.gold < PP.legitCost ? 'Not enough gold' : f.value < 10 ? `He does not favour you enough (${f.value} of 10)` : undefined));
    const t = PP.crownable(P);
    if (t) { const need = mine.id === G.papacy?.anti ? 10 : 40;
      acts.push(btn(`Ask for a royal crown (${PP.crownCost} gold)`, () => confirmAct('papal_crown', { actor: P }, `Ask ${mine.name} to make the ${t.name} a kingdom`, () => PP.askCrown(P), `You would be King of ${t.short}. Kings whose lands it touches will resent it.`),
        me.gold < PP.crownCost ? 'Not enough gold' : f.value < need ? `He does not favour you enough (${f.value} of ${need})` : undefined)); }
  }
  if (p && a && me.liege === undefined) {
    const other = mine?.id === p.id ? a : p;
    acts.push(btn(`Obey ${other.epithet ?? other.name} instead`, () => done((() => { G.papacy!.obey = other.id; remember(other.id, { about: P, text: 'Recognised me as Pope', value: 30, fade: 0 }); if (mine) remember(mine.id, { about: P, text: 'Went over to the schismatic', value: -40, fade: 0 }); return `Your lands now obey ${other.epithet ?? other.name}.`; })())));
  }
  return `<h3>The Holy See</h3>
    <p class="fine">${a && p ? 'The Church is in schism. Your vassals obey the pope you obey; the devout shun the other.' : 'The Pope can excommunicate your enemies, dissolve your marriage, legitimise a bastard and make a duke a king, for those he favours.'}</p>
    <ul class="rels">${p ? `<li>${who(p)} <small>${mine?.id === p.id ? '· you obey him' : ''}</small></li>` : ''}${a ? `<li>${who(a)} <small>antipope${mine?.id === a.id ? ' · you obey him' : ''}</small></li>` : ''}</ul>
    <div class="acts">${acts.join('')}</div>`;
}

/** homage you owe for fiefs, and homage owed to your crowns */
function homageBlock(P: number): string {
  const owe = homageOwed(P), due = homageDue(P);
  if (!owe.length && !due.length) return '';
  const rows = [
    ...owe.map(h => `<li>You hold <b>${esc(h.title.name)}</b> of ${cl(h.lord)}${h.title.repudiated !== undefined ? ' <span class="neg">(homage cast off)</span>' : ''}. You owe its levies when summoned, and nothing for the rest of your lands.</li>` +
      (h.title.repudiated === undefined ? btn(`Cast off homage for ${h.title.short}`, () => confirmAct('repudiate_homage', { actor: P, oldLiege: h.lord }, `No longer be ${C(h.lord).name}'s man for ${h.title.short}`, () => A.repudiateHomage(P, h.title.id))) : '')),
    ...due.map(h => `<li>${cl(h.holder)} holds <b>${esc(h.title.name)}</b> of your crown${h.title.repudiated !== undefined ? ' <span class="neg">and has cast off his homage</span>' : ''}.</li>` +
      btn(`Seize ${h.title.short} by war`, () => confirmAct('declare_war', { actor: P, target: h.holder }, `War to confiscate ${h.title.short}`, () => A.enforceHomage(P, h.title.id)))),
  ];
  const hist = A.historicClaims(P);
  return `<h3>Homage</h3><ul class="rels">${rows.join('')}</ul>` + (hist.length ? `<p class="fine">Historical claims of your crown: ${hist.map(k => kl(k)).join(', ')}.</p>` : '');
}

// ------------------------------------------------------------------------ county
function countyView(id: number): string {
  const k = G.counties.find(x => x.id === id)!; const hd = C(k.holder); const P = G.player;
  const chain: Character[] = []; let c: Character | undefined = hd; let g = 0;
  while (c && g++ < 8) { chain.push(c); c = c.liege !== undefined ? C(c.liege) : undefined; }
  const duchy = G.titles.find(t => t.tier === 3 && t.dejure.includes(k.id));
  const seatOf = G.titles.find(t => t.seat === k.id && t.holder !== undefined);
  const mine = k.holder === P;
  const kinds: HoldingKind[] = ['town', 'castle', 'abbey', 'port'];
  const desc: Record<HoldingKind, string> = { town: 'Trade and taxes', castle: 'Levies, cavalry, defence', abbey: 'Prestige, favour of the devout', port: 'Sea trade' };
  const claim = C(P).claims.includes(k.id) && !mine;
  const wt = A.warTargets(P).find(t => t.county.id === k.id);
  const nearMe = countiesOf(P).some(m => adjacentCounties(m).includes(k));
  const parent = k.within !== undefined ? G.counties.find(x => x.id === k.within) : undefined;
  const lords = G.counties.filter(x => x.within === k.id);
  return `<div class="cv"><h2>${esc(k.seat)} <small>${esc(parent ? `Lordship in ${parent.name}` : k.name)}</small></h2>
    ${parent ? `<p class="fine">A lordship within ${esc(parent.name)} (${kl(parent)}). Its lord answers to his own liege, not to whoever holds the county.</p>` : ''}
    ${(() => { const fam = living().filter(x => x.native === k.id && !isLanded(x)); const hs = [...new Set(fam.map(x => x.house))];
      return hs.length ? `<p class="fine">Families of ${esc(k.name)}: ${hs.map(hh => `${esc(G.houses[hh].name)} (${fam.filter(x => x.house === hh).map(cl).join(', ')})`).join('; ')}</p>` : ''; })()}
    ${lords.length ? `<p class="fine">Lordships within: ${lords.map(x => `${kl(x)} (${cl(C(x.holder))})`).join(', ')}</p>` : ''}
    ${seatOf ? `<p class="seat">Ducal seat of the ${esc(seatOf.name)}${seatOf.tier === 4 ? ' (royal seat)' : ''}</p>` : ''}
    <p>Held by ${shield(hd.house, 16)} ${cl(hd)}, ${esc(styleOf(hd))}</p>
    <p class="fine">${esc(CULTURES[k.culture]?.name ?? k.culture)} people · ${(() => { const K = G.titles.find(t => t.tier === 4 && t.dejure.includes(k.id)); const H = G.titles.filter(t => t.tier === 4 && t.historic?.includes(k.id)); return (K ? `Kingdom of ${esc(K.short)} by right` : 'Owes no crown by right') + (H.length ? ` · historically claimed by ${H.map(t => esc(t.short)).join(', ')}` : ''); })()}</p>
    <p class="chain">${chain.map(x => `${cl(x)} <small>${esc(rank(x).title)}</small>`).join(' <span>→</span> ')}</p>
    <p class="fine">${duchy ? `De jure part of the ${esc(duchy.name)}` : 'Not part of any duchy'}</p>
    <div class="hold">${kinds.map(kd => {
      const lv = k.holdings[kd]; const cost = A.BUILD_COST(lv);
      const can = mine && !k.building && lv < 3 && (kd !== 'port' || k.coastal);
      return `<div class="hd"><b>${kd}</b><span class="lv">${'■'.repeat(lv)}${'□'.repeat(3 - lv)}</span><small>${desc[kd]}</small>
        ${mine ? (can ? `<button class="btn sm" data-h="${h(() => { const r = A.build(P, k, kd); done(r); })}" ${C(P).gold < cost ? 'disabled' : ''}>Build ${cost}g</button>` : kd === 'port' && !k.coastal ? '<small>inland</small>' : '') : ''}</div>`;
    }).join('')}</div>
    ${k.building ? `<p>Building ${esc(k.building.kind)}: done ${esc(dateStr(k.building.done))}</p>` : ''}
    <div class="skills"><span><small>income</small><b>${countyIncome(k).toFixed(1)}</b></span><span><small>levy</small><b>${countyLevy(k)}</b></span><span><small>devastation</small><b>${Math.round(k.devastation * 100)}%</b></span></div>
    <div class="acts">
      ${mine && k.holdings.castle > 0 ? btn('Slight the castle', () => confirmAct('slight_castle', { actor: P, county: k }, `Pull down the castle at ${k.seat}`, () => A.slightCastle(P, k), 'Saves 0.4 gold a season in upkeep and reassures neighbours, but weakens your levy and defence.')) : ''}
      ${hd.liege === P && k.holdings.castle > 0 ? btn('Order the castle slighted', () => confirmAct('order_slighting', { actor: P, target: hd.id, county: k }, `Order ${hd.name} to slight ${k.seat}`, () => A.orderSlighting(P, k), opinion(hd.id, P) < -15 || has(hd, 'proud') ? `<b class="neg">${esc(hd.name)} may defy you.</b>` : '')) : ''}
      ${claim ? btn(`Declare war for ${k.seat}`, () => confirmAct('declare_war', { actor: P, target: k.holder, county: k }, `War for ${k.seat}`, () => A.declareWar(P, k)), wt ? undefined : 'A truce holds, or they are your liege') : ''}
      ${!mine && !claim && nearMe && !G.plots.some(p => p.owner === P) && !isAbove(P, k.holder) ? btn('Forge a claim', () => { G.plots.push({ id: G.nextId++, kind: 'claim', owner: P, target: k.holder, county: k.id, members: [], progress: 0, discovered: false, started: G.turn }); done('Your clerks begin searching the charters.'); }) : ''}
    </div></div>`;
}

// ------------------------------------------------------------------------ realm
function realmView(): string {
  const P = G.player; const me = C(P);
  const decisions = G.decisions.map(d => `<div class="dec"><p>${rich(d.text)}</p>${d.why ? `<details><summary>Why</summary><ul class="why">${d.why.map(w => `<li>${rich(w)}</li>`).join('')}</ul></details>` : ''}
    <div class="row">${d.options.map(o => `<button class="btn${o === d.options[0] ? ' primary' : ''}" data-h="${h(() => done(resolveDecision(d.id, o.act, o.arg)))}">${esc(o.label)}</button>`).join('')}</div></div>`).join('');
  const vas = vassalsOf(P).sort((a, b) => tierOf(b.id) - tierOf(a.id) || realmCounties(b.id).length - realmCounties(a.id).length);
  const vrows = vas.map(v => {
    const ap = apparentOpinion(P, v.id, P);
    const plot = G.plots.find(p => p.owner === v.id && p.target === P && p.discovered);
    return `<tr><td>${shield(v.house, 14)} ${cl(v)}<small>${esc(styleOf(v))}</small></td><td class="num">${realmCounties(v.id).length}</td>
      <td><span class="${ap.value < -10 ? 'neg' : ap.value > 10 ? 'pos' : ''}">${demeanour(ap.value)}${ap.masked ? '' : ` ${fmt(ap.value)}`}</span>${plot ? ' <b class="neg">plotting</b>' : ''}</td>
      <td><small>${v.ambition && seesThrough(P, v.id) ? esc(AMBITION_TEXT[v.ambition.kind]) : '?'}</small></td></tr>`;
  }).join('');
  const court = courtOf(P);
  const council = (['marshal', 'steward', 'spymaster', 'chancellor'] as CouncilSeat[]).map(s => {
    const w = G.council[P]?.[s];
    return `<div class="seat"><small>${s}</small>${w !== undefined && C(w)?.alive ? `${cl(w)} <b>${councilSkill(P, s)}</b>` : '<em>vacant</em>'}</div>`;
  }).join('');
  const wars = G.wars.filter(w => [...w.attackers, ...w.defenders].includes(P) || w.attacker === P || w.defender === P).map(w => {
    const att = w.attackers.includes(P) || w.attacker === P;
    const score = att ? w.score : -w.score;
    return `<div class="war"><b>${cl(w.attacker)} vs ${cl(w.defender)}</b> <small>${w.kind}${w.county ? ' · ' + kl(G.counties.find(k => k.id === w.county)!) : ''}</small>
      <div class="bar"><i style="width:${50 + score / 2}%"></i></div><small>Your side ${score >= 0 ? 'leads' : 'trails'} (${fmt(score)}); 100 wins.</small></div>`;
  }).join('');
  const plotsMine = G.plots.filter(p => p.owner === P).map(p => `<li>${p.kind} against ${cl(p.target)}: ${Math.round(p.progress)}%${p.discovered ? ' <b class="neg">(discovered)</b>' : ''}</li>`).join('');
  const plotsVs = G.plots.filter(p => p.target === P && p.discovered).map(p => `<li>${cl(p.owner)}'s ${p.kind} plot${p.members.length ? ` with ${p.members.map(cl).join(', ')}` : ''}</li>`).join('');
  const prisoners = living().filter(x => x.prisonerOf === P).map(x => `<li>${cl(x)}</li>`).join('');
  const heir = heirsOf(me)[0];
  return `<div class="rv">
    ${decisions ? `<h3>Matters awaiting you</h3>${decisions}` : ''}
    ${C(P).excommunicated !== undefined ? `<p class="amb neg">You are excommunicated. The devout shun you, and pious vassals may not answer your summons. Do penance from your own person view.</p>` : ''}
    ${(() => { const t = HX.constrained(P); return t ? `<p class="amb">The ordinances bind you until ${esc(dateStr(t.constrained!.until))}: no wars, grants or revocations without ${t.constrained!.by.filter(id => C(id)?.alive).map(cl).join(', ')}.</p>` : ''; })()}
    ${C(P).regency ? `<p class="amb">You are a child. Your guardian ${cl(C(P).regency!.guardian)} rules in your name until you are ${F.MAJORITY}, and has taken ${Math.round(C(P).regency!.took)} gold from your treasury so far.</p>` : ''}
    <div class="summary"><span><small>Realm</small><b>${realmCounties(P).filter(k => k.within === undefined).length}</b> counties${(() => { const n = realmCounties(P).filter(k => k.within !== undefined).length; return n ? ` · ${n} lordships` : ''; })()}</span><span><small>Your levies</small><b>${countiesOf(P).reduce((s, k) => s + countyLevy(k), 0)}</b></span>
      <span><small>Liege</small>${me.liege !== undefined ? cl(me.liege) : '<b>none</b>'}</span><span><small>Heir</small>${heir ? cl(heir) : '<b class="neg">none!</b>'}</span></div>
    <h3>Your army</h3><div class="acts">${me.raised !== undefined
      ? `<p class="fine">Under arms since ${esc(dateStr(me.raised))}: about ${countiesOf(P).reduce((s, k) => s + countyLevy(k), 0)} men, upkeep ${A.upkeep(P)} gold a season.</p>` + btn('Stand down', () => confirmAct('stand_down', { actor: P, county: countiesOf(P)[0] }, 'Send the levies home', () => A.standDown(P)), A.atWar(P) ? 'Not while at war' : undefined)
      : `<p class="fine">At home. Levies raised before a war fight at full strength from the first season; late musters arrive at half strength.</p>` + btn('Raise your levies', () => confirmAct(A.atWar(P) ? 'raise_for_war' : 'raise_levies', { actor: P, county: countiesOf(P)[0] }, 'Raise your levies', () => A.raiseLevies(P), `Upkeep about ${Math.round(countiesOf(P).reduce((s, k) => s + countyLevy(k), 0) / 6) / 10} gold a season. Castles cost ${A.castleUpkeep(P).toFixed(1)} a season regardless.`), countiesOf(P).length ? undefined : 'No lands')}</div>
    ${homageBlock(P)}
    ${holySeeBlock(P)}
    ${wars ? `<h3>Wars</h3>${wars}` : ''}
    <h3>Council</h3><div class="council">${council}</div>
    ${(() => { const b = marriageBloc(P); return b.length ? `<h3>Joined by marriage</h3><p class="fine">Lords who may ride to your aid, and think twice before fighting you.</p><ul class="rels">${b.map(x => `<li>${shield(x.c.house, 14)} ${cl(x.c)} <small>${esc(x.text)} · ${esc(primaryTitle(x.c.id)?.short ?? countiesOf(x.c.id)[0]?.seat ?? '')}</small> ${sgn(opinion(x.c.id, P))}</li>`).join('')}</ul>` : ''; })()}
    ${(() => { const h0 = C(P).house; const ts = (G.treaties ?? []).filter(t => t.a === h0 || t.b === h0).sort((a, b) => b.strength - a.strength);
      return ts.length ? `<h3>Treaties</h3><p class="fine">Pacts weaken each season, faster once those who swore them are dead. A marriage treaty ends with the marriage.</p><ul class="rels">${ts.map(t => { const o = t.a === h0 ? t.b : t.a; const hd = houseHead(o);
        return `<li>${shield(o, 14)} ${esc(t.kind === 'marriage' ? 'Marriage alliance' : t.kind === 'peace' ? 'Peace' : 'Alliance')} with the house of ${esc(G.houses[o].name)}${hd ? ` (${cl(hd)})` : ''} <small>${t.couple ? `rests on ${cl(t.couple[0])} and ${cl(t.couple[1])} · ` : ''}sworn by ${t.signers.map(id => C(id)?.alive ? cl(id) : `${esc(C(id)?.name ?? '?')} †`).join(' and ')}</small> <b>${Math.round(t.strength * 100)}%</b></li>`; }).join('')}</ul>` : ''; })()}
    <h3>Vassals</h3>${vrows ? `<div class="scroll"><table class="vt"><thead><tr><th>Lord</th><th class="num">Counties</th><th>Demeanour</th><th>Wants</th></tr></thead><tbody>${vrows}</tbody></table></div>` : '<p class="fine">You have no vassals. Grant land to kin or courtiers to make some.</p>'}
    ${court.length ? `<h3>Your court</h3><p class="fam">${court.map(x => `${cl(x)} <small>${age(x)}</small>`).join(', ')}</p>` : ''}
    ${plotsMine || plotsVs ? `<h3>Plots</h3><ul>${plotsMine}${plotsVs}</ul>` : ''}
    ${prisoners ? `<h3>Your prisoners</h3><ul>${prisoners}</ul>` : ''}
    <h3>Recent news</h3><ul class="log">${G.log.filter(e => e.mine).slice(-6).reverse().map(logItem).join('')}</ul>
    <div class="row"><button class="btn" data-h="${h(() => { save(); toast('Saved in this browser.'); })}">Save</button><button class="btn" data-h="${h(() => { closeSheet(); startScreen(); })}">New game</button></div>
  </div>`;
}

// ------------------------------------------------------------------------ house
function familyView(): string {
  const hs = G.houses[C(G.player).house];
  const mem = living().filter(x => x.house === hs.id).sort((a, b) => a.born - b.born);
  const dead = Object.values(G.chars).filter(x => x.house === hs.id && !x.alive).sort((a, b) => (b.died ?? 0) - (a.died ?? 0)).slice(0, 8);
  const heirs = heirsOf(C(G.player)).slice(0, 4);
  const ts = G.titles.filter(t => t.holder !== undefined && C(t.holder).house === hs.id);
  const tally: Record<string, number> = {}; for (const a of G.acts.filter(a => a.house === hs.id)) tally[a.base] = (tally[a.base] ?? 0) + 1;
  return `<div class="fv"><div class="ph">${shield(hs.id, 46)}<div><h2>House of ${esc(hs.name)}</h2><p>Prestige ${Math.round(hs.prestige)} · ${mem.length} living · ${ts.length ? 'Holds ' + ts.map(t => esc(t.name)).join(', ') : 'No ducal title'}</p></div></div>
    <h3>Line of succession</h3><ol>${heirs.map(x => `<li>${cl(x)} <small>${age(x)}, ${esc(styleOf(x))}</small></li>`).join('') || '<li class="neg">No heir: the house is in danger</li>'}</ol>
    <h3>Living members</h3><ul class="members">${mem.map(x => `<li>${cl(x)} <small>${x.sex === 'M' ? '♂' : '♀'} ${age(x)} · ${esc(styleOf(x))}${x.spouse !== undefined ? ` · wed to ${esc(C(x.spouse).name)}` : ''}</small></li>`).join('')}</ul>
    ${Object.keys(tally).length ? `<h3>How your house has acted</h3><p class="fam">${Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(A.BASE_TYPES[k]?.label ?? k)} <b>${v}</b>`).join(' · ')}</p>` : ''}
    ${dead.length ? `<h3>Ancestors</h3><p class="fam">${dead.map(x => `${cl(x)} <small>${x.born}–${x.died}</small>`).join(', ')}</p>` : ''}</div>`;
}

// ------------------------------------------------------------------------ chronicle
function logItem(e: Game['log'][number]) {
  return `<li class="k-${e.kind}"><small>${esc(dateStr(e.t))}</small> ${rich(e.text)}${e.why?.length ? `<details><summary>Why</summary><ul class="why">${e.why.map(w => `<li>${rich(w)}</li>`).join('')}</ul></details>` : ''}</li>`;
}
function chronView() {
  const f = ui.chron;
  const items = G.log.filter(e => f === 'all' ? e.kind !== 'court' || e.mine : f === 'mine' ? e.mine : f === 'war' ? e.kind === 'war' || e.kind === 'battle' : e.kind === 'court' || e.kind === 'plot');
  return `<div class="chips">${(['mine', 'all', 'war', 'court'] as const).map(x => `<button class="chip${f === x ? ' on' : ''}" data-h="${h(() => { ui.chron = x; render(); })}">${{ mine: 'Your house', all: 'The realm', war: 'Wars', court: 'Court & plots' }[x]}</button>`).join('')}</div>
    <ul class="log">${items.slice(-150).reverse().map(logItem).join('') || '<li class="fine">Nothing yet.</li>'}</ul>`;
}

// ------------------------------------------------------------------------ codex
function codexView() {
  const ph = C(G.player).house;
  const count = (base: string, mine: boolean) => G.acts.filter(a => a.base === base && (!mine || a.house === ph)).length;
  return `<div class="codex"><p class="fine">Every deed is a concrete action built on a base action type. The base type decides who reacts and how; concrete actions scale or add to it. Counts are everything recorded this game.</p>
    ${Object.values(A.BASE_TYPES).map(b => `<details><summary><b>${esc(b.label)}</b> <small>${esc(b.desc)}</small><span class="cnt">${count(b.id, true)} / ${count(b.id, false)}</span></summary>
      <table class="rx"><thead><tr><th>Group</th><th>Memory</th><th class="num">Opinion</th><th class="num">Fades</th></tr></thead><tbody>
      ${b.reactions.map(r => `<tr><td>${esc(A.GROUP_LABEL[r.group])}</td><td>${esc(r.text)}${r.about === 'target' ? ' <small>(about target)</small>' : ''}</td><td class="num">${sgn(r.value)}</td><td class="num">${r.fade ? Math.round(r.fade / 4) + 'y' : 'never'}</td></tr>`).join('')}
      </tbody></table>
      <p class="fam">${b.prestige.actor ? `Actor prestige ${fmt(b.prestige.actor)}. ` : ''}${b.prestige.target ? `Target prestige ${fmt(b.prestige.target)}. ` : ''}Extended by: ${Object.values(A.ACTIONS).filter(a => a.base === b.id).map(a => `<span class="tr">${esc(a.label)}${a.scale ? ` ×${a.scale}` : ''}</span>`).join(' ')}</p></details>`).join('')}
    <p class="fine">Counts: your house / everyone.</p></div>`;
}

// ------------------------------------------------------------------------ battle
function battlePrompt() {
  const pb = G.pendingBattle!; const k = G.counties.find(x => x.id === pb.county)!;
  const mineAtt = pb.attackers.leader === G.player || pb.attackers.retinues.some(r => r.lord === G.player);
  const my = mineAtt ? pb.attackers : pb.defenders, their = mineAtt ? pb.defenders : pb.attackers;
  const list = (a: typeof my) => a.retinues.map(r => { const o = r.lord === a.leader ? null : opinion(r.lord, a.leader); return `<li>${shield(C(r.lord).house, 14)} ${cl(r.lord)} <small>${r.men} men${o === null ? ', commander' : `, opinion of commander ${fmt(o)}`}</small></li>`; }).join('');
  sheet(`<p class="kicker">Battle</p><h2>The armies meet at ${esc(k.seat)}</h2>
    <div class="cols"><div><h3>Your side · ${armySize(my)}</h3><ul class="rels">${list(my)}</ul></div><div><h3>The enemy · ${armySize(their)}</h3><ul class="rels">${list(their)}</ul></div></div>
    <p class="fine">Each banner is a lord's retinue. Lords who resent their commander may hesitate, refuse orders, or change sides if the day goes badly.</p>
    <div class="row"><button class="btn primary" data-h="${h(fight)}">Take the field</button><button class="btn" data-h="${h(() => finishBattle(autoResolve(pb)))}">Let the captains decide</button></div>`);
}
function fight() {
  closeSheet();
  const pb = G.pendingBattle!; const k = G.counties.find(x => x.id === pb.county)!;
  const ov = $('#battle'); ov.classList.add('on');
  ov.innerHTML = `<div class="bhead"><b>Battle of ${esc(k.seat)}</b><span id="bstat"></span><div class="row">
      <button class="btn sm" id="b-all">Select all</button><button class="btn sm" id="b-adv">Advance</button><button class="btn sm" id="b-hold">Hold</button><button class="btn sm" id="b-line" title="Re-form the selected units into line where they stand">Form line</button>
      <button class="btn sm" id="b-pause">Pause</button><button class="btn sm" id="b-speed">Speed ×1</button><button class="btn sm" id="b-auto">Resolve</button></div></div>
    <div class="bbody"><div id="bfield"></div><aside><div id="binfo"><p class="fine">Click a unit or drag a box to select. Click ground to move, click an enemy to attack. Space pauses.</p></div><ul id="bfeed"></ul></aside></div>`;
  const b = new Battle(pb, $('#bfield'), res => { ov.classList.remove('on'); ov.innerHTML = ''; ui.battle = undefined; finishBattle(res); }, html => { $('#binfo').innerHTML = html || '<p class="fine">Nothing selected.</p>'; });
  ui.battle = b;
  $('#b-all').onclick = () => b.command('all'); $('#b-adv').onclick = () => b.command('advance'); $('#b-hold').onclick = () => b.command('hold'); $('#b-line').onclick = () => b.command('line');
  $('#b-pause').onclick = () => { b.paused = !b.paused; $('#b-pause').textContent = b.paused ? 'Resume' : 'Pause'; };
  $('#b-speed').onclick = () => { b.speed = b.speed === 1 ? 2 : b.speed === 2 ? 4 : 1; $('#b-speed').textContent = `Speed ×${b.speed}`; };
  $('#b-auto').onclick = () => b.finish();
  const tick = () => {
    if (!ui.battle) return;
    const s = (side: 'att' | 'def') => Math.round(b.active(side).reduce((a, u) => a + u.men, 0));
    $('#bstat').textContent = `${b.mySide === 'att' ? 'You' : 'Enemy'} ${s('att')} · ${s('def')} ${b.mySide === 'def' ? 'You' : 'Enemy'}`;
    $('#bfeed').innerHTML = b.feed.map(f => `<li>${esc(f)}</li>`).join('');
    setTimeout(tick, 300);
  };
  tick();
}
function finishBattle(res: BattleResult) {
  const pb = G.pendingBattle!; G.pendingBattle = undefined;
  applyBattle(pb, res);
  const mineAtt = pb.attackers.leader === G.player || pb.attackers.retinues.some(r => r.lord === G.player);
  const won = (res.winner === 'att') === mineAtt;
  const fate: Record<string, string> = { held: 'held the line', fled: 'fled', treason: 'turned coat', routed: 'was routed', valour: 'fought with great valour' };
  save(); render();
  sheet(`<p class="kicker">Battle</p><h2>${won ? 'Victory' : 'Defeat'}</h2><p>Losses: ${mineAtt ? res.attLoss : res.defLoss} of ours, ${mineAtt ? res.defLoss : res.attLoss} of theirs.</p>
    <ul class="rels">${res.outcomes.map(o => `<li>${cl(o.lord)} <small>${fate[o.fate]}${o.lordFate ? `, and was ${o.lordFate}` : ''} · lost ${o.losses}</small></li>`).join('')}</ul>
    <p class="fine">Everyone who stood beside these lords will remember what they saw.</p><div class="row"><button class="btn primary" data-h="${h(closeSheet)}">Continue</button></div>`);
}

void primaryTitle; void why; void memStrength; void kin; void has;
declare global { interface Window { claude?: { hot?: { snapshot?: (f: () => unknown) => void; ready?: (f: (d: unknown) => void) => void; data?: unknown } } } }
