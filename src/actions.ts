/**
 * ACTION TYPES
 * ------------
 * Every deed in the game is a concrete action (e.g. `create_duchy`) that extends one BASE
 * action type (e.g. ELEVATION). The base type defines *who reacts and how*: a list of
 * stakeholder groups, each with an opinion memory and a fade time. Concrete actions
 * inherit those reactions, can scale them, override individual groups or add their own.
 *
 * All performed actions are recorded in G.acts so the game can tally them per house and
 * per base type (reputation, AI personality, later: achievements, laws, legitimacy...).
 */
import { Character, County, Title, CouncilSeat, HoldingKind, War } from './model';
import { marriageTreaty } from './treaties';
import {
  G, C, has, kin, living, isLanded, remember, opinion, vassalsOf, topLiege, tierOf, titlesOf, countiesOf,
  realmCounties, realmMembers, log, link, klink, chance, rnd, clamp, newId, why, gossip, adjacentCounties,
  courtOf, bordering, houseHead, age, isAbove, primaryTitle, fmt, canSwearTo, homageOwed, kingdomOf, marriageBloc, affinity, treaties, treatyStrength, groupOf, cultureOf,
} from './core';
export { atWar };

// ---------- stakeholder groups ------------------------------------------------------------
export type Group =
  | 'target' | 'targetKin' | 'actorKin' | 'peers' | 'rivalsOfTarget' | 'friendsOfTarget'
  | 'actorVassals' | 'actorCourt' | 'targetLiege' | 'oldLiege' | 'newLiege' | 'dispossessed'
  | 'neighbours' | 'pious' | 'witnesses' | 'realm' | 'passedOver';

export const GROUP_LABEL: Record<Group, string> = {
  target: 'The target', targetKin: "Target's close kin", actorKin: 'Your close kin', peers: 'Holders of equal rank',
  rivalsOfTarget: "Target's rivals", friendsOfTarget: "Target's friends", actorVassals: 'Your vassals',
  actorCourt: 'Your court', targetLiege: "Target's liege", oldLiege: 'Former liege', newLiege: 'New liege',
  dispossessed: 'Lords who lose land or rights', neighbours: 'Neighbouring lords', pious: 'The devout',
  witnesses: 'Witnesses', realm: 'Lords of the realm', passedOver: 'Ambitious men passed over',
};

export interface Reaction {
  group: Group;
  value: number;
  fade: number;                 // turns; 0 = permanent
  text: string;                 // memory text, may use {actor} {target} {title} {county}
  about?: 'actor' | 'target';   // whom the memory is about (default actor)
  secret?: boolean;
  tag?: string;
}
export interface BaseType {
  id: string; label: string; desc: string;
  reactions: Reaction[];
  prestige: { actor?: number; target?: number };
}
export interface ActionDef {
  id: string; base: string; label: string;
  scale?: number;                                   // multiplies every inherited reaction value
  override?: Partial<Record<Group, Partial<Reaction>>>; // replace parts of inherited reactions
  extra?: Reaction[];                                // additional reactions
  prestige?: { actor?: number; target?: number };
}

export const BASE_TYPES: Record<string, BaseType> = {
  ELEVATION: {
    id: 'ELEVATION', label: 'Elevation', desc: 'Raising someone to a higher rank or dignity.',
    prestige: { actor: 20, target: 150 },
    reactions: [
      { group: 'target', value: 45, fade: 100, text: 'Raised me to {title}' },
      { group: 'targetKin', value: 15, fade: 60, text: 'Raised our house to {title}' },
      { group: 'peers', value: -20, fade: 40, text: 'Elevated the upstart {target}' },
      { group: 'peers', value: -15, fade: 60, text: 'An upstart among us', about: 'target' },
      { group: 'rivalsOfTarget', value: -10, fade: 30, text: 'Favoured my rival {target}' },
      { group: 'rivalsOfTarget', value: -10, fade: 40, text: 'Rose above me', about: 'target' },
      { group: 'dispossessed', value: -40, fade: 0, text: 'Carved {title} from my lands' },
    ],
  },
  FAVOUR: {
    id: 'FAVOUR', label: 'Favour', desc: 'Granting land, office or wealth to one person.',
    prestige: { target: 15 },
    reactions: [
      { group: 'target', value: 25, fade: 40, text: 'Showed me favour' },
      { group: 'targetKin', value: 5, fade: 20, text: 'Favoured my kin' },
      { group: 'rivalsOfTarget', value: -8, fade: 20, text: 'Favours my rival {target}' },
    ],
  },
  LARGESSE: {
    id: 'LARGESSE', label: 'Largesse', desc: 'Public generosity: feasts, tourneys, alms.',
    prestige: { actor: 30 },
    reactions: [{ group: 'witnesses', value: 10, fade: 12, text: 'A splendid feast' }],
  },
  SLIGHT: {
    id: 'SLIGHT', label: 'Slight', desc: 'Insults, refusals and public humiliation.',
    prestige: { actor: -5 },
    reactions: [
      { group: 'target', value: -25, fade: 40, text: 'Insulted me', tag: 'insult' },
      { group: 'targetKin', value: -8, fade: 20, text: 'Insulted my kin' },
      { group: 'rivalsOfTarget', value: 8, fade: 20, text: 'Put {target} in their place' },
    ],
  },
  DISPOSSESSION: {
    id: 'DISPOSSESSION', label: 'Dispossession', desc: 'Taking land or titles away.',
    prestige: { actor: -20, target: -100 },
    reactions: [
      { group: 'target', value: -80, fade: 0, text: 'Stole {county} from me' },
      { group: 'targetKin', value: -30, fade: 80, text: 'Dispossessed my kin' },
      { group: 'actorVassals', value: -12, fade: 40, text: 'A tyrant: revoked {target}\'s lands' },
      { group: 'rivalsOfTarget', value: 10, fade: 20, text: 'Humbled {target}' },
    ],
  },
  PUNISHMENT: {
    id: 'PUNISHMENT', label: 'Punishment', desc: 'Imprisonment and justice.',
    prestige: { actor: 5 },
    reactions: [
      { group: 'target', value: -60, fade: 0, text: 'Threw me in chains' },
      { group: 'targetKin', value: -25, fade: 60, text: 'Imprisoned my kin' },
      { group: 'actorVassals', value: -8, fade: 24, text: 'Imprisoned {target}' },
    ],
  },
  CLEMENCY: {
    id: 'CLEMENCY', label: 'Clemency', desc: 'Pardons, releases and mercy.',
    prestige: { actor: 10 },
    reactions: [
      { group: 'target', value: 30, fade: 40, text: 'Showed me mercy' },
      { group: 'targetKin', value: 12, fade: 30, text: 'Spared my kin' },
    ],
  },
  ALLIANCE: {
    id: 'ALLIANCE', label: 'Alliance', desc: 'Marriages and pacts between houses.',
    prestige: { actor: 25, target: 25 },
    reactions: [
      { group: 'target', value: 25, fade: 0, text: 'Bound by marriage' },
      { group: 'rivalsOfTarget', value: -6, fade: 30, text: 'Allied with my rival {target}' },
    ],
  },
  BETRAYAL: {
    id: 'BETRAYAL', label: 'Betrayal', desc: 'Breaking oaths and fealty.',
    prestige: { actor: -60 },
    reactions: [
      { group: 'oldLiege', value: -80, fade: 0, text: 'Broke fealty to me' },
      { group: 'realm', value: -10, fade: 40, text: 'Oathbreaker' },
      { group: 'newLiege', value: 15, fade: 40, text: 'Came over to my banner' },
    ],
  },
  AGGRESSION: {
    id: 'AGGRESSION', label: 'Aggression', desc: 'Declaring war and raiding.',
    prestige: { actor: 10 },
    reactions: [
      { group: 'target', value: -50, fade: 60, text: 'Made war on me' },
      { group: 'targetKin', value: -20, fade: 40, text: 'Made war on my kin' },
      { group: 'targetLiege', value: -15, fade: 30, text: 'Disturbed the peace of my realm' },
    ],
  },
  PIETY: {
    id: 'PIETY', label: 'Piety', desc: 'Founding abbeys and endowing the Church.',
    prestige: { actor: 40 },
    reactions: [{ group: 'pious', value: 10, fade: 40, text: 'A friend of the Church' }],
  },
  CONSTRUCTION: {
    id: 'CONSTRUCTION', label: 'Construction', desc: 'Building towns, castles and ports.',
    prestige: { actor: 10 },
    reactions: [],
  },
  SCHEME: {
    id: 'SCHEME', label: 'Scheme', desc: 'Plots, forged claims and murder, once exposed.',
    prestige: { actor: -40 },
    reactions: [
      { group: 'target', value: -60, fade: 0, text: 'Plotted against me' },
      { group: 'targetKin', value: -25, fade: 60, text: 'Plotted against my kin' },
    ],
  },
  BOND: {
    id: 'BOND', label: 'Bond', desc: 'Friendship, counsel and shared experience.',
    prestige: {},
    reactions: [{ group: 'target', value: 15, fade: 40, text: 'A true friend' }],
  },
  SCANDAL: {
    id: 'SCANDAL', label: 'Scandal', desc: 'Affairs and dishonour made public.',
    prestige: { actor: -30 },
    reactions: [
      { group: 'target', value: -50, fade: 0, text: 'Seduced my spouse' },
      { group: 'targetKin', value: -15, fade: 60, text: 'Dishonoured my kin' },
      { group: 'rivalsOfTarget', value: 5, fade: 20, text: 'Made a cuckold of {target}' },
    ],
  },
  EXACTION: {
    id: 'EXACTION', label: 'Exaction', desc: 'Demanding money, service or hostages.',
    prestige: {},
    reactions: [
      { group: 'target', value: -15, fade: 30, text: 'Squeezed me for silver' },
      { group: 'actorVassals', value: -4, fade: 20, text: 'A grasping liege' },
    ],
  },
  MOBILISATION: {
    id: 'MOBILISATION', label: 'Mobilisation', desc: 'Raising or standing down armies.',
    prestige: {},
    reactions: [
      { group: 'neighbours', value: -6, fade: 12, text: 'Musters troops near my border' },
      { group: 'targetLiege', value: -4, fade: 12, text: 'Musters an army without my leave' },
    ],
  },
  DEMOLITION: {
    id: 'DEMOLITION', label: 'Demolition', desc: 'Slighting castles and walls.',
    prestige: { actor: -5 },
    reactions: [
      { group: 'target', value: -35, fade: 80, text: 'Forced me to slight my castle at {county}' },
      { group: 'neighbours', value: 6, fade: 30, text: 'Pulled down the castle at {county}' },
      { group: 'targetLiege', value: 8, fade: 30, text: 'Slighted the castle at {county}' },
    ],
  },
  VALOUR: {
    id: 'VALOUR', label: 'Valour', desc: 'Courage witnessed in battle.',
    prestige: { actor: 40 },
    reactions: [{ group: 'witnesses', value: 12, fade: 40, text: 'Fought bravely at {county}' }],
  },
  COWARDICE: {
    id: 'COWARDICE', label: 'Cowardice', desc: 'Flight or treachery witnessed in battle.',
    prestige: { actor: -40 },
    reactions: [{ group: 'witnesses', value: -20, fade: 60, text: 'Fled the field at {county}' }],
  },
};

// ---- the history set: types drawn from the 12th to 14th centuries (see docs/history-mapping.md)
Object.assign(BASE_TYPES, {
  REGENCY: {
    id: 'REGENCY', label: 'Regency', desc: 'Ruling for a child: guardianship of a minor heir, their lands and their marriage.',
    prestige: { actor: 15 },
    reactions: [
      { group: 'passedOver', value: -12, fade: 40, text: 'Took the guardianship of {target} over me' },
      { group: 'targetKin', value: -5, fade: 30, text: 'Holds {target} in wardship' },
    ],
  },
  COERCION: {
    id: 'COERCION', label: 'Coercion', desc: 'Forcing a ruler or guardian to yield by threat of arms.',
    prestige: { actor: 20, target: -40 },
    reactions: [
      { group: 'target', value: -40, fade: 0, text: 'Forced me to yield' },
      { group: 'peers', value: -6, fade: 30, text: 'Takes by force what is not his' },
      { group: 'rivalsOfTarget', value: 10, fade: 30, text: 'Humbled {target}' },
    ],
  },
} as Record<string, BaseType>);

export const ACTIONS: Record<string, ActionDef> = {
  betrothal: { id: 'betrothal', base: 'ALLIANCE', label: 'Arrange a betrothal', scale: 0.6 },
  break_betrothal: { id: 'break_betrothal', base: 'SLIGHT', label: 'Break a betrothal', scale: 1.5, override: { target: { text: 'Broke the betrothal with my kin', fade: 80 } }, extra: [{ group: 'targetKin', value: -15, fade: 60, text: 'Jilted my kin' }] },
  appoint_guardian: { id: 'appoint_guardian', base: 'REGENCY', label: 'Take a guardianship' },
  seize_guardianship: { id: 'seize_guardianship', base: 'COERCION', label: 'Seize a guardianship', scale: 0.8, extra: [{ group: 'targetKin', value: 5, fade: 30, text: 'Freed {target} from a bad guardian' }] },
  create_duchy: { id: 'create_duchy', base: 'ELEVATION', label: 'Create a ducal seat', scale: 1.2 },
  grant_duchy: { id: 'grant_duchy', base: 'ELEVATION', label: 'Grant a duchy', override: { dispossessed: { value: -25 } } },
  grant_county: {
    id: 'grant_county', base: 'FAVOUR', label: 'Grant a county', scale: 1.4,
    override: { target: { text: 'Granted me {county}', fade: 120 } },
    extra: [
      { group: 'neighbours', value: -5, fade: 20, text: 'Planted {target} on my border' },
      { group: 'passedOver', value: -12, fade: 40, text: 'Gave {county} to {target} instead of me' },
    ],
  },
  appoint: { id: 'appoint', base: 'FAVOUR', label: 'Appoint to council', override: { target: { text: 'Gave me a council seat' } } },
  dismiss: { id: 'dismiss', base: 'SLIGHT', label: 'Dismiss from council', scale: 0.8, override: { target: { text: 'Dismissed me from the council' } } },
  gift: { id: 'gift', base: 'FAVOUR', label: 'Send a gift', scale: 0.8, override: { target: { text: 'Sent me gifts', tag: 'gift' } } },
  feast: { id: 'feast', base: 'LARGESSE', label: 'Hold a feast' },
  insult: { id: 'insult', base: 'SLIGHT', label: 'Insult' },
  deny_petition: { id: 'deny_petition', base: 'SLIGHT', label: 'Deny a petition', scale: 0.5, override: { target: { text: 'Refused my petition' } }, prestige: { actor: 0 } },
  revoke_county: { id: 'revoke_county', base: 'DISPOSSESSION', label: 'Revoke a county' },
  revoke_duchy: {
    id: 'revoke_duchy', base: 'DISPOSSESSION', label: 'Revoke a duchy', scale: 1.2,
    override: { target: { text: 'Stripped me of {title}' }, rivalsOfTarget: { text: 'Brought down {target}' } },
    extra: [{ group: 'peers', value: -15, fade: 60, text: 'No duke is safe from them' }],
  },
  imprison: { id: 'imprison', base: 'PUNISHMENT', label: 'Imprison' },
  imprison_just: { id: 'imprison_just', base: 'PUNISHMENT', label: 'Imprison a plotter', override: { actorVassals: { value: 0 } }, prestige: { actor: 20 } },
  pardon: { id: 'pardon', base: 'CLEMENCY', label: 'Pardon' },
  release: { id: 'release', base: 'CLEMENCY', label: 'Release a prisoner', scale: 0.8 },
  ransom: { id: 'ransom', base: 'CLEMENCY', label: 'Ransom a prisoner', scale: 0.3, prestige: { actor: 0 } },
  marriage: { id: 'marriage', base: 'ALLIANCE', label: 'Arrange a marriage' },
  transfer_fealty: { id: 'transfer_fealty', base: 'BETRAYAL', label: 'Swear fealty elsewhere' },
  repudiate_homage: { id: 'repudiate_homage', base: 'BETRAYAL', label: 'Cast off homage for a fief', scale: 0.8 },
  concede_sovereignty: { id: 'concede_sovereignty', base: 'CLEMENCY', label: 'Accept a lost homage', scale: 0.5, prestige: { actor: -80 } },
  revolt: { id: 'revolt', base: 'BETRAYAL', label: 'Revolt against liege', override: { realm: { value: -5 } } },
  battle_treason: { id: 'battle_treason', base: 'BETRAYAL', label: 'Turn coat in battle', scale: 1.2, extra: [{ group: 'witnesses', value: -40, fade: 0, text: 'Turned coat at {county}' }] },
  declare_war: { id: 'declare_war', base: 'AGGRESSION', label: 'Declare war' },
  build_abbey: { id: 'build_abbey', base: 'PIETY', label: 'Endow an abbey' },
  build_castle: {
    id: 'build_castle', base: 'CONSTRUCTION', label: 'Raise a castle',
    extra: [
      { group: 'neighbours', value: -6, fade: 30, text: 'Fortifies the border at {county}' },
      { group: 'targetLiege', value: -5, fade: 30, text: 'Grows too strong at {county}' },
    ],
  },
  build_town: { id: 'build_town', base: 'CONSTRUCTION', label: 'Expand a town' },
  build_port: { id: 'build_port', base: 'CONSTRUCTION', label: 'Build a port' },
  raise_levies: { id: 'raise_levies', base: 'MOBILISATION', label: 'Raise levies' },
  raise_for_war: { id: 'raise_for_war', base: 'MOBILISATION', label: 'Muster for war', scale: 0.3 },
  stand_down: { id: 'stand_down', base: 'MOBILISATION', label: 'Stand down', override: { neighbours: { value: 3, text: 'Sent his levies home' }, targetLiege: { value: 0 } } },
  slight_castle: { id: 'slight_castle', base: 'DEMOLITION', label: 'Slight own castle' },
  order_slighting: { id: 'order_slighting', base: 'DEMOLITION', label: 'Order a castle slighted', override: { targetLiege: { value: 0 } } },
  slight_conquered: { id: 'slight_conquered', base: 'DEMOLITION', label: 'Slight a conquered castle', override: { neighbours: { value: 2 } }, extra: [{ group: 'targetKin', value: -10, fade: 40, text: 'Tore down our castle at {county}' }] },
  valour: { id: 'valour', base: 'VALOUR', label: 'Valour in battle' },
  flight: { id: 'flight', base: 'COWARDICE', label: 'Flight in battle' },
  plot_exposed: { id: 'plot_exposed', base: 'SCHEME', label: 'Exposed plot' },
  quarrel: { id: 'quarrel', base: 'SLIGHT', label: 'Quarrel', scale: 0.6, override: { target: { text: 'Quarrelled with me over precedence' } }, prestige: { actor: 0 } },
  border_dispute: { id: 'border_dispute', base: 'SLIGHT', label: 'Border dispute', scale: 0.8, override: { target: { text: 'Disputes our border at {county}', fade: 60 } }, prestige: { actor: 0 } },
  slander: { id: 'slander', base: 'SCHEME', label: 'Slander exposed', scale: 0.5 },
  friendship: { id: 'friendship', base: 'BOND', label: 'Friendship' },
  counsel: { id: 'counsel', base: 'BOND', label: 'Wise counsel', scale: 0.7, override: { target: { text: 'Gave me wise counsel' } } },
  affair_exposed: { id: 'affair_exposed', base: 'SCANDAL', label: 'Affair exposed' },
  demand_aid: { id: 'demand_aid', base: 'EXACTION', label: 'Demand aid' },
  murder: { id: 'murder', base: 'SCHEME', label: 'Murder', scale: 1.5, override: { target: { text: 'Murdered my kin' } } },
};

// ---------- resolution -------------------------------------------------------------------
export interface Ctx {
  actor: number; target?: number; county?: County; title?: Title;
  dispossessed?: number[]; oldLiege?: number; newLiege?: number; witnesses?: number[];
}

export function resolveReactions(actId: string): Reaction[] {
  const a = ACTIONS[actId]; const b = BASE_TYPES[a.base];
  const scale = a.scale ?? 1;
  const out = b.reactions.map(r => ({ ...r, value: r.value * scale, ...(a.override?.[r.group] ?? {}) }));
  return [...out, ...(a.extra ?? [])];
}

function members(g: Group, ctx: Ctx): number[] {
  const A = C(ctx.actor); const T = ctx.target !== undefined ? C(ctx.target) : undefined;
  const closeKin = (x: Character) => living().filter(c => c.id !== x.id && (() => { const k = kin(c, x); return k && k !== 'house'; })()).map(c => c.id);
  switch (g) {
    case 'target': return T ? [T.id] : [];
    case 'targetKin': return T ? [...closeKin(T), ...marriageBloc(T.id).filter(b => b.value >= 12).map(b => b.c.id)] : [];
    case 'actorKin': return closeKin(A);
    case 'peers': {
      const tier = ctx.title?.tier ?? (T ? tierOf(T.id) : tierOf(A.id));
      const top = topLiege(A.id);
      const realm = new Set([top, ...realmMembers(top).map(c => c.id)]);
      return [...realm].filter(id => tierOf(id) === tier && id !== A.id && id !== T?.id);
    }
    case 'rivalsOfTarget': return T ? living().filter(c => c.id !== A.id && c.memories.some(m => m.about === T.id) && isLanded(c) && opinion(c.id, T.id) < -20).map(c => c.id) : [];
    case 'friendsOfTarget': return T ? living().filter(c => c.memories.some(m => m.about === T.id) && isLanded(c) && opinion(c.id, T.id) > 40).map(c => c.id) : [];
    case 'actorVassals': return vassalsOf(A.id).map(c => c.id).filter(id => id !== T?.id);
    case 'actorCourt': return courtOf(A.id).map(c => c.id);
    case 'targetLiege': { const l = (T ?? A).liege; return l !== undefined ? [l] : []; }
    case 'oldLiege': return ctx.oldLiege !== undefined ? [ctx.oldLiege] : [];
    case 'newLiege': return ctx.newLiege !== undefined ? [ctx.newLiege] : [];
    case 'dispossessed': return (ctx.dispossessed ?? []).filter(id => id !== A.id);
    case 'neighbours': {
      if (!ctx.county) return [];
      return [...new Set(adjacentCounties(ctx.county).map(k => k.holder))].filter(id => id !== A.id && id !== T?.id);
    }
    case 'pious': {
      const top = topLiege(A.id);
      return [top, ...realmMembers(top).map(c => c.id)].filter(id => has(C(id), 'pious'));
    }
    case 'witnesses': return ctx.witnesses ?? [...vassalsOf(A.id), ...courtOf(A.id)].map(c => c.id);
    case 'passedOver': return [...vassalsOf(A.id), ...courtOf(A.id)]
      .filter(c => c.id !== T?.id && has(c, 'ambitious') && c.sex === 'M' && age(c) >= 18).map(c => c.id);
    case 'realm': {
      const l = ctx.oldLiege ?? A.liege; if (l === undefined) return [];
      return [l, ...realmMembers(l).map(c => c.id)].filter(id => id !== A.id);
    }
  }
}

function fill(s: string, ctx: Ctx) {
  return s.replace('{actor}', C(ctx.actor)?.name ?? '').replace('{target}', ctx.target !== undefined ? C(ctx.target)?.name ?? '' : '')
    .replace('{title}', ctx.title?.name ?? 'a new dignity').replace('{county}', ctx.county?.seat ?? 'the field');
}

export interface ReactionPreview { label: string; ids: number[]; value: number; aboutTarget: boolean; text: string }
/** what *would* happen: shown in the UI before you confirm an action */
export function preview(actId: string, ctx: Ctx): ReactionPreview[] {
  return reactionsFor(actId, ctx).map(r => ({
    label: GROUP_LABEL[r.group], ids: [...new Set(members(r.group, ctx))], value: Math.round(r.value),
    aboutTarget: r.about === 'target', text: fill(r.text, ctx),
  })).filter(p => p.ids.length && p.value);
}

/** apply an action's social consequences and record it */
/** the upstart: favour heaped on a low-born favourite is resented twice over */
export const upstartHook: { is?: (id: number) => boolean; count?: (a: number, t: number) => number } = {};
function reactionsFor(actId: string, ctx: Ctx): Reaction[] {
  const def = ACTIONS[actId]; const rs = resolveReactions(actId);
  if ((def.base !== 'FAVOUR' && def.base !== 'ELEVATION') || ctx.target === undefined || !upstartHook.is?.(ctx.target)) return rs;
  const repeat = Math.min(3, upstartHook.count?.(ctx.actor, ctx.target) ?? 0);
  const k = 1.8 + repeat * 0.3;
  return [...rs.map(r => r.value < 0 && ['peers', 'passedOver', 'realm', 'dispossessed', 'actorVassals'].includes(r.group) ? { ...r, value: r.value * k } : r),
    { group: 'actorVassals', value: -6 - repeat * 3, fade: 40, text: 'Heaps favour on the upstart {target}' },
    { group: 'peers', value: -8 - repeat * 3, fade: 60, text: '{target} is raised above his betters', about: 'target' }];
}
export function perform(actId: string, ctx: Ctx) {
  const def = ACTIONS[actId]; const base = BASE_TYPES[def.base];
  for (const r of reactionsFor(actId, ctx)) {
    const about = r.about === 'target' ? ctx.target : ctx.actor;
    if (about === undefined) continue;
    for (const id of new Set(members(r.group, ctx))) {
      if (id === about) continue;
      remember(id, { about, text: fill(r.text, ctx), value: Math.round(r.value), fade: r.fade, secret: r.secret, tag: r.tag ?? def.id });
    }
  }
  const pr = { ...base.prestige, ...(def.prestige ?? {}) };
  const A = C(ctx.actor);
  if (pr.actor) { A.prestige += pr.actor; G.houses[A.house].prestige += pr.actor; }
  if (pr.target && ctx.target !== undefined) { const T = C(ctx.target); T.prestige += pr.target; G.houses[T.house].prestige += pr.target; }
  G.acts.push({ t: G.turn, base: def.base, act: def.id, actor: ctx.actor, target: ctx.target, house: A.house });
  if (G.acts.length > 3000) G.acts.splice(0, 500);
}

// ---------- verbs -----------------------------------------------------------------------
export type Res = { ok: boolean; msg: string };
export const ok = (msg: string): Res => ({ ok: true, msg });
export const no = (msg: string): Res => ({ ok: false, msg });

export function canAct(c: Character) { return c.alive && c.prisonerOf === undefined && age(c) >= 16; }

export function grantCounty(actor: number, k: County, to: number): Res {
  if (G.titles.some(t => t.holder === actor && t.constrained && t.constrained.until > G.turn)) return no('The ordinances forbid grants without counsel.');
  const A = C(actor), T = C(to);
  if (k.holder !== actor) return no('Not yours to grant.');
  if (countiesOf(actor).length <= 1) return no('You would have no land left.');
  if (!canAct(T) || (T.liege !== actor && to !== actor && !kin(A, T))) return no('Must be a vassal, courtier or kin.');
  if (k.occupiedBy) return no('County is occupied.');
  if (T.cleric) return no('A churchman holds no fief of his own.');
  k.holder = to;
  if (T.liege !== actor) T.liege = actor;
  perform('grant_county', { actor, target: to, county: k });
  log(`${link(A)} granted ${klink(k)} to ${link(T)}.`, 'politics', [actor, to]);
  return ok(`${T.name} now holds ${k.seat}.`);
}

/** Revocation may provoke revolt if the vassal is strong and hostile. */
export function revokeCounty(actor: number, k: County): Res {
  if (G.titles.some(t => t.holder === actor && t.constrained && t.constrained.until > G.turn)) return no('The ordinances forbid revocations.');
  const T = C(k.holder);
  if (T.liege !== actor) return no('Only from a direct vassal.');
  const op = opinion(T.id, actor);
  const theirs = realmCounties(T.id).length, mine = realmCounties(actor).length;
  if (op < -30 && theirs * 2.2 >= mine - theirs && T.prisonerOf === undefined) {
    perform('revoke_county', { actor, target: T.id, county: k });
    startWar(T.id, actor, 'independence');
    log(`${link(T)} refused to give up ${klink(k)} and rose in revolt!`, 'war', [actor, T.id], why(T.id, actor));
    return no(`${T.name} refuses and revolts!`);
  }
  perform('revoke_county', { actor, target: T.id, county: k });
  k.holder = actor;
  for (const t of titlesOf(T.id)) if (!countiesOf(T.id).length) t.holder = actor;
  log(`${link(actor)} revoked ${klink(k)} from ${link(T)}.`, 'politics', [actor, T.id]);
  return ok(`${k.seat} is yours.`);
}

export function createDuchy(actor: number, to: number, seatCounty: County): Res {
  const A = C(actor), T = C(to);
  if (tierOf(actor) < 3) return no('Only a duke or king can create a ducal seat.');
  if (A.gold < 100) return no('Requires 100 gold.');
  if (tierOf(to) >= 3) return no('Already holds a duchy.');
  if (T.liege !== actor) return no('Must be your direct vassal.');
  if (seatCounty.holder !== to) return no('Seat must be held by the recipient.');
  if (seatCounty.within !== undefined) return no('A lordship cannot be a ducal seat: choose a county.');
  if (G.titles.some(t => t.tier >= 3 && t.seat === seatCounty.id)) return no('That county is already the seat of a greater title.');
  const land = realmCounties(to);
  if (land.filter(k => k.within === undefined).length < 2) return no('Recipient needs a realm of at least two counties (lordships do not count).');
  A.gold -= 100;
  const ids = land.map(k => k.id);
  const dispossessed: number[] = [];
  for (const t of G.titles) {
    if (t.tier !== 3) continue;
    const before = t.dejure.length;
    t.dejure = t.dejure.filter(id => !ids.includes(id));
    if (t.dejure.length < before && t.holder !== undefined) dispossessed.push(t.holder);
  }
  const earldom = ['England', 'Scotland'].includes(kingdomOf(seatCounty.id)?.short ?? '');
  const title: Title = {
    id: newId(), name: `${earldom ? 'Earldom' : 'Duchy'} of ${seatCounty.name}`, short: seatCounty.name, tier: 3, holder: to, seat: seatCounty.id, ...(earldom ? { rank: ['Earl', 'Countess'] as [string, string] } : {}),
    dejure: ids, created: G.turn, createdBy: actor, color: G.houses[T.house].color,
  };
  G.titles.push(title);
  perform('create_duchy', { actor, target: to, title, dispossessed });
  log(`${link(A)} created the ${title.name} and raised ${link(T)} to it. The ducal seat is ${klink(seatCounty)}.`, 'politics', [actor, to],
    dispossessed.length ? [`Carved from the lands of ${dispossessed.map(d => C(d).name).join(', ')}`] : undefined);
  return ok(`${T.name} is now Duke of ${title.short}.`);
}

export function grantDuchy(actor: number, t: Title, to: number): Res {
  const A = C(actor), T = C(to);
  if (t.holder !== actor) return no('Not your title.');
  if (titlesOf(actor).filter(x => x.tier >= t.tier).length < 2) return no('You would lose your rank. Keep at least one title of this tier.');
  if (!canAct(T) || (T.liege !== actor && !kin(A, T))) return no('Must be your vassal, courtier or kin.');
  if (tierOf(to) >= t.tier) return no('Already of that rank.');
  t.holder = to; T.liege = actor;
  // lords whose lands lie in the duchy now owe fealty to the new duke
  const moved: string[] = [];
  for (const v of vassalsOf(actor)) {
    if (v.id === to) continue;
    const ks = countiesOf(v.id);
    if (ks.length && ks.filter(k => t.dejure.includes(k.id)).length * 2 > ks.length) {
      v.liege = to; moved.push(v.name);
      remember(v.id, { about: actor, text: `Handed my fealty to ${T.name}`, value: -10, fade: 40 });
    }
  }
  perform('grant_duchy', { actor, target: to, title: t });
  log(`${link(A)} granted the ${t.name} to ${link(T)}.`, 'politics', [actor, to], moved.length ? [`Now sworn to ${T.name}: ${moved.join(', ')}`] : undefined);
  return ok(`${T.name} is now Duke of ${t.short}.`);
}

export function revokeDuchy(actor: number, t: Title): Res {
  const T = C(t.holder!);
  if (T.liege !== actor) return no('Only from a direct vassal.');
  const op = opinion(T.id, actor);
  if (op < -20 && realmCounties(T.id).length * 2 >= realmCounties(actor).length - realmCounties(T.id).length) {
    perform('revoke_duchy', { actor, target: T.id, title: t });
    startWar(T.id, actor, 'independence');
    log(`${link(T)} would not surrender the ${t.name} and rose in revolt!`, 'war', [actor, T.id], why(T.id, actor));
    return no(`${T.name} revolts!`);
  }
  perform('revoke_duchy', { actor, target: T.id, title: t });
  t.holder = actor;
  for (const v of vassalsOf(T.id)) v.liege = actor;
  log(`${link(actor)} stripped ${link(T)} of the ${t.name}.`, 'politics', [actor, T.id]);
  return ok(`The ${t.name} is yours.`);
}

export function appoint(actor: number, seat: CouncilSeat, who: number): Res {
  const W = C(who);
  if (!canAct(W) || (W.liege !== actor && !kin(C(actor), W))) return no('Must be your vassal, courtier or kin.');
  const seats = (G.council[actor] ??= {});
  const prev = seats[seat];
  if (prev === who) return no('Already holds that seat.');
  for (const s of Object.keys(seats) as CouncilSeat[]) if (seats[s] === who) delete seats[s];
  if (prev !== undefined && C(prev)?.alive) perform('dismiss', { actor, target: prev });
  seats[seat] = who;
  perform('appoint', { actor, target: who });
  log(`${link(actor)} named ${link(W)} ${seat}.`, 'court', [actor, who]);
  return ok(`${W.name} is now ${seat}.`);
}

export function gift(actor: number, to: number, amount: number): Res {
  const A = C(actor);
  if (A.gold < amount) return no('Not enough gold.');
  A.gold -= amount; C(to).gold += amount;
  const scale = amount / 30;
  remember(to, { about: actor, text: 'Sent me gifts', value: Math.round(20 * Math.sqrt(scale)), fade: 30, tag: 'gift' });
  G.acts.push({ t: G.turn, base: 'FAVOUR', act: 'gift', actor, target: to, house: A.house });
  return ok(`${C(to).name} received ${amount} gold.`);
}

export function feast(actor: number): Res {
  const A = C(actor); const cost = 20 + vassalsOf(actor).length * 4;
  if (A.gold < cost) return no(`A feast costs ${cost} gold.`);
  A.gold -= cost;
  perform('feast', { actor });
  log(`${link(A)} held a great feast.`, 'politics', [actor]);
  return ok('The hall rings with song.');
}

export function insult(actor: number, to: number): Res {
  perform('insult', { actor, target: to });
  log(`${link(actor)} publicly insulted ${link(to)}.`, 'politics', [actor, to]);
  return ok('Words are said that cannot be unsaid.');
}

export function imprison(actor: number, who: number): Res {
  const W = C(who);
  if (W.liege !== actor) return no('Only your own vassals and courtiers.');
  const justified = G.plots.some(p => p.discovered && p.target === actor && (p.owner === who || p.members.includes(who)));
  if (!justified && opinion(who, actor) < -30 && isLanded(W) && chance(0.6)) {
    perform('imprison', { actor, target: who });
    startWar(who, actor, 'independence');
    log(`${link(W)} escaped arrest and rose in revolt!`, 'war', [actor, who]);
    return no(`${W.name} escapes and revolts!`);
  }
  W.prisonerOf = actor;
  perform(justified ? 'imprison_just' : 'imprison', { actor, target: who });
  G.plots = G.plots.filter(p => p.owner !== who);
  log(`${link(actor)} imprisoned ${link(W)}${justified ? ' for plotting' : ''}.`, 'politics', [actor, who]);
  return ok(`${W.name} is in chains.`);
}
export function release(actor: number, who: number): Res {
  const W = C(who); if (W.prisonerOf !== actor) return no('Not your prisoner.');
  W.prisonerOf = undefined;
  perform('release', { actor, target: who });
  log(`${link(actor)} released ${link(W)}.`, 'politics', [actor, who]);
  return ok(`${W.name} is free.`);
}
export function ransom(actor: number, who: number): Res {
  const W = C(who); if (W.prisonerOf !== actor) return no('Not your prisoner.');
  const payer = houseHead(W.house) && houseHead(W.house)!.id !== who ? houseHead(W.house)! : W;
  const price = Math.round(25 + W.prestige / 20 + tierOf(who) * 25);
  if (payer.gold < price * 0.5) return no(`${payer.name} cannot pay ${price} gold.`);
  const paid = Math.min(payer.gold, price);
  payer.gold -= paid; C(actor).gold += paid; W.prisonerOf = undefined;
  perform('ransom', { actor, target: who });
  log(`${link(W)} was ransomed for ${paid} gold.`, 'politics', [actor, who]);
  return ok(`Ransomed for ${paid} gold.`);
}

export function marryWillingness(actor: number, mine: number, theirs: number): { score: number; reasons: string[] } {
  const B = C(theirs); const head = houseHead(B.house) ?? B;
  const reasons: string[] = [];
  let s = opinion(head.id, actor) / 2; reasons.push(`Opinion of you ${fmt(opinion(head.id, actor))}`);
  const td = tierOf(houseHead(C(mine).house)?.id ?? mine) - tierOf(head.id);
  s += td * 15; reasons.push(`Rank difference ${fmt(td * 15)}`);
  const pd = (C(mine).prestige - B.prestige) / 20; s += clamp(pd, -20, 20); reasons.push(`Prestige ${fmt(clamp(pd, -20, 20))}`);
  if (isLanded(C(mine))) { s += 10; reasons.push('Landed match +10'); }
  return { score: Math.round(s), reasons };
}
export function marry(actor: number, a: number, b: number, force = false): Res {
  const A = C(a), B = C(b);
  if (A.spouse !== undefined || B.spouse !== undefined) return no('Already married.');
  if (A.cleric || B.cleric) return no('A churchman cannot marry.');
  if (A.sex === B.sex) return no('Must be a man and a woman.');
  if (age(A) < 15 || age(B) < 15) return no('Too young to wed (betrothal comes later in the prototype).');
  if (A.house === B.house) return no('Same house.');
  if ((groupOf(cultureOf(A)) === 'arab') !== (groupOf(cultureOf(B)) === 'arab')) return no('They are of different faiths.');
  if ((A.betrothed !== undefined && A.betrothed !== b) || (B.betrothed !== undefined && B.betrothed !== a)) return no('Already promised to another.');
  const w = marryWillingness(actor, a, b);
  const head = houseHead(B.house) ?? B;
  if (!force && w.score < 0) {
    remember(actor, { about: head.id, text: 'Refused my marriage offer', value: -10, fade: 20 });
    return no(`${head.name} refuses (${w.score}).`);
  }
  A.spouse = b; B.spouse = a; A.betrothed = B.betrothed = undefined; A.wed = B.wed = G.turn;
  const wife = A.sex === 'F' ? A : B, hus = A.sex === 'F' ? B : A;
  const from = wife.liege, home = isLanded(hus) ? hus.id : hus.liege, oldNative = wife.native;
  // she goes to her husband's household, and is a daughter of his county from now on
  if (!isLanded(wife)) { wife.liege = home; wife.native = hus.native; }
  perform('marriage', { actor, target: head.id });
  if (!treaties().some(t => t.couple && t.couple.includes(hus.id) && t.couple.includes(wife.id))) marriageTreaty(hus.id, wife.id);
  const seatOf = (id?: number) => id !== undefined ? countiesOf(id).find(k => k.within === undefined) ?? countiesOf(id)[0] : undefined;
  const there = seatOf(home);
  const origin = (oldNative !== undefined ? G.counties.find(k => k.id === oldNative && k.holder === from) : undefined) ?? seatOf(from);
  const dest = (hus.native !== undefined ? G.counties.find(k => k.id === hus.native) : undefined) ?? there;
  const moved = !isLanded(wife) && from !== home && dest ? ` She leaves ${origin ? klink(origin) : 'her family'} for his household at ${klink(dest)}.` : '';
  const hh = houseHead(hus.house), wh = houseHead(wife.house);
  const joined = hh && wh && hh.id !== wh.id && isLanded(hh) && isLanded(wh) ? ` The houses of ${G.houses[hus.house].name} and ${G.houses[wife.house].name} are joined.` : '';
  log(`${link(A)} married ${link(B)}.${moved}${joined}`, 'family', [a, b, actor]);
  return ok(`${A.name} and ${B.name} are wed.`);
}

export function fealtyCandidates(actor: number): Character[] {
  const A = C(actor);
  return living().filter(c => c.id !== actor && c.id !== A.liege && tierOf(c.id) > tierOf(actor) && !isAbove(actor, c.id)
    && c.prisonerOf === undefined && bordering(actor, c.id) && canSwearTo(actor, c.id));
}
export function transferFealty(actor: number, to: number, followers = true): Res {
  const A = C(actor); const old = A.liege;
  if (old === undefined) return no('You are independent.');
  if (!fealtyCandidates(actor).some(c => c.id === to)) return no(canSwearTo(actor, to) ? 'They must outrank you and border your lands.' : 'Your lands owe them nothing: they are not the rightful crown of your lands, nor of your people.');
  const op = opinion(to, actor);
  if (op < -10) return no(`${C(to).name} will not accept you (${op}).`);
  if (G.wars.some(w => [w.attacker, w.defender].includes(old) && [w.attacker, w.defender].includes(to))) {/* at war: allowed */ }
  A.liege = to;
  perform('transfer_fealty', { actor, oldLiege: old, newLiege: to });
  log(`${link(A)} broke fealty with ${link(old)} and swore to ${link(to)}.`, 'politics', [actor, old, to], why(actor, old));
  C(old).claims.push(...countiesOf(actor).map(k => k.id));
  // kin by marriage who share the grievance follow him into the new allegiance
  if (followers) for (const b of marriageBloc(actor)) {
    const f = b.c;
    if (f.id === G.player || f.liege !== old || opinion(f.id, actor) < 20 || opinion(f.id, old) > 25 || opinion(f.id, old) > opinion(f.id, actor) - 10 || opinion(to, f.id) < -10) continue;
    if (!fealtyCandidates(f.id).some(x => x.id === to) || !chance(0.5)) continue;
    const r = transferFealty(f.id, to, false);
    if (r.ok) { const e = G.log[G.log.length - 1]; if (e) e.text += ` ${link(f)} followed ${link(actor)}, ${f.sex === 'M' ? 'his' : 'her'} ${(affinity(f, C(actor))?.text ?? 'kin by marriage').toLowerCase()}.`; }
  }
  return ok(`You are now sworn to ${C(to).name}.`);
}

export const BUILD_COST = (lvl: number) => 40 + lvl * 35;
export function build(actor: number, k: County, kind: HoldingKind): Res {
  const A = C(actor);
  if (k.holder !== actor) return no('Not your county.');
  if (k.building) return no('Already building.');
  if (kind === 'port' && !k.coastal) return no('No coast.');
  const lvl = k.holdings[kind];
  if (lvl >= 3) return no('Fully built.');
  const cost = BUILD_COST(lvl);
  if (A.gold < cost) return no(`Costs ${cost} gold.`);
  A.gold -= cost;
  k.building = { kind, done: G.turn + 3 + lvl };
  return ok(`Work begins on the ${kind} at ${k.seat}.`);
}
export function finishBuild(k: County) {
  if (!k.building || G.turn < k.building.done) return;
  const kind = k.building.kind; k.building = undefined; k.holdings[kind]++;
  const actor = k.holder;
  const act = kind === 'abbey' ? 'build_abbey' : kind === 'castle' ? 'build_castle' : kind === 'port' ? 'build_port' : 'build_town';
  perform(act, { actor, county: k });
  log(`${kind === 'abbey' ? 'An abbey was endowed' : `The ${kind} was expanded`} at ${klink(k)} by ${link(actor)}.`, 'build', [actor]);
}

export function startWar(att: number, def: number, kind: War['kind'], county?: County, title?: number, forWhom?: number) {
  if (G.wars.some(w => (w.attacker === att && w.defender === def) || (w.attacker === def && w.defender === att))) return;
  const w = { id: newId(), kind, title, for: forWhom, attacker: att, defender: def, county: county?.id, score: 0, started: G.turn, attackers: [att], defenders: [def], log: [] as string[] };
  G.wars.push(w);
  // breaking a sworn peace: the treaty is torn up, and remembered
  const pact = treaties().filter(t => t.kind !== 'marriage' && ((t.a === C(att).house && t.b === C(def).house) || (t.b === C(att).house && t.a === C(def).house)));
  if (pact.some(t => t.strength > 0.3)) { remember(def, { about: att, text: 'Broke the peace we swore', value: -30, fade: 80 }); log(`${link(att)} broke the ${pact[0].kind} sworn with the house of ${G.houses[C(def).house].name}.`, 'politics', [att, def]); }
  G.treaties = treaties().filter(t => !pact.includes(t));
  if (kind !== 'independence' && kind !== 'deposition') perform('declare_war', { actor: att, target: def, county });
  else perform('revolt', { actor: att, oldLiege: def });
  log(kind === 'deposition' ? `${link(att)} rose to depose ${link(def)} in favour of ${link(forWhom!)}!` : kind === 'independence' ? `${link(att)} declared independence from ${link(def)}!` :
    `${link(att)} declared war on ${link(def)}${county ? ` over ${klink(county)}` : ''}.`, 'war', [att, def]);
  gossip(att, def, kind === 'independence' ? 'Rebelled against my kin' : 'Attacked my kin', -10, 30);
  return w;
}

export function warTargets(actor: number): { county: County; holder: number; historic?: boolean }[] {
  const A = C(actor);
  const hist = historicClaims(actor);
  const ids = [...new Set([...A.claims, ...hist.map(k => k.id)])];
  return ids.map(id => G.counties.find(k => k.id === id)!).filter(k => k && k.holder !== actor && !isAbove(actor, k.holder))
    .filter(k => !G.truces.some(t => ((t.a === actor && t.b === k.holder) || (t.b === actor && t.a === k.holder)) && t.until > G.turn))
    .map(k => ({ county: k, holder: k.holder, historic: !A.claims.includes(k.id) }));
}
/** lands that were once de jure part of a crown this character holds, now in other hands */
export function historicClaims(actor: number): County[] {
  const ids = new Set(G.titles.filter(t => t.holder === actor && t.historic?.length).flatMap(t => t.historic!));
  return G.counties.filter(k => ids.has(k.id) && k.holder !== actor && topLiegeOf(k.holder) !== actor);
}
const topLiegeOf = (id: number) => topLiege(id);

// ---- homage for a fief -------------------------------------------------------------------
/** the holder casts off homage for a fief held of another crown */
export function repudiateHomage(holder: number, titleId: number): Res {
  const h = homageOwed(holder).find(x => x.title.id === titleId);
  if (!h) return no('You owe no homage for that.');
  if (h.title.repudiated !== undefined) return no('Already repudiated.');
  h.title.repudiated = G.turn;
  perform('repudiate_homage', { actor: holder, oldLiege: h.lord });
  remember(h.lord, { about: holder, text: `Cast off his homage for ${h.title.short}`, value: -40, fade: 0, tag: 'insult' });
  log(`${link(holder)} will no longer do homage to ${link(h.lord)} for ${h.title.short}. Will ${C(h.lord).name} enforce it, or let it go?`, 'politics', [holder, h.lord]);
  return ok(`You are no longer ${C(h.lord).name}'s man for ${h.title.short}.`);
}
/** the overlord lets a homage go: the crown's right over those lands becomes a historical claim */
export function sever(title: Title, why: string) {
  const K = G.titles.find(t => t.id === title.heldOf);
  title.heldOf = undefined; title.repudiated = undefined;
  if (!K) return;
  const lands = K.dejure.filter(id => title.dejure.includes(id));
  K.dejure = K.dejure.filter(id => !lands.includes(id));
  K.historic = [...new Set([...(K.historic ?? []), ...lands])];
  log(`${title.name} is no longer held of the ${K.name} (${why}). The crown keeps only a historical claim.`, 'politics', [title.holder ?? 0, K.holder ?? 0]);
}
export function concedeSovereignty(lord: number, titleId: number): Res {
  const t = G.titles.find(x => x.id === titleId); if (!t || t.repudiated === undefined) return no('Nothing to concede.');
  perform('concede_sovereignty', { actor: lord, target: t.holder });
  if (t.holder !== undefined) remember(t.holder, { about: lord, text: `Let ${t.short} go without a fight`, value: 10, fade: 40 });
  sever(t, `${C(lord).name} accepted it`);
  return ok(`${t.short} goes its own way.`);
}
/** the overlord goes to war to enforce homage, or to confiscate the fief of a defiant vassal */
export function enforceHomage(lord: number, titleId: number): Res {
  const t = G.titles.find(x => x.id === titleId); if (!t || t.holder === undefined) return no('No such fief.');
  const seat = G.counties.find(k => k.id === t.seat);
  const w = startWar(lord, t.holder, 'confiscation', seat, t.id);
  return w ? ok(`War to bring ${t.short} to heel.`) : no('Already at war with them.');
}
export function declareWar(actor: number, k: County): Res {
  if (G.titles.some(t => t.holder === actor && t.constrained && t.constrained.until > G.turn)) return no('The ordinances forbid war without the magnates\' consent.');
  if (!warTargets(actor).some(t => t.county.id === k.id)) return no('No valid claim, or a truce holds.');
  if (k.holder === C(actor).liege) return no('Revolt against your liege instead.');
  const hist = !C(actor).claims.includes(k.id);
  startWar(actor, k.holder, hist ? 'reclaim' : 'claim', k);
  return ok(`War over ${k.seat}!`);
}
export function revolt(actor: number): Res {
  const A = C(actor); if (A.liege === undefined) return no('You have no liege.');
  startWar(actor, A.liege, 'independence');
  return ok('The banners are raised.');
}

// ---- armies & castles ------------------------------------------------------------------
export const upkeep = (id: number) => C(id).raised !== undefined ? Math.round(levyMen(id) / 6) / 10 : 0;
export const castleUpkeep = (id: number) => countiesOf(id).reduce((s, k) => s + k.holdings.castle * 0.4, 0);
function levyMen(id: number) { return countiesOf(id).reduce((s, k) => s + Math.round((90 + k.holdings.castle * 70 + k.holdings.town * 30 + k.holdings.abbey * 10) * (1 - k.devastation * 0.5)), 0); }
const atWar = (id: number) => G.wars.some(w => w.attackers.includes(id) || w.defenders.includes(id) || w.attacker === id || w.defender === id);

export function raiseLevies(actor: number): Res {
  const A = C(actor);
  if (!isLanded(A)) return no('You have no lands to levy.');
  if (A.raised !== undefined) return no('Already under arms.');
  A.raised = G.turn;
  const war = atWar(actor);
  const county = countiesOf(actor)[0];
  perform(war ? 'raise_for_war' : 'raise_levies', { actor, county });
  // the whole border notices, not just the seat
  if (!war) for (const k of countiesOf(actor).slice(1)) for (const n of adjacentCounties(k)) if (n.holder !== actor) remember(n.holder, { about: actor, text: 'Musters troops near my border', value: -3, fade: 12 });
  log(`${link(A)} raised ${A.sex === 'M' ? 'his' : 'her'} levies${war ? ' for war' : ''}.`, war ? 'war' : 'politics', [actor]);
  return ok(`Your levies muster. Upkeep about ${upkeep(actor)} gold a season.`);
}
export function standDown(actor: number): Res {
  const A = C(actor); if (A.raised === undefined) return no('Not under arms.');
  if (atWar(actor)) return no('Not while at war.');
  A.raised = undefined;
  perform('stand_down', { actor, county: countiesOf(actor)[0] });
  return ok('The levies go home to their fields.');
}
export function slightCastle(actor: number, k: County): Res {
  if (k.holder !== actor) return no('Not your castle.');
  if (k.holdings.castle < 1) return no('No castle to slight.');
  k.holdings.castle--;
  perform('slight_castle', { actor, county: k });
  log(`${link(actor)} slighted the castle at ${klink(k)}.`, 'build', [actor]);
  return ok(`The walls of ${k.seat} come down.`);
}
/** a liege orders a vassal's castle pulled down. A proud or resentful vassal may defy them. */
export function orderSlighting(actor: number, k: County): Res {
  const V = C(k.holder);
  if (V.liege !== actor) return no('Only a direct vassal\'s castle.');
  if (k.holdings.castle < 1) return no('No castle there.');
  const op = opinion(V.id, actor);
  const weak = realmCounties(V.id).length * 3 < realmCounties(actor).length;
  if ((op < -15 && !weak) || (has(V, 'proud') && op < 10)) {
    remember(actor, { about: V.id, text: `Defied my order to slight ${k.seat}`, value: -30, fade: 60 });
    perform('insult', { actor: V.id, target: actor });
    log(`${link(V)} refused ${link(actor)}'s order to slight the castle at ${klink(k)}.`, 'politics', [actor, V.id], why(V.id, actor));
    return no(`${V.name} defies you.`);
  }
  k.holdings.castle--;
  perform('order_slighting', { actor, target: V.id, county: k });
  log(`On ${link(actor)}'s order, ${link(V)} slighted the castle at ${klink(k)}.`, 'politics', [actor, V.id]);
  return ok(`${V.name} obeys, bitterly.`);
}

export const PETITIONS = ['land', 'gold', 'council'] as const;

export { rnd, primaryTitle, gossip };
