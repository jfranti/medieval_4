// Core data model. Everything references by id so the whole state is plain JSON
// (save/load and hot-reload snapshots just serialise `G`).

export type Sex = 'M' | 'F';
export type Trait =
  | 'brave' | 'craven' | 'proud' | 'humble' | 'greedy' | 'generous'
  | 'pious' | 'cynical' | 'vengeful' | 'forgiving' | 'ambitious' | 'content'
  | 'honest' | 'deceitful' | 'wrathful' | 'calm';

export type Skill = 'martial' | 'diplomacy' | 'stewardship' | 'intrigue';

export interface Memory {
  about: number;        // character this memory is about
  text: string;         // human readable reason
  value: number;        // opinion contribution at full strength
  t: number;            // turn created
  fade: number;         // turns until gone (0 = permanent)
  secret?: boolean;     // hidden from people who can't see through this character
  tag?: string;
}

export type AmbitionKind = 'land' | 'independence' | 'revenge' | 'marry' | 'build' | 'favour' | 'peace';
export interface Ambition { kind: AmbitionKind; target?: number; since: number; }

export interface Character {
  id: number;
  name: string;
  house: number;
  sex: Sex;
  born: number;            // year
  alive: boolean;
  died?: number;
  traits: Trait[];
  skills: Record<Skill, number>;
  father?: number;
  mother?: number;
  spouse?: number;
  children: number[];
  liege?: number;          // character they swear fealty to (landed) / court they live at (landless)
  gold: number;
  prestige: number;
  memories: Memory[];
  ambition?: Ambition;
  prisonerOf?: number;
  wounded?: number;        // seasons left
  claims: number[];        // county ids
  historical?: boolean;
  epithet?: string;
  culture?: string;        // see CULTURES in core.ts
  bastard?: boolean;       // acknowledged, but cannot inherit
  levyLost?: number;      // 0..1 of levies dead or scattered
  raised?: number;        // turn the lord's levies were mustered (undefined = at home)
  native?: number;        // a family of this county: they stay with the land when its lord changes
  betrothed?: number;     // promised in marriage; wed when both come of age
  regency?: { guardian: number; since: number; took: number };   // a child ruler's guardian, and what they have skimmed
  exiled?: { by: number; since: number; from?: number };          // banished: from whose realm, and from which county
  excommunicated?: number;  // turn of excommunication
  excommunicatedBy?: number; // the pope who cast them out
  cleric?: boolean;          // a churchman: no wife, no heirs, no lands of his own
  wed?: number;             // turn of the current marriage
  hostageOf?: { holder: number; from: number; until: number };   // a child given as surety for a peace
}

export type HoldingKind = 'town' | 'castle' | 'abbey' | 'port';
export interface County {
  id: number;
  name: string;            // county / lordship name
  seat: string;            // its prominent town
  lon: number; lat: number;
  holder: number;          // character id
  coastal: boolean;
  culture: string;         // the people of the county
  holdings: Record<HoldingKind, number>;   // levels 0..3
  building?: { kind: HoldingKind; done: number };
  occupiedBy?: number;     // war id
  devastation: number;     // 0..1
  famine?: number;         // turn a famine ends
  within?: number;         // a lordship: the map county it lies inside
}

export interface House {
  id: number; name: string;
  color: string; color2: string;
  prestige: number;
  founder?: number;
  motto?: string;
}

export type CouncilSeat = 'marshal' | 'steward' | 'spymaster' | 'chancellor';

export interface Plot {
  id: number;
  kind: 'murder' | 'rebellion' | 'claim';
  owner: number;
  target: number;
  county?: number;
  members: number[];
  progress: number;        // 0..100
  discovered: boolean;
  started: number;
}

export interface War {
  id: number;
  kind: 'claim' | 'independence' | 'reclaim' | 'conquest' | 'confiscation' | 'deposition' | 'throne';
  for?: number;            // fought on behalf of someone else: an exile to restore, an heir to crown
  title?: number;          // confiscation or throne: the title being seized
  attacker: number;
  defender: number;
  county?: number;         // goal
  score: number;           // + attacker winning
  started: number;
  attackers: number[];     // participants incl. leaders
  defenders: number[];
  log: string[];
}

export interface LogEntry {
  t: number;
  text: string;            // may contain [[id|name]] links
  why?: string[];
  kind: 'birth' | 'death' | 'war' | 'battle' | 'politics' | 'plot' | 'family' | 'build' | 'you' | 'court';
  mine?: boolean;
}

export interface PendingBattle {
  war: number;
  county: number;
  attackers: Army;
  defenders: Army;
}
export interface Retinue { lord: number; men: number; cav: number; arch: number; ready?: boolean; }
export interface Army { leader: number; side: 'att' | 'def'; retinues: Retinue[]; }

export interface Decision {
  id: number;
  kind: 'marriage' | 'petition' | 'plot' | 'fealty' | 'homage' | 'info';
  text: string;
  why?: string[];
  a?: number; b?: number; c?: number;
  options: { label: string; act: string; arg?: number }[];
}

export interface Title {
  id: number;
  name: string;            // "Duchy of Aquitaine"
  short: string;           // "Aquitaine"
  tier: 3 | 4;             // 3 duchy, 4 kingdom
  holder?: number;         // vacant when undefined
  seat: number;            // capital county id
  dejure: number[];        // counties that belong to it by right
  created: number;         // turn (negative = ancient)
  createdBy?: number;
  color: string;
  rank?: [string, string];  // style override, e.g. Count of Barcelona at ducal tier
  /** homage: this title is held of another (a kingdom). Its holder owes that crown service for
   *  these lands only. A King of England can be the French king's man for Normandy alone. */
  heldOf?: number;
  /** turn on which the holder cast off that homage; the overlord must enforce it or accept */
  repudiated?: number;
  /** historical claims: lands once this crown's by right. Not de jure, but resented and a casus belli. */
  historic?: number[];
  constrained?: { until: number; by: number[] };   // ordinances: the magnates bind the ruler
}

/** one tracked use of an action type (see actions.ts) */
export interface ActRecord { t: number; base: string; act: string; actor: number; target?: number; house: number }

export interface Game {
  seed: number;
  turn: number;            // 0 = Spring 1125
  player: number;          // current head character
  playerHouse: number;
  chars: Record<number, Character>;
  counties: County[];
  houses: Record<number, House>;
  council: Record<number, Partial<Record<CouncilSeat, number>>>; // liege id -> seats
  plots: Plot[];
  wars: War[];
  truces: { a: number; b: number; until: number }[];
  log: LogEntry[];
  nextId: number;
  pendingBattle?: PendingBattle;
  decisions: Decision[];
  over?: string;
  titles: Title[];
  acts: ActRecord[];
  treaties?: Treaty[];
  papacy?: Papacy;
}

/** the Holy See: the Pope, a rival in schism, an empty throne and who stands for it */
export interface Papacy {
  pope?: number; anti?: number;
  vacant?: number;                                   // turn the throne fell empty
  obey?: number;                                     // the player's choice in a schism
  names?: Record<string, number>;                    // next regnal number of each papal name
  cands?: { cand: number; patron: number; why: string; weight: number }[];
  backing?: Record<number, number>;                  // gold spent for each candidate
}

/** A pact between two houses. Nothing is eternal: a treaty loses strength each season, and faster
 *  once the lords who swore it are dead. A marriage treaty lasts exactly as long as the marriage. */
export interface Treaty {
  id: number;
  kind: 'marriage' | 'peace' | 'alliance';
  a: number; b: number;            // house ids
  signers: number[];               // the lords who swore it
  couple?: [number, number];       // marriage: the wedded pair it rests on
  made: number;                    // turn
  strength: number;                // 1 = fresh, 0 = gone
  note?: string;
}

export const START_YEAR = 1125;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const year = (t: number) => START_YEAR + Math.floor(t / 4);
export const season = (t: number) => SEASONS[t % 4];
export const dateStr = (t: number) => `${season(t)} ${year(t)}`;

export const TRAIT_INFO: Record<Trait, { label: string; opp: Trait; desc: string }> = {
  brave: { label: 'Brave', opp: 'craven', desc: 'Holds the line; charges into danger.' },
  craven: { label: 'Craven', opp: 'brave', desc: 'Flees early; hangs back in battle.' },
  proud: { label: 'Proud', opp: 'humble', desc: 'Never forgets an insult; may charge without orders.' },
  humble: { label: 'Humble', opp: 'proud', desc: 'Slights fade quickly.' },
  greedy: { label: 'Greedy', opp: 'generous', desc: 'Loves gifts; hates taxes and revocations.' },
  generous: { label: 'Generous', opp: 'greedy', desc: 'Gives gifts freely.' },
  pious: { label: 'Pious', opp: 'cynical', desc: 'Founds abbeys; admires the devout.' },
  cynical: { label: 'Cynical', opp: 'pious', desc: 'Unmoved by the Church.' },
  vengeful: { label: 'Vengeful', opp: 'forgiving', desc: 'Grudges never fade; plots revenge.' },
  forgiving: { label: 'Forgiving', opp: 'vengeful', desc: 'Grudges fade fast; pardons plotters.' },
  ambitious: { label: 'Ambitious', opp: 'content', desc: 'Wants more land, always.' },
  content: { label: 'Content', opp: 'ambitious', desc: 'Rarely schemes.' },
  honest: { label: 'Honest', opp: 'deceitful', desc: 'Shows true feelings; keeps oaths.' },
  deceitful: { label: 'Deceitful', opp: 'honest', desc: 'Smiles while plotting.' },
  wrathful: { label: 'Wrathful', opp: 'calm', desc: 'Punishes harshly.' },
  calm: { label: 'Calm', opp: 'wrathful', desc: 'Measured in judgement.' },
};
