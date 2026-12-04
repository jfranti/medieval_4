import { Game, Character, County, House, Trait, Sex, HoldingKind, Skill, START_YEAR } from './model';
import { G, setGame, rnd, ri, pick, chance, newId, C, remember, groupOf, noteDeath } from './core';

export const MALE = ['Guillaume', 'Hugues', 'Aimery', 'Raymond', 'Geoffroy', 'Bernard', 'Gui', 'Adémar', 'Hélie', 'Vulgrin',
  'Boson', 'Pierre', 'Arnaud', 'Sanche', 'Gaston', 'Centule', 'Foulques', 'Amanieu', 'Bertrand', 'Audebert', 'Raoul',
  'Savary', 'Thibaut', 'Géraud', 'Jourdain', 'Ebles', 'Odon', 'Roger', 'Archambaud', 'Aldebert', 'Isembert', 'Josselin'];
export const FEMALE = ['Aénor', 'Aliénor', 'Pétronille', 'Almodis', 'Philippa', 'Ermengarde', 'Agnès', 'Mathilde', 'Sancie',
  'Béatrice', 'Audéarde', 'Guiburge', 'Ponce', 'Marquise', 'Garsende', 'Adalmode', 'Brunissende', 'Faydide', 'Talèse',
  'Sibylle', 'Alix', 'Ermessende', 'Azalaïs', 'Mabille', 'Hildegarde'];

const LESSER = ['Rancon', 'Mauléon', 'Parthenay', 'Chabanais', 'Bourdeille', 'Ventadour', 'Turenne', 'Comborn', 'Mirambeau',
  'Pons', 'Taillebourg', 'Aubeterre', 'Lastours', 'Gourdon', 'Castelnau', 'Montaut', 'Lezay', 'Chauvigny', 'Marcillac', 'Ussel'];

/** names and minor houses by culture (falling back to the culture's group, then to the Occitan default) */
const NAMES: Record<string, [string[], string[]]> = {
  oil: [['Louis', 'Philippe', 'Hugues', 'Eudes', 'Thibaut', 'Étienne', 'Guillaume', 'Robert', 'Raoul', 'Simon', 'Mathieu', 'Henri', 'Renaud', 'Gautier', 'Amaury', 'Josselin'],
    ['Adèle', 'Alix', 'Mathilde', 'Isabelle', 'Marguerite', 'Agnès', 'Ermengarde', 'Béatrice', 'Constance', 'Héloïse', 'Clémence', 'Sibylle']],
  norman: [['Guillaume', 'Henri', 'Robert', 'Richard', 'Raoul', 'Roger', 'Gautier', 'Geoffroy', 'Hugues', 'Ranulf', 'Baudouin', 'Gilbert', 'Étienne', 'Eustache'],
    ['Mathilde', 'Adélaïde', 'Isabelle', 'Sibylle', 'Emma', 'Cécile', 'Adeliza', 'Agnès', 'Constance', 'Alice']],
  english: [['Edgar', 'Wulfric', 'Alfred', 'Osbert', 'Edmund', 'Waltheof', 'Ælfric', 'Godwin', 'Leofric', 'Siward'], ['Edith', 'Ælfgifu', 'Godgifu', 'Eadgyth', 'Wulfrun', 'Mathilde']],
  gaelic: [['Máel Coluim', 'Domnall', 'Donnchad', 'Áed', 'Causantín', 'Gille Brigte', 'Uhtred', 'Fergus', 'Ruadrí', 'Máel Ísu', 'Alexandre', 'David', 'Ferchar'],
    ['Máel Muire', 'Bethóc', 'Gruoch', 'Ada', 'Marguerite', 'Affraic', 'Christine', 'Mathilde']],
  castilian: [['Alfonso', 'Sancho', 'García', 'Fernando', 'Pedro', 'Rodrigo', 'Gonzalo', 'Diego', 'Ramiro', 'Gutierre', 'Nuño', 'Álvaro'],
    ['Urraca', 'Sancha', 'Elvira', 'Teresa', 'Berenguela', 'Mayor', 'Estefanía', 'Jimena']],
  catalan: [['Ramon', 'Berenguer', 'Guillem', 'Pere', 'Arnau', 'Bernat', 'Ermengol', 'Jaume', 'Dalmau'], ['Dolça', 'Ermessenda', 'Almodis', 'Berenguera', 'Sança', 'Elisenda']],
  breton: [['Conan', 'Alain', 'Hoël', 'Eudon', 'Geoffroy', 'Salomon', 'Raoul'], ['Ermengarde', 'Constance', 'Berthe', 'Havoise', 'Mathilde']],
  german: [['Konrad', 'Heinrich', 'Lothar', 'Friedrich', 'Otto', 'Welf', 'Albrecht', 'Ludwig'], ['Gertrud', 'Richenza', 'Agnes', 'Judith', 'Mechthild']],
};
NAMES.welsh = [['Owain', 'Cadwaladr', 'Rhys', 'Maredudd', 'Madog', 'Gruffudd', 'Cadell', 'Hywel', 'Iorwerth', 'Einion', 'Morgan'], ['Gwenllian', 'Angharad', 'Nest', 'Susanna', 'Marared', 'Gwladus']];
NAMES.andalusi = [['Ali', 'Yusuf', 'Muhammad', 'Abd Allah', 'Ahmad', 'Ibrahim', 'Yahya', 'Tashfin', 'Umar', 'Sulayman'], ['Fatima', 'Zaynab', 'Aisha', 'Maryam', 'Hafsa', 'Ruqayya']];
NAMES.flemish = [['Thierry', 'Baudouin', 'Arnoul', 'Robert', 'Guillaume', 'Philippe', 'Gautier', 'Gérard'], ['Sibylle', 'Gertrude', 'Clémence', 'Marguerite', 'Richilde', 'Adèle']];
NAMES.aragonese = NAMES.navarrese = NAMES.galician = NAMES.castilian;
NAMES.italian = [['Guido', 'Ugo', 'Ottone', 'Alberto', 'Ranieri', 'Lamberto', 'Gerardo', 'Ildebrando', 'Pietro', 'Giovanni', 'Uberto', 'Arduino', 'Corrado', 'Bonifacio', 'Manfredo', 'Obizzo'],
  ['Matilde', 'Berta', 'Adelaide', 'Ermengarda', 'Sofia', 'Imilia', 'Gisla', 'Beatrice', 'Willa', 'Agnese']];
NAMES.venetian = [['Domenico', 'Vitale', 'Pietro', 'Ordelaffo', 'Sebastiano', 'Orio', 'Enrico', 'Giovanni', 'Marino'], ['Felicita', 'Maria', 'Agnese', 'Elena', 'Cristina']];
NAMES.roman = [['Leone', 'Cencio', 'Pietro', 'Giovanni', 'Tolomeo', 'Oddone', 'Gregorio', 'Stefano', 'Romano'], ['Bona', 'Teodora', 'Marozia', 'Stefania', 'Imilia']];
NAMES.campanian = NAMES.apulian = [['Sergio', 'Giordano', 'Pandolfo', 'Landolfo', 'Gisulfo', 'Atenolfo', 'Riccardo', 'Grimoaldo', 'Guaimario', 'Giovanni'],
  ['Gaitelgrima', 'Sichelgaita', 'Aloara', 'Emma', 'Maria', 'Teodora']];
NAMES.greek = [['Nikolaos', 'Basileios', 'Georgios', 'Christodoulos', 'Leon', 'Ioannes', 'Theodoros', 'Eugenios', 'Michael'], ['Eirene', 'Anna', 'Theodora', 'Maria', 'Zoe', 'Helena']];
NAMES['siculo-arab'] = NAMES.andalusi;
const LESSER_BY: Record<string, string[]> = {
  norman: ['Beaumont', 'Clare', 'Mandeville', 'Ferrers', 'Bigod', 'Percy', 'Lacy', 'Mowbray', 'Vere', 'Bohun', 'Tosny', 'Giffard'],
  english: ['Beaumont', 'Clare', 'Percy', 'Lacy', 'Mowbray', 'Neville', 'Stuteville'],
  gaelic: ['Atholl', 'Lennox', 'Angus', 'Buchan', 'Menteith', 'Ross', 'Carrick', 'Dunbar'],
  iberian: ['Castro', 'Haro', 'Azagra', 'Traba', 'Ansúrez', 'Osorio', 'Guzmán', 'Lizana'],
  catalan: ['Montcada', 'Cardona', 'Cervera', 'Queralt', 'Rocabertí'],
  oil: ['Vergy', 'Montbéliard', 'Coucy', 'Garlande', 'Beaujeu', 'Brienne', 'Joinville', 'Montmorency', 'Rochefort'],
  breton: ['Penthièvre', 'Léon', 'Fougères', 'Vitré', 'Dinan'],
  german: ['Zähringen', 'Lenzburg', 'Wettin', 'Ballenstedt'],
  brythonic: ['Ednyfed', 'Cadwgan', 'Bleddyn', 'Elystan', 'Cynfyn'],
  italian: ['Malaspina', 'Pallavicino', 'Da Camino', 'Carrara', 'Torelli', 'Avvocati', 'Cadolingi', 'Ubertini', 'Da Romano', 'Biandrate'],
  venetian: ['Dandolo', 'Morosini', 'Falier', 'Contarini', 'Badoer', 'Polani'],
  'italo-norman': ['Aquila', 'Conversano', 'Sanseverino', 'Avenel', 'Molise', 'Lecce', 'Ariano', 'Sarno', 'Montescaglioso', 'Buonalbergo'],
  greek: ['Maleinos', 'Taronites', 'Kamateros', 'Doukas', 'Melissenos'],
  arab: ['Banu Mardanish', 'Banu Tujib', 'Banu Qasi', 'Banu Sumadih', 'Banu Razin'],
};
const poolKey = <T>(table: Record<string, T>, cul?: string): T | undefined => cul ? table[cul] ?? table[groupOf(cul)] : undefined;
export function pickName(cul: string | undefined, sex: Sex) { const p = poolKey(NAMES, cul); return pick(p ? p[sex === 'M' ? 0 : 1] : sex === 'M' ? MALE : FEMALE); }
export function lesserHouse(cul: string | undefined) { return pick(poolKey(LESSER_BY, cul) ?? LESSER); }

const ALL_TRAITS: Trait[][] = [
  ['brave', 'craven'], ['proud', 'humble'], ['greedy', 'generous'], ['pious', 'cynical'],
  ['vengeful', 'forgiving'], ['ambitious', 'content'], ['honest', 'deceitful'], ['wrathful', 'calm'],
];

export function randomTraits(n = 3, from?: Trait[]): Trait[] {
  const out: Trait[] = [];
  const pairs = [...ALL_TRAITS].sort(() => rnd() - 0.5);
  for (const p of pairs) {
    if (out.length >= n) break;
    // inherit from parents' traits if available
    const inherited = from?.find(t => p.includes(t));
    if (inherited && chance(0.45)) out.push(inherited);
    else if (chance(0.55)) out.push(p[ri(0, 1)]);
  }
  return out;
}
const sk = (m: number, d: number, s: number, i: number): Record<Skill, number> => ({ martial: m, diplomacy: d, stewardship: s, intrigue: i });
export const randSkills = (base = 6) => sk(ri(2, base + 6), ri(2, base + 6), ri(2, base + 6), ri(2, base + 6));

interface CharSpec {
  key: string; name: string; house: string; sex?: Sex; born: number; traits?: Trait[];
  skills?: Record<Skill, number>; father?: string; mother?: string; spouse?: string; liege?: string;
  epithet?: string; gold?: number; prestige?: number; dead?: number; culture?: string; bastard?: boolean; cleric?: boolean;
}

export function makeChar(o: Partial<Character> & { name: string; house: number; sex: Sex; born: number }): Character {
  const c: Character = {
    id: newId(), alive: true, traits: randomTraits(), skills: randSkills(), children: [], gold: 20, prestige: 0,
    memories: [], claims: [], ...o,
  };
  // culture passes from father, else from the lord one serves
  if (!c.culture) c.culture = (c.father !== undefined ? G.chars[c.father]?.culture : undefined) ?? (c.liege !== undefined ? G.chars[c.liege]?.culture : undefined);
  G.chars[c.id] = c;
  return c;
}
/** a house by name, founded if no such house exists yet */
export function houseNamed(n: string): House { return Object.values(G.houses).find(h => h.name === n) ?? addHouse(n, hsl(), hsl(true)); }
export function addHouse(name: string, color: string, color2: string): House {
  const h: House = { id: newId(), name, color, color2, prestige: 0 };
  G.houses[h.id] = h; return h;
}

const HOUSES: [string, string, string][] = [
  ['Poitiers', '#c8a02a', '#7a1f1f'], ['France', '#1f3f8f', '#e9d27a'], ['Lusignan', '#d9d9d9', '#2a5ca8'],
  ['Taillefer', '#a52a2a', '#e6c35c'], ['Thouars', '#e6c35c', '#3b3b3b'], ['Châtellerault', '#5a7f3a', '#f0e2b0'],
  ['Limoges', '#7b2d8b', '#e8e0c8'], ['La Marche', '#2f6f6f', '#e8d48a'], ['Périgord', '#b5542a', '#f2e5c0'],
  ['Béarn', '#d4b22c', '#b2242a'], ['Armagnac', '#8f1d2c', '#ece0b8'], ['Albret', '#c6403a', '#f3ecd5'],
  ['Dax', '#3c5a8a', '#d6c58c'], ['Labourd', '#1d6b5a', '#efe1b4'], ['Auvergne', '#c99a1c', '#244c2a'],
  ['Anjou', '#8c2b2b', '#d7b440'], ['Toulouse', '#b8232f', '#f1c94a'], ['Bretagne', '#f2f2f2', '#222222'],
  ['Cardaillac', '#5b4a8a', '#ead9a0'], ['Maurienne', '#9d2b2b', '#f4f4f4'],
  ['Normandie', '#b3121f', '#f0c93a'], ['Blois', '#2f5fa8', '#f2f2f2'], ['Montfort', '#e9e2cf', '#b02a2a'], ['Bourgogne', '#1f4f9a', '#e7c12e'],
  ['Nevers', '#3b6b3b', '#e7d79a'], ['Aragón', '#e3b51e', '#b0141c'], ['Perche', '#6a7a8a', '#efe6c8'], ['Barcelona', '#f0c419', '#c0262a'],
  ['Urgell', '#c48a1e', '#1c1c1c'], ['Roussillon', '#7a2d52', '#f1d9a8'], ['Trencavel', '#3a3a6e', '#d9b44a'], ['Narbonne', '#a33b2a', '#f4f0e4'],
  ['Montpellier', '#d0d0d0', '#d33a2a'],
  ['Warenne', '#e8c33a', '#2f4f9f'], ['FitzCount', '#7a1a1a', '#e9e2cf'], ['Redvers', '#d8b53a', '#a02020'],
  ['Meschin', '#3a6fa8', '#e8d8a0'], ['Roumare', '#6a8a3a', '#f0e6c8'], ['FitzJohn', '#8a6a2a', '#202020'], ['Brus', '#c42a2a', '#f4f0e4'],
  ['Dunkeld', '#d8b02a', '#b0141c'], ['Moray', '#2a3a6a', '#d9c58a'], ['Fife', '#b02a2a', '#e9d58a'], ['Mar', '#3a5a3a', '#e9e2cf'],
  ['Strathearn', '#c4a03a', '#6a1a1a'], ['Galloway', '#3a3a3a', '#e8e0c8'],
  ['Jiménez', '#7a1a3a', '#e8c33a'], ['Ivrea', '#2a4a8a', '#e8c33a'], ['Lara', '#5a3a7a', '#e9e2cf'], ['Chalon', '#a8342a', '#e8c33a'],
  ['Supplinburg', '#1a1a1a', '#e8c33a'],
  ['Hauteville', '#2a5aa8', '#e8e0c8'], ['Aleramici', '#e8e0c8', '#b0141c'], ['Michiel', '#2a4a8a', '#f0e6c8'], ['Frangipane', '#b0141c', '#f0c93a'],
  ['Drengot', '#5a2a6a', '#e8c33a'], ['Embriaco', '#c42a2a', '#f4f0e4'], ['Visconti', '#3a6fa8', '#e8e0c8'], ['Este', '#2a6a9a', '#f0f0f0'],
  ['Gherardesca', '#2a2a2a', '#d8b02a'], ['Guidi', '#b0402a', '#e8d8a0'], ['Aldobrandeschi', '#d8b02a', '#2a6a3a'], ['Alferanite', '#6a8a2a', '#f0e6c8'],
];

const HOUSE_CULTURE: Record<string, string> = {
  Poitiers: 'poitevin', Lusignan: 'poitevin', Thouars: 'poitevin', Châtellerault: 'poitevin', Taillefer: 'limousin', Limoges: 'limousin',
  'La Marche': 'limousin', Périgord: 'limousin', Béarn: 'gascon', Armagnac: 'gascon', Albret: 'gascon', Dax: 'gascon', Labourd: 'gascon',
  Auvergne: 'auvergnat', Anjou: 'angevin', Toulouse: 'toulousain', Cardaillac: 'toulousain', Trencavel: 'toulousain', Narbonne: 'toulousain',
  Montpellier: 'toulousain', Provença: 'toulousain', Bretagne: 'breton', Normandie: 'norman', Aragón: 'aragonese', Garcés: 'aragonese',
  Barcelona: 'catalan', Urgell: 'catalan', Roussillon: 'catalan', Carinthie: 'german', Warenne: 'anglo-norman', FitzCount: 'anglo-norman', Redvers: 'anglo-norman',
  Bourgogne: 'burgundian', Chalon: 'burgundian', Ivrea: 'burgundian', Dunkeld: 'scottish', Moray: 'scottish', Fife: 'scottish', Mar: 'scottish',
  Strathearn: 'scottish', Galloway: 'scottish', Northumbria: 'english', Jiménez: 'castilian', Lara: 'castilian', Supplinburg: 'german',
  Meschin: 'anglo-norman', Roumare: 'anglo-norman', FitzJohn: 'anglo-norman', Brus: 'anglo-norman', Boulogne: 'french',
  Léon: 'breton', Fougères: 'breton', Aberffraw: 'welsh', Mathrafal: 'welsh', Dinefwr: 'welsh', Windsor: 'anglo-norman', Albon: 'burgundian',
  Forez: 'burgundian', Staufen: 'german', Lorraine: 'french', Louvain: 'flemish', Hainaut: 'french', Flandre: 'flemish', Vermandois: 'french',
  Hauteville: 'italo-norman', Drengot: 'italo-norman', Loritello: 'italo-norman', Aleramici: 'lombard', Embriaco: 'lombard', Visconti: 'lombard', Sanbonifacio: 'lombard',
  Este: 'lombard', Michiel: 'venetian', Scheyern: 'german', Guidi: 'tuscan', Gherardesca: 'tuscan', Aldobrandeschi: 'tuscan', Ancona: 'german',
  Frangipane: 'roman', Tuscolo: 'roman', Sergi: 'campanian', "Sant'Agata": 'campanian', Alferanite: 'apulian', 'Banu Hammud': 'siculo-arab',
  Vintimille: 'toulousain', Massufa: 'andalusi', 'Banu Wazir': 'andalusi', 'Banu Tahir': 'andalusi',
  Portugal: 'galician', Traba: 'galician', 'Banu Ghaniya': 'andalusi', 'Banu Hud': 'andalusi', Lamtuna: 'andalusi',
};
const SEAT_CULTURE: Record<string, string> = {
  Poitiers: 'poitevin', Lusignan: 'poitevin', Thouars: 'poitevin', Châtellerault: 'poitevin', 'La Rochelle': 'poitevin', Saintes: 'poitevin',
  Angoulême: 'limousin', Limoges: 'limousin', 'Le Dorat': 'limousin', Périgueux: 'limousin', Clermont: 'auvergnat',
  Bordeaux: 'gascon', Bazas: 'gascon', Agen: 'gascon', Auch: 'gascon', Morlaàs: 'gascon', Tarbes: 'gascon', Dax: 'gascon', Bayonne: 'gascon',
  Angers: 'angevin', Tours: 'angevin', 'Le Mans': 'angevin', Nantes: 'breton',
  Toulouse: 'toulousain', Cahors: 'toulousain', Rodez: 'toulousain', Carcassonne: 'toulousain', Narbonne: 'toulousain', Montpellier: 'toulousain',
  Rouen: 'norman', Évreux: 'norman', Pamplona: 'navarrese', Tudela: 'navarrese', Jaca: 'aragonese', Huesca: 'aragonese', Zaragoza: 'aragonese',
  Urgell: 'catalan', Barcelona: 'catalan', Girona: 'catalan', Perpignan: 'catalan',
  Dijon: 'burgundian', Autun: 'burgundian', Chalon: 'burgundian', Mâcon: 'burgundian', Auxerre: 'burgundian', Besançon: 'burgundian', Dole: 'burgundian',
  Glasgow: 'scottish', Dunfermline: 'scottish', Perth: 'scottish', Aberdeen: 'scottish', Elgin: 'scottish', Kirkcudbright: 'scottish', Lochmaben: 'scottish',
  Rennes: 'breton', Quimper: 'breton', 'Saint-Pol': 'breton', Fougères: 'breton', Vannes: 'breton', Bangor: 'welsh', Mathrafal: 'welsh', Dinefwr: 'welsh',
  Pembroke: 'welsh', Cardiff: 'welsh', Arles: 'toulousain', Avignon: 'toulousain', Grenoble: 'burgundian', Lyon: 'burgundian', Chambéry: 'burgundian',
  Strasbourg: 'german', Nancy: 'french', Aachen: 'german', Leuven: 'flemish', Mons: 'french', Bruges: 'flemish', 'Saint-Omer': 'flemish',
  Guimarães: 'galician', Coimbra: 'galician', Santiago: 'galician', Lleida: 'andalusi', Tortosa: 'andalusi', Valencia: 'andalusi',
  Nice: 'toulousain', Turin: 'lombard', Casale: 'lombard', Genoa: 'lombard', Milan: 'lombard', Pavia: 'lombard', Verona: 'lombard', Este: 'lombard',
  Venice: 'venetian', Canossa: 'lombard', Modigliana: 'tuscan', Pisa: 'tuscan', Lucca: 'tuscan', Florence: 'tuscan', Grosseto: 'tuscan',
  Ancona: 'roman', Spoleto: 'roman', Rome: 'roman', Tusculum: 'roman', Chieti: 'roman', Capua: 'campanian', Naples: 'campanian', Salerno: 'campanian',
  Melfi: 'apulian', Bari: 'apulian', Taranto: 'apulian', Otranto: 'greek', Cosenza: 'greek', Palermo: 'siculo-arab', Agrigento: 'siculo-arab',
  Messina: 'greek', Syracuse: 'greek', Paternò: 'greek',
  Murcia: 'andalusi', Almería: 'andalusi', Granada: 'andalusi', Córdoba: 'andalusi', Calatrava: 'andalusi', Seville: 'andalusi', Silves: 'andalusi',
  Lisbon: 'andalusi', Badajoz: 'andalusi',
};

interface CountySpec { name: string; seat: string; lon: number; lat: number; holder: string; coastal?: boolean; h: [number, number, number, number]; culture?: string }
// h: town, castle, abbey, port
const COUNTIES: CountySpec[] = [
  { name: 'Poitou', seat: 'Poitiers', lon: 0.34, lat: 46.58, holder: 'w9', h: [3, 2, 2, 0] },
  { name: 'Lusignan', seat: 'Lusignan', lon: 0.05, lat: 46.40, holder: 'hu7', h: [1, 3, 0, 0] },
  { name: 'Thouarsais', seat: 'Thouars', lon: -0.21, lat: 46.98, holder: 'am5', h: [1, 2, 1, 0] },
  { name: 'Châtelleraudais', seat: 'Châtellerault', lon: 0.62, lat: 46.88, holder: 'am1', h: [1, 2, 0, 0] },
  { name: 'Aunis', seat: 'La Rochelle', lon: -1.15, lat: 46.16, holder: 'w9', coastal: true, h: [2, 1, 0, 2] },
  { name: 'Saintonge', seat: 'Saintes', lon: -0.63, lat: 45.75, holder: 'w9', coastal: true, h: [2, 1, 1, 1] },
  { name: 'Angoumois', seat: 'Angoulême', lon: 0.16, lat: 45.65, holder: 'vu2', h: [2, 2, 1, 0] },
  { name: 'Limousin', seat: 'Limoges', lon: 1.26, lat: 45.83, holder: 'ad3', h: [2, 1, 2, 0] },
  { name: 'La Marche', seat: 'Le Dorat', lon: 1.10, lat: 46.25, holder: 'al', h: [1, 2, 1, 0] },
  { name: 'Périgord', seat: 'Périgueux', lon: 0.72, lat: 45.18, holder: 'he', h: [1, 2, 1, 0] },
  { name: 'Bordelais', seat: 'Bordeaux', lon: -0.58, lat: 44.84, holder: 'w9', coastal: true, h: [3, 1, 1, 2] },
  { name: 'Bazadais', seat: 'Bazas', lon: -0.21, lat: 44.43, holder: 'ama', h: [1, 2, 0, 0] },
  { name: 'Agenais', seat: 'Agen', lon: 0.62, lat: 44.20, holder: 'w9', h: [2, 1, 0, 0] },
  { name: 'Armagnac', seat: 'Auch', lon: 0.59, lat: 43.65, holder: 'be2', h: [1, 2, 1, 0] },
  { name: 'Béarn', seat: 'Morlaàs', lon: -0.37, lat: 43.30, holder: 'ga4', h: [1, 2, 1, 0] },
  { name: 'Bigorre', seat: 'Tarbes', lon: 0.08, lat: 43.23, holder: 'ce2', h: [1, 2, 0, 0] },
  { name: 'Dax', seat: 'Dax', lon: -1.05, lat: 43.71, holder: 'arn', h: [1, 1, 1, 0] },
  { name: 'Labourd', seat: 'Bayonne', lon: -1.47, lat: 43.49, holder: 'ber', coastal: true, h: [1, 1, 0, 2] },
  { name: 'Auvergne', seat: 'Clermont', lon: 3.08, lat: 45.78, holder: 'w6', h: [2, 2, 2, 0] },
  { name: 'Anjou', seat: 'Angers', lon: -0.55, lat: 47.47, holder: 'fu5', h: [2, 3, 1, 0] },
  { name: 'Touraine', seat: 'Tours', lon: 0.69, lat: 47.39, holder: 'fu5', h: [2, 2, 2, 0] },
  { name: 'Berry', seat: 'Bourges', lon: 2.40, lat: 47.08, holder: 'lo6', h: [2, 2, 1, 0] },
  { name: 'Orléanais', seat: 'Orléans', lon: 1.90, lat: 47.90, holder: 'lo6', h: [3, 2, 1, 0] },
  { name: 'Nantais', seat: 'Nantes', lon: -1.55, lat: 47.22, holder: 'co3', coastal: true, h: [2, 2, 1, 1] },
  { name: 'Toulousain', seat: 'Toulouse', lon: 1.44, lat: 43.60, holder: 'aj', h: [3, 2, 1, 0] },
  { name: 'Quercy', seat: 'Cahors', lon: 1.44, lat: 44.45, holder: 'bca', h: [1, 2, 1, 0] },
  { name: 'Rouergue', seat: 'Rodez', lon: 2.57, lat: 44.35, holder: 'aj', h: [1, 1, 2, 0] },
  { name: 'Maine', seat: 'Le Mans', lon: 0.20, lat: 48.00, holder: 'fu5', h: [2, 2, 1, 0] },
  // Paris and the north
  { name: 'Île-de-France', seat: 'Paris', lon: 2.35, lat: 48.86, holder: 'lo6', h: [3, 2, 3, 0] },
  { name: 'Sénonais', seat: 'Sens', lon: 3.28, lat: 48.20, holder: 'lo6', h: [2, 1, 2, 0] },
  { name: 'Chartrain', seat: 'Chartres', lon: 1.49, lat: 48.45, holder: 'th4', h: [2, 2, 2, 0] },
  { name: 'Blésois', seat: 'Blois', lon: 1.33, lat: 47.59, holder: 'th4', h: [2, 2, 1, 0] },
  { name: 'Champagne', seat: 'Troyes', lon: 4.07, lat: 48.30, holder: 'th4', h: [3, 2, 1, 0] },
  { name: 'Normandie', seat: 'Rouen', lon: 1.10, lat: 49.44, holder: 'he1', coastal: true, h: [3, 3, 2, 2] },
  { name: 'Évrecin', seat: 'Évreux', lon: 1.15, lat: 49.02, holder: 'amm', h: [1, 2, 1, 0] },
  { name: 'Boulonnais', seat: 'Boulogne', lon: 1.61, lat: 50.72, holder: 'ste', coastal: true, h: [2, 2, 1, 2] },
  // England: the Conqueror's kingdom, held by his youngest son
  { name: 'Middlesex', seat: 'London', lon: -0.12, lat: 51.51, holder: 'he1', coastal: true, h: [3, 3, 2, 3], culture: 'english' },
  { name: 'Hampshire', seat: 'Winchester', lon: -1.31, lat: 51.06, holder: 'he1', coastal: true, h: [2, 3, 3, 1], culture: 'english' },
  { name: 'Kent', seat: 'Canterbury', lon: 1.08, lat: 51.28, holder: 'he1', coastal: true, h: [2, 2, 3, 2], culture: 'english' },
  { name: 'Sussex', seat: 'Lewes', lon: 0.01, lat: 50.87, holder: 'wa2', coastal: true, h: [1, 2, 2, 1], culture: 'english' },
  { name: 'Berkshire', seat: 'Wallingford', lon: -1.12, lat: 51.60, holder: 'bfc', h: [1, 3, 1, 0], culture: 'english' },
  { name: 'Gloucestershire', seat: 'Gloucester', lon: -2.24, lat: 51.86, holder: 'rog', h: [2, 2, 2, 1], culture: 'english' },
  { name: 'Devon', seat: 'Exeter', lon: -3.53, lat: 50.72, holder: 'bdr', coastal: true, h: [2, 2, 1, 1], culture: 'english' },
  { name: 'Huntingdonshire', seat: 'Huntingdon', lon: -0.18, lat: 52.33, holder: 'dv1', h: [1, 1, 2, 0], culture: 'english' },
  { name: 'Lindsey', seat: 'Lincoln', lon: -0.54, lat: 53.23, holder: 'wro', h: [2, 2, 2, 0], culture: 'english' },
  { name: 'Cheshire', seat: 'Chester', lon: -2.89, lat: 53.19, holder: 'rlm', coastal: true, h: [2, 2, 1, 1], culture: 'english' },
  { name: 'Yorkshire', seat: 'York', lon: -1.08, lat: 53.96, holder: 'he1', h: [3, 2, 3, 1], culture: 'english' },
  { name: 'Cumberland', seat: 'Carlisle', lon: -2.93, lat: 54.89, holder: 'rlm', h: [1, 3, 1, 0], culture: 'english' },
  { name: 'Northumberland', seat: 'Bamburgh', lon: -1.71, lat: 55.61, holder: 'efj', coastal: true, h: [1, 3, 1, 1], culture: 'english' },
  // Scotland: King David, raised at Henry's court, and the old mormaers
  { name: 'Lothian', seat: 'Edinburgh', lon: -3.19, lat: 55.95, holder: 'dv1', coastal: true, h: [2, 3, 1, 1], culture: 'english' },
  { name: 'Teviotdale', seat: 'Roxburgh', lon: -2.43, lat: 55.6, holder: 'dv1', h: [1, 3, 1, 0], culture: 'english' },
  { name: 'Strathclyde', seat: 'Glasgow', lon: -4.25, lat: 55.86, holder: 'dv1', h: [1, 1, 2, 0] },
  { name: 'Fife', seat: 'Dunfermline', lon: -3.46, lat: 56.07, holder: 'cfi', coastal: true, h: [1, 1, 3, 1] },
  { name: 'Gowrie', seat: 'Perth', lon: -3.43, lat: 56.4, holder: 'mis', h: [2, 2, 1, 0] },
  { name: 'Mar', seat: 'Aberdeen', lon: -2.1, lat: 57.15, holder: 'rma', coastal: true, h: [1, 1, 1, 1] },
  { name: 'Moray', seat: 'Elgin', lon: -3.32, lat: 57.65, holder: 'oen', h: [1, 2, 1, 0] },
  { name: 'Galloway', seat: 'Kirkcudbright', lon: -4.05, lat: 54.84, holder: 'fga', coastal: true, h: [1, 1, 1, 1] },
  { name: 'Annandale', seat: 'Lochmaben', lon: -3.44, lat: 55.13, holder: 'rbr', h: [0, 2, 0, 0] },
  { name: 'Bourgogne', seat: 'Dijon', lon: 5.04, lat: 47.32, holder: 'hu2', h: [2, 2, 2, 0] },
  { name: 'Nivernais', seat: 'Nevers', lon: 3.16, lat: 46.99, holder: 'gn', h: [2, 2, 1, 0] },
  { name: 'Auxerrois', seat: 'Auxerre', lon: 3.57, lat: 47.8, holder: 'gn', h: [2, 1, 2, 0] },
  { name: 'Autunois', seat: 'Autun', lon: 4.3, lat: 46.95, holder: 'hu2', h: [1, 1, 2, 0] },
  { name: 'Chalonnais', seat: 'Chalon', lon: 4.85, lat: 46.78, holder: 'gch', h: [2, 2, 1, 0] },
  { name: 'Mâconnais', seat: 'Mâcon', lon: 4.83, lat: 46.31, holder: 'gm3', h: [1, 1, 3, 0] },
  // the County of Burgundy: across the Saône, held of the Emperor
  { name: 'Bisontin', seat: 'Besançon', lon: 6.02, lat: 47.24, holder: 'rn3', h: [2, 2, 2, 0] },
  { name: 'Dolois', seat: 'Dole', lon: 5.49, lat: 47.09, holder: 'rn3', h: [1, 2, 1, 0] },
  // León and Castile
  { name: 'León', seat: 'León', lon: -5.57, lat: 42.6, holder: 'urr', h: [2, 2, 3, 0], culture: 'castilian' },
  { name: 'Castilla', seat: 'Burgos', lon: -3.7, lat: 42.34, holder: 'urr', h: [2, 3, 2, 0], culture: 'castilian' },
  { name: 'Lara', seat: 'Lara', lon: -3.45, lat: 42.02, holder: 'pla', h: [0, 2, 1, 0], culture: 'castilian' },
  { name: 'Valladolid', seat: 'Valladolid', lon: -4.72, lat: 41.65, holder: 'er6', h: [2, 1, 1, 0], culture: 'castilian' },
  { name: 'Segovia', seat: 'Segovia', lon: -4.12, lat: 40.95, holder: 'a7', h: [1, 2, 1, 0], culture: 'castilian' },
  { name: 'Toledo', seat: 'Toledo', lon: -4.02, lat: 39.86, holder: 'a7', h: [3, 3, 2, 0], culture: 'castilian' },
  { name: 'Soria', seat: 'Soria', lon: -2.47, lat: 41.76, holder: 'al1', h: [1, 2, 0, 0], culture: 'castilian' },
  { name: 'Rioja', seat: 'Nájera', lon: -2.73, lat: 42.42, holder: 'al1', h: [1, 2, 2, 0], culture: 'navarrese' },
  // Aragon, Navarre and the Pyrenees
  { name: 'Navarra', seat: 'Pamplona', lon: -1.64, lat: 42.82, holder: 'al1', h: [2, 2, 1, 0] },
  { name: 'Jacetania', seat: 'Jaca', lon: -0.55, lat: 42.57, holder: 'al1', h: [1, 2, 1, 0] },
  { name: 'Huesca', seat: 'Huesca', lon: -0.41, lat: 42.14, holder: 'fh', h: [1, 2, 1, 0] },
  { name: 'Zaragoza', seat: 'Zaragoza', lon: -0.88, lat: 41.65, holder: 'al1', h: [3, 2, 1, 0] },
  { name: 'Tudela', seat: 'Tudela', lon: -1.60, lat: 42.06, holder: 'rot', h: [1, 2, 0, 0] },
  { name: 'Urgell', seat: 'Urgell', lon: 1.10, lat: 41.95, holder: 'er6', h: [1, 2, 1, 0] },
  { name: 'Barcelona', seat: 'Barcelona', lon: 2.17, lat: 41.39, holder: 'rb3', coastal: true, h: [3, 2, 1, 2] },
  { name: 'Girona', seat: 'Girona', lon: 2.82, lat: 41.98, holder: 'rb3', h: [1, 2, 1, 0] },
  { name: 'Rosselló', seat: 'Perpignan', lon: 2.90, lat: 42.70, holder: 'gf3', coastal: true, h: [1, 2, 1, 1] },
  { name: 'Carcassès', seat: 'Carcassonne', lon: 2.35, lat: 43.21, holder: 'ba4', h: [1, 3, 0, 0] },
  { name: 'Narbonnais', seat: 'Narbonne', lon: 3.00, lat: 43.18, holder: 'ay2', coastal: true, h: [2, 1, 1, 1] },
  { name: 'Montpelhièr', seat: 'Montpellier', lon: 3.88, lat: 43.61, holder: 'gu6', coastal: true, h: [2, 1, 0, 1] },
  // Brittany beyond Nantes
  { name: 'Rennes', seat: 'Rennes', lon: -1.68, lat: 48.11, holder: 'co3', h: [2, 2, 1, 0] },
  { name: 'Cornouaille', seat: 'Quimper', lon: -4.1, lat: 48.0, holder: 'co3', coastal: true, h: [1, 1, 2, 1] },
  { name: 'Léon', seat: 'Saint-Pol', lon: -3.98, lat: 48.6, holder: 'hle', coastal: true, h: [1, 2, 1, 1] },
  { name: 'Fougères', seat: 'Fougères', lon: -1.2, lat: 48.35, holder: 'rfo', h: [1, 3, 0, 0] },
  { name: 'Broërec', seat: 'Vannes', lon: -2.76, lat: 47.66, holder: 'co3', coastal: true, h: [1, 1, 1, 1] },
  // Wales
  { name: 'Gwynedd', seat: 'Bangor', lon: -4.13, lat: 53.2, holder: 'gac', coastal: true, h: [1, 2, 2, 1] },
  { name: 'Powys', seat: 'Mathrafal', lon: -3.25, lat: 52.66, holder: 'mab', h: [0, 2, 1, 0] },
  { name: 'Deheubarth', seat: 'Dinefwr', lon: -4.0, lat: 51.88, holder: 'gar', h: [1, 2, 1, 0] },
  { name: 'Pembroke', seat: 'Pembroke', lon: -4.85, lat: 51.68, holder: 'gow', coastal: true, h: [1, 2, 0, 1] },
  { name: 'Glamorgan', seat: 'Cardiff', lon: -3.18, lat: 51.52, holder: 'rog', coastal: true, h: [1, 3, 1, 1] },
  // the Rhône and Provence: the Kingdom of Arles
  { name: 'Provence', seat: 'Arles', lon: 4.63, lat: 43.68, holder: 'rb3', h: [2, 2, 2, 1], coastal: true },
  { name: 'Avignon', seat: 'Avignon', lon: 4.81, lat: 43.95, holder: 'aj', h: [2, 1, 1, 0] },
  { name: 'Viennois', seat: 'Grenoble', lon: 5.72, lat: 45.19, holder: 'gu3', h: [1, 2, 1, 0] },
  { name: 'Lyonnais', seat: 'Lyon', lon: 4.83, lat: 45.76, holder: 'gfo', h: [3, 1, 2, 0] },
  { name: 'Savoy', seat: 'Chambéry', lon: 5.92, lat: 45.57, holder: 'am3', h: [1, 3, 1, 0] },
  // the Empire's western edge
  { name: 'Alsace', seat: 'Strasbourg', lon: 7.75, lat: 48.58, holder: 'fr2', h: [2, 2, 2, 0] },
  { name: 'Lorraine', seat: 'Nancy', lon: 6.18, lat: 48.69, holder: 'si1', h: [1, 2, 1, 0] },
  { name: 'Aachen', seat: 'Aachen', lon: 6.08, lat: 50.78, holder: 'lo3', h: [2, 2, 3, 0] },
  { name: 'Brabant', seat: 'Leuven', lon: 4.7, lat: 50.88, holder: 'go1', h: [2, 2, 1, 0] },
  { name: 'Hainaut', seat: 'Mons', lon: 3.95, lat: 50.45, holder: 'bh4', h: [1, 2, 1, 0] },
  // Flanders, Vermandois, the Vexin
  { name: 'Flanders', seat: 'Bruges', lon: 3.22, lat: 51.2, holder: 'chf', coastal: true, h: [3, 2, 2, 2] },
  { name: 'Artois', seat: 'Saint-Omer', lon: 2.25, lat: 50.75, holder: 'wyp', h: [2, 1, 1, 0] },
  { name: 'Vermandois', seat: 'Saint-Quentin', lon: 3.29, lat: 49.85, holder: 'rv1', h: [2, 2, 1, 0] },
  { name: 'Norman Vexin', seat: 'Gisors', lon: 1.78, lat: 49.28, holder: 'he1', h: [0, 3, 0, 0] },
  // Portugal and Galicia
  { name: 'Portucale', seat: 'Guimarães', lon: -8.3, lat: 41.44, holder: 'ter', h: [1, 2, 2, 0] },
  { name: 'Coimbra', seat: 'Coimbra', lon: -8.43, lat: 40.2, holder: 'ter', h: [2, 2, 1, 0] },
  { name: 'Galicia', seat: 'Santiago', lon: -8.54, lat: 42.88, holder: 'pfr', h: [2, 1, 3, 1] },
  // the Almoravid frontier
  { name: 'Lleida', seat: 'Lleida', lon: 0.62, lat: 41.62, holder: 'shd', h: [2, 2, 0, 0] },
  { name: 'Tortosa', seat: 'Tortosa', lon: 0.52, lat: 40.81, holder: 'alm', coastal: true, h: [2, 2, 0, 1] },
  { name: 'Valencia', seat: 'Valencia', lon: -0.45, lat: 39.5, holder: 'wal', coastal: true, h: [3, 2, 0, 2] },
  { name: 'Murcia', seat: 'Murcia', lon: -1.13, lat: 37.98, holder: 'tah', coastal: true, h: [2, 2, 0, 1] },
  { name: 'Almería', seat: 'Almería', lon: -2.46, lat: 36.84, holder: 'tsh', coastal: true, h: [2, 2, 0, 3] },
  { name: 'Granada', seat: 'Granada', lon: -3.6, lat: 37.18, holder: 'tsh', h: [3, 3, 0, 0] },
  { name: 'Córdoba', seat: 'Córdoba', lon: -4.78, lat: 37.88, holder: 'wal', h: [3, 2, 1, 0] },
  { name: 'Calatrava', seat: 'Calatrava', lon: -3.83, lat: 38.95, holder: 'wal', h: [0, 3, 0, 0] },
  { name: 'Seville', seat: 'Seville', lon: -5.98, lat: 37.39, holder: 'umr', coastal: true, h: [3, 2, 1, 2] },
  { name: 'Algarve', seat: 'Silves', lon: -8.44, lat: 37.19, holder: 'umr', coastal: true, h: [1, 2, 0, 1] },
  { name: 'Lisbon', seat: 'Lisbon', lon: -9.14, lat: 38.72, holder: 'wzr', coastal: true, h: [2, 2, 0, 3] },
  { name: 'Badajoz', seat: 'Badajoz', lon: -6.97, lat: 38.88, holder: 'wzr', h: [2, 2, 0, 0] },
  // Italy: the kingdom of the north, the Church's city, and the Norman south
  { name: 'Nice', seat: 'Nice', lon: 7.27, lat: 43.7, holder: 'ovn', coastal: true, h: [1, 2, 1, 1] },
  { name: 'Piedmont', seat: 'Turin', lon: 7.68, lat: 45.07, holder: 'am3', h: [2, 2, 1, 0] },
  { name: 'Montferrat', seat: 'Casale', lon: 8.45, lat: 45.13, holder: 'rnm', h: [1, 2, 1, 0] },
  { name: 'Liguria', seat: 'Genoa', lon: 8.93, lat: 44.41, holder: 'emb', coastal: true, h: [3, 1, 1, 3] },
  { name: 'Lombardy', seat: 'Milan', lon: 9.19, lat: 45.46, holder: 'vis', h: [3, 2, 2, 0] },
  { name: 'Pavia', seat: 'Pavia', lon: 9.16, lat: 45.19, holder: 'lo3', h: [2, 1, 2, 0] },
  { name: 'Verona', seat: 'Verona', lon: 10.99, lat: 45.44, holder: 'sbf', h: [2, 2, 1, 0] },
  { name: 'Este', seat: 'Este', lon: 11.66, lat: 45.23, holder: 'fol', h: [1, 2, 1, 0] },
  { name: 'Venice', seat: 'Venice', lon: 12.33, lat: 45.44, holder: 'dog', coastal: true, h: [3, 1, 2, 3] },
  { name: 'Emilia', seat: 'Canossa', lon: 10.45, lat: 44.58, holder: 'cnt', h: [1, 3, 1, 0] },
  { name: 'Romagna', seat: 'Modigliana', lon: 11.79, lat: 44.16, holder: 'gui', h: [1, 2, 1, 0] },
  { name: 'Pisa', seat: 'Pisa', lon: 10.4, lat: 43.72, holder: 'pis', coastal: true, h: [3, 1, 2, 3] },
  { name: 'Lucca', seat: 'Lucca', lon: 10.5, lat: 43.84, holder: 'cnt', h: [2, 1, 1, 0] },
  { name: 'Florence', seat: 'Florence', lon: 11.25, lat: 43.77, holder: 'cnt', h: [3, 1, 2, 0] },
  { name: 'Maremma', seat: 'Grosseto', lon: 11.11, lat: 42.76, holder: 'ald', coastal: true, h: [1, 2, 1, 1] },
  { name: 'Ancona', seat: 'Ancona', lon: 13.5, lat: 43.62, holder: 'wrn', coastal: true, h: [2, 2, 1, 2] },
  { name: 'Spoleto', seat: 'Spoleto', lon: 12.74, lat: 42.73, holder: 'wrn', h: [1, 2, 2, 0] },
  { name: 'Rome', seat: 'Rome', lon: 12.48, lat: 41.9, holder: 'lfr', coastal: true, h: [3, 2, 3, 1] },
  { name: 'Tusculum', seat: 'Tusculum', lon: 12.7, lat: 41.8, holder: 'tol', h: [0, 3, 0, 0] },
  { name: 'Abruzzo', seat: 'Chieti', lon: 14.17, lat: 42.35, holder: 'rlo', h: [1, 2, 1, 0] },
  { name: 'Capua', seat: 'Capua', lon: 14.21, lat: 41.11, holder: 'jo2', h: [2, 2, 2, 0] },
  { name: 'Naples', seat: 'Naples', lon: 14.25, lat: 40.85, holder: 'se7', coastal: true, h: [3, 2, 2, 3] },
  { name: 'Salerno', seat: 'Salerno', lon: 14.77, lat: 40.68, holder: 'w2a', coastal: true, h: [3, 2, 2, 2] },
  { name: 'Capitanata', seat: 'Melfi', lon: 15.65, lat: 41.0, holder: 'w2a', h: [1, 3, 1, 0] },
  { name: 'Bari', seat: 'Bari', lon: 16.87, lat: 41.12, holder: 'gri', coastal: true, h: [3, 1, 2, 2] },
  { name: 'Taranto', seat: 'Taranto', lon: 17.24, lat: 40.47, holder: 'bo2', coastal: true, h: [2, 2, 1, 2] },
  { name: 'Otranto', seat: 'Otranto', lon: 18.49, lat: 40.15, holder: 'bo2', coastal: true, h: [1, 2, 1, 1] },
  { name: 'Calabria', seat: 'Cosenza', lon: 16.25, lat: 39.3, holder: 'rg2', h: [1, 2, 2, 0] },
  { name: 'Palermo', seat: 'Palermo', lon: 13.36, lat: 38.12, holder: 'rg2', coastal: true, h: [3, 2, 2, 3] },
  { name: 'Messina', seat: 'Messina', lon: 15.55, lat: 38.19, holder: 'rg2', coastal: true, h: [2, 2, 2, 2] },
  { name: 'Syracuse', seat: 'Syracuse', lon: 15.29, lat: 37.07, holder: 'hdv', coastal: true, h: [2, 2, 1, 2] },
  { name: 'Paternò', seat: 'Paternò', lon: 14.9, lat: 37.57, holder: 'hdv', h: [1, 2, 1, 0] },
  { name: 'Agrigento', seat: 'Agrigento', lon: 13.58, lat: 37.31, holder: 'ham', coastal: true, h: [2, 2, 0, 1] },
];

/** lordship seat -> the map county it lies in. Aquitaine is five counties (Poitou, Saintonge, Limousin,
 *  Périgord, Auvergne) and Gascony three; the old viscounties and castellanies live on inside them. */
const WITHIN: Record<string, string> = {
  Lusignan: 'Poitiers', Thouars: 'Poitiers', Châtellerault: 'Poitiers',
  'La Rochelle': 'Saintes', Angoulême: 'Saintes', 'Le Dorat': 'Limoges',
  Bazas: 'Bordeaux', Agen: 'Bordeaux', Tarbes: 'Morlaàs', Dax: 'Morlaàs', Bayonne: 'Morlaàs',
  Tours: 'Angers', Sens: 'Paris', Blois: 'Chartres', Évreux: 'Rouen', Cahors: 'Rodez', Montpellier: 'Narbonne',
  Autun: 'Dijon', Mâcon: 'Chalon', Auxerre: 'Nevers', Dole: 'Besançon',
  Girona: 'Barcelona', Huesca: 'Jaca', Tudela: 'Zaragoza', Lara: 'Burgos', Valladolid: 'León', Segovia: 'Toledo',
  Canterbury: 'London', Lewes: 'London', Wallingford: 'Winchester', Exeter: 'Gloucester', Lincoln: 'Huntingdon',
  Roxburgh: 'Edinburgh', Kirkcudbright: 'Glasgow', Lochmaben: 'Glasgow', Perth: 'Dunfermline', Aberdeen: 'Elgin',
  'Saint-Pol': 'Quimper', Fougères: 'Rennes', Vannes: 'Nantes', Pembroke: 'Dinefwr', Avignon: 'Arles', Gisors: 'Rouen', 'Saint-Omer': 'Bruges',
  Pavia: 'Milan', Este: 'Verona', Lucca: 'Pisa', Tusculum: 'Rome', Otranto: 'Taranto', Paternò: 'Syracuse',
};

/** a family native to each county, named for a castle or place within it */
const NATIVE: Record<string, string> = {
  Poitiers: 'Parthenay', Saintes: 'Taillebourg', Limoges: 'Comborn', Périgueux: 'Bergerac', Clermont: 'Montboissier',
  Bordeaux: 'Blanquefort', Auch: 'Fézensac', Morlaàs: 'Lescun', Angers: 'Craon', 'Le Mans': 'Bellême', Nantes: 'Clisson',
  Bourges: 'Déols', Orléans: 'Le Puiset', Paris: 'Montlhéry', Troyes: 'Brienne', Chartres: 'Gallardon', Rouen: 'Tancarville',
  Boulogne: 'Guînes', Dijon: 'Vergy', Chalon: 'Brancion', Nevers: 'Donzy', Besançon: 'Salins', Toulouse: "L'Isle-Jourdain",
  Rodez: 'Séverac', Carcassonne: 'Termes', Narbonne: 'Minerve', Barcelona: 'Montcada', Urgell: 'Cardona', Perpignan: 'Castellnou',
  Pamplona: 'Aibar', Zaragoza: 'Luna', Jaca: 'Atarés', Nájera: 'Haro', Soria: 'Almazán', León: 'Froilaz', Burgos: 'Castro',
  Toledo: 'Guzmán', London: 'Mandeville', Winchester: 'Port', Gloucester: 'Berkeley', Huntingdon: 'Quincy', Chester: 'Montalt',
  York: 'Percy', Carlisle: 'Lucy', Bamburgh: 'Umfraville', Edinburgh: 'Dunbar', Glasgow: 'Lennox', Dunfermline: 'Abernethy', Elgin: 'Ross',
  Rennes: 'Vitré', Quimper: 'Pont-l\'Abbé', Bangor: 'Ednyfed', Mathrafal: 'Cyfeiliog', Dinefwr: 'Cadifor', Cardiff: 'Sully', Arles: 'Baux',
  Grenoble: 'Sassenage', Lyon: 'Beaujeu', Chambéry: 'Miolans', Strasbourg: 'Ochsenstein', Nancy: 'Lunéville', Aachen: 'Jülich', Leuven: 'Wezemaal',
  Mons: 'Avesnes', Bruges: 'Gistel', 'Saint-Quentin': 'Guise', Guimarães: 'Sousa', Coimbra: 'Bragança', Santiago: 'Andrade',
  Lleida: 'Banu Tujib', Tortosa: 'Banu Sumadih', Valencia: 'Banu Mardanish',
  Córdoba: 'Banu Hamdin', Seville: 'Banu Abbad', Turin: 'Biandrate', Genoa: 'Doria', Milan: 'Crivelli', Venice: 'Dandolo', Florence: 'Uberti',
  Naples: 'Caracciolo', Salerno: 'Sanseverino', Palermo: 'Banu Thumna',
};

const PEOPLE: CharSpec[] = [
  // France
  { key: 'lo6', name: 'Louis', house: 'France', born: 1081, epithet: 'le Gros', traits: ['brave', 'honest', 'ambitious'], skills: sk(12, 9, 10, 6), gold: 200, prestige: 800, spouse: 'adq' },
  { key: 'adq', name: 'Adélaïde', house: 'Maurienne', sex: 'F', born: 1092, father: 'hm2', traits: ['pious', 'calm'], liege: 'lo6' },
  { key: 'ph', name: 'Philippe', house: 'France', born: 1116, father: 'lo6', mother: 'adq' },
  { key: 'lo7', name: 'Louis', house: 'France', born: 1120, father: 'lo6', mother: 'adq', traits: ['pious', 'humble'] },
  // Poitiers (Ramnulfids)
  { key: 'w9', name: 'Guillaume', house: 'Poitiers', born: 1071, epithet: 'le Troubadour', traits: ['proud', 'cynical', 'brave', 'deceitful'], skills: sk(10, 13, 7, 9), gold: 120, prestige: 600, liege: 'lo6' },
  { key: 'dan', name: 'Dangereuse', house: 'Châtellerault', sex: 'F', born: 1079, traits: ['ambitious', 'deceitful'], skills: sk(2, 10, 6, 12), liege: 'w9', spouse: 'am1' },
  { key: 'w10', name: 'Guillaume', house: 'Poitiers', born: 1099, father: 'w9', traits: ['wrathful', 'brave', 'greedy'], skills: sk(11, 6, 7, 5), spouse: 'aen', liege: 'w9' },
  { key: 'aen', name: 'Aénor', house: 'Châtellerault', sex: 'F', born: 1103, father: 'am1', mother: 'dan', traits: ['calm', 'pious'], liege: 'w9' },
  { key: 'eli', name: 'Aliénor', house: 'Poitiers', sex: 'F', born: 1122, father: 'w10', mother: 'aen', traits: ['proud', 'ambitious'], skills: sk(4, 9, 8, 7), liege: 'w9' },
  { key: 'pet', name: 'Pétronille', house: 'Poitiers', sex: 'F', born: 1124, father: 'w10', mother: 'aen', liege: 'w9' },
  { key: 'ray', name: 'Raymond', house: 'Poitiers', born: 1115, father: 'w9', traits: ['brave', 'proud', 'honest'], skills: sk(12, 6, 4, 4), liege: 'w9' },
  { key: 'agn', name: 'Agnès', house: 'Poitiers', sex: 'F', born: 1103, father: 'w9', spouse: 'am5', liege: 'am5' },
  // Lusignan
  { key: 'hu7', name: 'Hugues', house: 'Lusignan', born: 1068, epithet: 'le Brun', traits: ['ambitious', 'proud', 'brave'], skills: sk(11, 6, 6, 8), liege: 'w9', gold: 40, spouse: 'sar' },
  { key: 'sar', name: 'Sarrasine', house: 'Lezay', sex: 'F', born: 1076, liege: 'hu7' },
  { key: 'hu8', name: 'Hugues', house: 'Lusignan', born: 1106, father: 'hu7', mother: 'sar', traits: ['ambitious', 'vengeful'], liege: 'hu7' },
  { key: 'gl', name: 'Guillaume', house: 'Lusignan', born: 1110, father: 'hu7', mother: 'sar', liege: 'hu7' },
  // Taillefer
  { key: 'vu2', name: 'Vulgrin', house: 'Taillefer', born: 1089, traits: ['wrathful', 'ambitious', 'brave'], skills: sk(12, 5, 7, 6), liege: 'w9', gold: 50, spouse: 'pon' },
  { key: 'pon', name: 'Ponce', house: 'La Marche', sex: 'F', born: 1095, liege: 'vu2' },
  { key: 'gt', name: 'Guillaume', house: 'Taillefer', born: 1115, father: 'vu2', mother: 'pon', liege: 'vu2' },
  { key: 'hlt', name: 'Hélie', house: 'Taillefer', born: 1118, father: 'vu2', mother: 'pon', liege: 'vu2' },
  // Thouars, Châtellerault
  { key: 'am5', name: 'Aimery', house: 'Thouars', born: 1085, liege: 'w9', traits: ['calm', 'honest'], spouse: 'agn' },
  { key: 'am1', name: 'Aimery', house: 'Châtellerault', born: 1075, liege: 'w9', traits: ['vengeful', 'proud', 'craven'], skills: sk(5, 8, 7, 9) },
  // others
  { key: 'ad3', name: 'Adémar', house: 'Limoges', born: 1080, liege: 'w9', traits: ['greedy', 'deceitful'] },
  { key: 'al', name: 'Aldebert', house: 'La Marche', born: 1088, liege: 'w9' },
  { key: 'he', name: 'Hélie', house: 'Périgord', born: 1086, liege: 'w9', epithet: 'Rudel' },
  { key: 'ama', name: 'Amanieu', house: 'Albret', born: 1092, liege: 'w9' },
  { key: 'be2', name: 'Bernard', house: 'Armagnac', born: 1080, liege: 'w9' },
  { key: 'c5', name: 'Centule', house: 'Béarn', born: 1040, dead: 1090 },
  { key: 'ga4', name: 'Gaston', house: 'Béarn', born: 1072, epithet: 'le Croisé', father: 'c5', traits: ['brave', 'pious', 'honest'], skills: sk(14, 8, 6, 5), liege: 'w9', prestige: 400 },
  { key: 'ce2', name: 'Centule', house: 'Béarn', born: 1085, father: 'c5', liege: 'w9' },
  { key: 'arn', name: 'Arnaud', house: 'Dax', born: 1090, liege: 'w9' },
  { key: 'ber', name: 'Bertrand', house: 'Labourd', born: 1094, liege: 'w9' },
  { key: 'w6', name: 'Guillaume', house: 'Auvergne', born: 1069, liege: 'w9', traits: ['pious', 'content'] },
  // Anjou
  { key: 'fu5', name: 'Foulques', house: 'Anjou', born: 1090, epithet: 'le Jeune', traits: ['ambitious', 'pious', 'brave'], skills: sk(12, 11, 9, 7), liege: 'lo6', gold: 120, prestige: 450, spouse: 'erm' },
  { key: 'erm', name: 'Ermengarde', house: 'Maurienne', sex: 'F', born: 1096, liege: 'fu5' },
  { key: 'gp', name: 'Geoffroy', house: 'Anjou', born: 1113, father: 'fu5', mother: 'erm', traits: ['proud', 'ambitious', 'brave'], skills: sk(10, 9, 8, 7), liege: 'fu5' },
  { key: 'mt', name: 'Mathilde', house: 'Anjou', sex: 'F', born: 1111, father: 'fu5', mother: 'erm', traits: ['pious'], liege: 'fu5' },
  // Toulouse
  { key: 'aj', name: 'Alphonse', house: 'Toulouse', born: 1103, epithet: 'Jourdain', traits: ['ambitious', 'brave'], skills: sk(10, 9, 8, 8), liege: 'lo6', gold: 90, prestige: 350, spouse: 'fay' },
  { key: 'fay', name: 'Faydide', house: 'Uzès', sex: 'F', born: 1110, liege: 'aj' },
  { key: 'bca', name: 'Bertrand', house: 'Cardaillac', born: 1088, liege: 'aj' },
  // Brittany
  { key: 'co3', name: 'Conan', house: 'Bretagne', born: 1093, liege: 'lo6', traits: ['calm', 'pious'], spouse: 'mau' },
  { key: 'mau', name: 'Mathilde', house: 'Normandie', sex: 'F', born: 1100, liege: 'co3', father: 'he1' },
  // Normandy & Blois
  { key: 'wc', name: 'Guillaume', house: 'Normandie', born: 1028, epithet: 'le Conquérant', dead: 1087 },
  { key: 'he1', name: 'Henri', house: 'Normandie', born: 1068, epithet: 'Beauclerc', father: 'wc', traits: ['greedy', 'calm', 'deceitful', 'ambitious'], skills: sk(12, 12, 15, 13), gold: 600, prestige: 1200, spouse: 'adz', culture: 'anglo-norman' },
  { key: 'adz', name: 'Adélaïde', house: 'Louvain', sex: 'F', born: 1103, father: 'go1', liege: 'he1' },
  { key: 'emp', name: 'Mathilde', house: 'Normandie', sex: 'F', born: 1102, epithet: "l'Emperesse", father: 'he1', traits: ['proud', 'ambitious', 'wrathful'], skills: sk(6, 7, 9, 8), liege: 'he1', prestige: 500 },
  { key: 'rog', name: 'Robert', house: 'Normandie', born: 1090, epithet: 'de Gloucester', father: 'he1', traits: ['honest', 'brave', 'calm'], skills: sk(12, 10, 9, 6), liege: 'he1', culture: 'anglo-norman', bastard: true, prestige: 300 },
  { key: 'rc', name: 'Robert', house: 'Normandie', born: 1051, epithet: 'Courteheuse', father: 'wc', traits: ['brave', 'generous', 'content'], skills: sk(13, 8, 3, 4), liege: 'he1' },
  { key: 'clt', name: 'Guillaume', house: 'Normandie', born: 1102, epithet: 'Cliton', father: 'rc', traits: ['brave', 'proud', 'wrathful'], skills: sk(12, 6, 4, 6), liege: 'lo6', prestige: 250 },
  { key: 'wa2', name: 'Guillaume', house: 'Warenne', born: 1071, epithet: 'de Surrey', traits: ['brave', 'greedy', 'calm'], skills: sk(11, 8, 9, 6), liege: 'he1', culture: 'anglo-norman' },
  { key: 'bfc', name: 'Brien', house: 'FitzCount', born: 1090, traits: ['honest', 'pious', 'brave'], skills: sk(10, 9, 10, 4), liege: 'he1', culture: 'anglo-norman' },
  { key: 'bdr', name: 'Baudouin', house: 'Redvers', born: 1095, traits: ['proud', 'ambitious', 'wrathful'], skills: sk(10, 5, 7, 6), liege: 'he1', culture: 'anglo-norman' },
  { key: 'ade', name: 'Adèle', house: 'Normandie', sex: 'F', born: 1067, father: 'wc', traits: ['pious', 'ambitious'], skills: sk(3, 12, 12, 9), liege: 'th4' },
  { key: 'sh', name: 'Étienne-Henri', house: 'Blois', born: 1045, dead: 1102 },
  { key: 'th4', name: 'Thibaut', house: 'Blois', born: 1090, epithet: 'le Grand', father: 'sh', mother: 'ade', traits: ['pious', 'ambitious', 'calm'], skills: sk(9, 11, 12, 7), liege: 'lo6', gold: 150, prestige: 400, spouse: 'mcar' },
  { key: 'mcar', name: 'Mathilde', house: 'Carinthie', sex: 'F', born: 1105, liege: 'th4' },
  { key: 'ste', name: 'Étienne', house: 'Blois', born: 1092, father: 'sh', mother: 'ade', traits: ['brave', 'generous', 'ambitious'], skills: sk(10, 11, 6, 5), liege: 'he1', spouse: 'mbo', culture: 'anglo-norman', prestige: 300 },
  { key: 'mbo', name: 'Mathilde', house: 'Boulogne', sex: 'F', born: 1105, liege: 'ste', traits: ['pious', 'brave', 'ambitious'], skills: sk(8, 10, 9, 7) },
  { key: 'amm', name: 'Amaury', house: 'Montfort', born: 1070, traits: ['ambitious', 'deceitful', 'brave'], skills: sk(11, 9, 7, 12), liege: 'he1' },
  { key: 'hu2', name: 'Hugues', house: 'Bourgogne', born: 1084, epithet: 'le Pacifique', traits: ['content', 'pious', 'calm'], liege: 'lo6', prestige: 300 },
  { key: 'gn', name: 'Guillaume', house: 'Nevers', born: 1083, traits: ['pious', 'brave'], liege: 'lo6' },
  // Aragon, Navarre, Catalonia, Languedoc
  { key: 'al1', name: 'Alfonso', house: 'Aragón', born: 1073, epithet: 'el Batallador', traits: ['brave', 'pious', 'wrathful', 'ambitious'], skills: sk(17, 7, 8, 6), gold: 160, prestige: 900 },
  { key: 'ram', name: 'Ramiro', house: 'Aragón', born: 1086, epithet: 'el Monje', traits: ['pious', 'content', 'humble'], skills: sk(3, 6, 8, 5), liege: 'al1' },
  { key: 'fh', name: 'Fortún', house: 'Garcés', born: 1088, liege: 'al1' },
  { key: 'rot', name: 'Rotrou', house: 'Perche', born: 1080, traits: ['brave', 'ambitious', 'honest'], skills: sk(13, 8, 7, 5), liege: 'al1', prestige: 250 },
  { key: 'rb3', name: 'Ramon Berenguer', house: 'Barcelona', born: 1082, epithet: 'el Gran', traits: ['ambitious', 'calm', 'pious'], skills: sk(11, 13, 11, 8), liege: 'lo6', gold: 180, prestige: 500, spouse: 'dou' },
  { key: 'dou', name: 'Dolça', house: 'Provença', sex: 'F', born: 1095, liege: 'rb3' },
  { key: 'rb4', name: 'Ramon Berenguer', house: 'Barcelona', born: 1114, father: 'rb3', mother: 'dou', traits: ['calm', 'ambitious', 'honest'], skills: sk(10, 12, 12, 8), liege: 'rb3' },
  { key: 'brm', name: 'Berenguer Ramon', house: 'Barcelona', born: 1115, father: 'rb3', mother: 'dou', liege: 'rb3' },
  { key: 'er6', name: 'Ermengol', house: 'Urgell', born: 1096, liege: 'lo6' },
  { key: 'gf3', name: 'Gausfred', house: 'Roussillon', born: 1100, liege: 'lo6' },
  { key: 'ba4', name: 'Bernat Ató', house: 'Trencavel', born: 1070, traits: ['deceitful', 'ambitious'], liege: 'rb3' },
  { key: 'ay2', name: 'Aymeric', house: 'Narbonne', born: 1090, liege: 'aj' },
  { key: 'gu6', name: 'Guilhem', house: 'Montpellier', born: 1100, liege: 'aj', traits: ['pious', 'greedy'] },
  // northern England
  { key: 'rlm', name: 'Ranulf', house: 'Meschin', born: 1070, epithet: 'le Meschin', traits: ['calm', 'ambitious'], skills: sk(11, 9, 10, 8), liege: 'he1', culture: 'anglo-norman', prestige: 300 },
  { key: 'wro', name: 'Guillaume', house: 'Roumare', born: 1096, traits: ['ambitious', 'greedy', 'brave'], skills: sk(10, 6, 8, 7), liege: 'he1', culture: 'anglo-norman' },
  { key: 'efj', name: 'Eustache', house: 'FitzJohn', born: 1090, traits: ['ambitious', 'deceitful'], skills: sk(9, 8, 10, 9), liege: 'he1', culture: 'anglo-norman' },
  // Scotland
  { key: 'mlc', name: 'Malcolm', house: 'Dunkeld', born: 1031, epithet: 'Canmore', dead: 1093 },
  { key: 'mdh', name: 'Mathilde', house: 'Northumbria', sex: 'F', born: 1074, epithet: 'de Huntingdon', traits: ['pious', 'calm'], liege: 'dv1', culture: 'english' },
  { key: 'dv1', name: 'David', house: 'Dunkeld', born: 1084, father: 'mlc', spouse: 'mdh', traits: ['pious', 'calm', 'ambitious', 'generous'], skills: sk(13, 14, 15, 8), gold: 300, prestige: 700, culture: 'scottish' },
  { key: 'hsc', name: 'Henri', house: 'Dunkeld', born: 1114, father: 'dv1', mother: 'mdh', traits: ['honest', 'generous', 'brave'], liege: 'dv1', culture: 'scottish' },
  { key: 'oen', name: 'Óengus', house: 'Moray', born: 1085, traits: ['ambitious', 'wrathful', 'proud'], skills: sk(12, 5, 6, 8), liege: 'dv1', culture: 'scottish', prestige: 250 },
  { key: 'cfi', name: 'Causantín', house: 'Fife', born: 1075, traits: ['calm', 'pious', 'honest'], skills: sk(7, 11, 9, 5), liege: 'dv1', culture: 'scottish' },
  { key: 'mis', name: 'Máel Ísu', house: 'Strathearn', born: 1085, traits: ['content', 'brave'], liege: 'dv1', culture: 'scottish' },
  { key: 'rma', name: 'Ruadrí', house: 'Mar', born: 1090, traits: ['greedy', 'brave'], liege: 'dv1', culture: 'scottish' },
  { key: 'fga', name: 'Fergus', house: 'Galloway', born: 1090, traits: ['ambitious', 'proud', 'deceitful'], skills: sk(10, 7, 6, 10), liege: 'dv1', culture: 'scottish' },
  { key: 'rbr', name: 'Robert', house: 'Brus', born: 1078, traits: ['honest', 'calm', 'brave'], skills: sk(10, 9, 8, 5), liege: 'dv1', culture: 'anglo-norman' },
  // the house of Ivrea: Burgundy's counts, and Castile's heir
  { key: 'w1b', name: 'Guillaume', house: 'Ivrea', born: 1020, epithet: 'Tête-Hardie', dead: 1087 },
  { key: 'rbg', name: 'Raymond', house: 'Ivrea', born: 1070, father: 'w1b', dead: 1107, spouse: 'urr' },
  { key: 'stb', name: 'Étienne', house: 'Ivrea', born: 1065, father: 'w1b', dead: 1102 },
  { key: 'rn3', name: 'Renaud', house: 'Ivrea', born: 1093, father: 'stb', traits: ['proud', 'ambitious', 'brave'], skills: sk(11, 7, 8, 7), culture: 'burgundian', prestige: 350, gold: 120 },
  { key: 'gm3', name: 'Guillaume', house: 'Ivrea', born: 1095, father: 'stb', traits: ['content', 'pious'], liege: 'hu2', culture: 'burgundian' },
  { key: 'gch', name: 'Guillaume', house: 'Chalon', born: 1090, traits: ['greedy', 'wrathful'], liege: 'hu2', culture: 'burgundian' },
  { key: 'lo3', name: 'Lothaire', house: 'Supplinburg', born: 1075, epithet: "l'Empereur", traits: ['pious', 'ambitious', 'calm'], skills: sk(12, 12, 10, 8), culture: 'german', prestige: 1200, gold: 500 },
  // León and Castile
  { key: 'urr', name: 'Urraca', house: 'Jiménez', sex: 'F', born: 1079, father: 'a6', epithet: 'la Temeraria', traits: ['ambitious', 'proud', 'deceitful'], skills: sk(7, 10, 10, 12), gold: 250, prestige: 800, culture: 'castilian' },
  { key: 'a7', name: 'Alfonso', house: 'Ivrea', born: 1105, epithet: 'el Emperador', father: 'rbg', mother: 'urr', traits: ['ambitious', 'calm', 'brave'], skills: sk(13, 12, 11, 9), liege: 'urr', culture: 'castilian', prestige: 400, gold: 100 },
  // Brittany
  { key: 'hle', name: 'Hervé', house: 'Léon', born: 1080, liege: 'co3', traits: ['proud', 'brave'] },
  { key: 'rfo', name: 'Raoul', house: 'Fougères', born: 1092, liege: 'co3', traits: ['ambitious', 'brave'] },
  // Wales: Gwynedd's old king, his daughter Gwenllian wed to Deheubarth, and Nest at Pembroke
  { key: 'gac', name: 'Gruffudd', house: 'Aberffraw', born: 1055, epithet: 'ap Cynan', traits: ['brave', 'ambitious', 'calm'], skills: sk(12, 9, 8, 7), prestige: 500, gold: 80, culture: 'welsh', spouse: 'ang' },
  { key: 'ang', name: 'Angharad', house: 'Mathrafal', sex: 'F', born: 1065, liege: 'gac', culture: 'welsh' },
  { key: 'ogw', name: 'Owain', house: 'Aberffraw', born: 1100, father: 'gac', mother: 'ang', traits: ['brave', 'ambitious', 'proud'], skills: sk(14, 9, 8, 6), liege: 'gac', culture: 'welsh' },
  { key: 'cdw', name: 'Cadwaladr', house: 'Aberffraw', born: 1104, father: 'gac', mother: 'ang', traits: ['wrathful', 'deceitful', 'ambitious'], liege: 'gac', culture: 'welsh' },
  { key: 'gwl', name: 'Gwenllian', house: 'Aberffraw', sex: 'F', born: 1097, father: 'gac', mother: 'ang', traits: ['brave', 'proud'], skills: sk(10, 6, 5, 5), culture: 'welsh', spouse: 'gar', liege: 'gar' },
  { key: 'mab', name: 'Maredudd', house: 'Mathrafal', born: 1047, epithet: 'ap Bleddyn', traits: ['deceitful', 'calm'], skills: sk(9, 10, 7, 11), culture: 'welsh', prestige: 250 },
  { key: 'rht', name: 'Rhys', house: 'Dinefwr', born: 1040, epithet: 'ap Tewdwr', dead: 1093 },
  { key: 'gar', name: 'Gruffudd', house: 'Dinefwr', born: 1090, epithet: 'ap Rhys', father: 'rht', traits: ['ambitious', 'vengeful', 'brave'], skills: sk(11, 7, 5, 8), culture: 'welsh', prestige: 150 },
  { key: 'nst', name: 'Nest', house: 'Dinefwr', sex: 'F', born: 1085, father: 'rht', traits: ['ambitious', 'deceitful'], skills: sk(2, 12, 6, 10), culture: 'welsh', spouse: 'gow', liege: 'gow' },
  { key: 'gow', name: 'Gerald', house: 'Windsor', born: 1070, epithet: 'de Windsor', traits: ['calm', 'brave', 'honest'], skills: sk(11, 7, 9, 5), liege: 'he1', culture: 'anglo-norman' },
  // the Rhône: Savoy is the French queen's brother
  { key: 'hm2', name: 'Humbert', house: 'Maurienne', born: 1065, dead: 1103 },
  { key: 'am3', name: 'Amédée', house: 'Maurienne', born: 1095, father: 'hm2', traits: ['pious', 'ambitious', 'brave'], skills: sk(10, 10, 8, 6), liege: 'lo3', culture: 'burgundian' },
  { key: 'gu3', name: 'Guigues', house: 'Albon', born: 1070, epithet: 'le Gras', traits: ['greedy', 'calm'], liege: 'lo3', culture: 'burgundian' },
  { key: 'gfo', name: 'Guy', house: 'Forez', born: 1090, traits: ['pious', 'content'], liege: 'lo3', culture: 'burgundian' },
  // the Empire's west: Staufen lost the crown to Lothaire this year, and has not forgiven it
  { key: 'fr2', name: 'Friedrich', house: 'Staufen', born: 1090, epithet: 'der Einäugige', traits: ['proud', 'ambitious', 'brave'], skills: sk(13, 8, 8, 6), liege: 'lo3', culture: 'german', prestige: 450, gold: 120 },
  { key: 'kr3', name: 'Konrad', house: 'Staufen', born: 1093, traits: ['ambitious', 'brave', 'proud'], skills: sk(11, 9, 6, 7), liege: 'fr2', culture: 'german' },
  { key: 'si1', name: 'Simon', house: 'Lorraine', born: 1076, traits: ['pious', 'honest'], liege: 'lo3', culture: 'french' },
  { key: 'go1', name: 'Godefroy', house: 'Louvain', born: 1060, epithet: 'le Barbu', traits: ['brave', 'proud'], skills: sk(11, 8, 7, 6), liege: 'lo3', culture: 'flemish', prestige: 300 },
  { key: 'bh4', name: 'Baudouin', house: 'Hainaut', born: 1108, traits: ['brave', 'wrathful'], liege: 'lo3', culture: 'french' },
  // Flanders: the good count, and the bastard who wants his place
  { key: 'chf', name: 'Charles', house: 'Flandre', born: 1083, epithet: 'le Bon', traits: ['pious', 'honest', 'calm'], skills: sk(9, 11, 12, 5), liege: 'lo6', culture: 'flemish', prestige: 450, gold: 200 },
  { key: 'wyp', name: 'Guillaume', house: 'Flandre', born: 1090, epithet: "d'Ypres", traits: ['ambitious', 'brave', 'deceitful'], skills: sk(13, 6, 6, 9), liege: 'chf', culture: 'flemish', bastard: true },
  { key: 'rv1', name: 'Raoul', house: 'Vermandois', born: 1085, traits: ['ambitious', 'brave', 'greedy'], skills: sk(11, 9, 8, 7), liege: 'lo6', culture: 'french', prestige: 250 },
  // Portugal: a countess, her Galician lover, and a son who means to rule
  { key: 'a6', name: 'Alfonso', house: 'Jiménez', born: 1040, epithet: 'el Bravo', dead: 1109 },
  { key: 'hbp', name: 'Henri', house: 'Portugal', born: 1066, epithet: 'de Bourgogne', dead: 1112 },
  { key: 'ter', name: 'Teresa', house: 'Jiménez', sex: 'F', born: 1080, father: 'a6', traits: ['ambitious', 'proud', 'deceitful'], skills: sk(5, 10, 8, 10), liege: 'urr', culture: 'galician', prestige: 300, gold: 100, bastard: true },
  { key: 'afh', name: 'Afonso', house: 'Portugal', born: 1109, epithet: 'Henriques', father: 'hbp', mother: 'ter', traits: ['ambitious', 'brave', 'proud'], skills: sk(10, 7, 7, 6), liege: 'ter', culture: 'galician' },
  { key: 'pfr', name: 'Pedro', house: 'Traba', born: 1070, epithet: 'Fróilaz', traits: ['ambitious', 'calm'], skills: sk(9, 11, 9, 10), liege: 'urr', culture: 'galician', prestige: 250 },
  { key: 'fpt', name: 'Fernando', house: 'Traba', born: 1090, epithet: 'Pérez', father: 'pfr', traits: ['ambitious', 'deceitful'], skills: sk(9, 10, 8, 9), liege: 'ter', culture: 'galician' },
  // the Almoravid frontier
  { key: 'wal', name: 'Yahya', house: 'Banu Ghaniya', born: 1090, traits: ['brave', 'pious', 'ambitious'], skills: sk(13, 8, 9, 7), culture: 'andalusi', prestige: 400, gold: 150 },
  { key: 'shd', name: 'Sulayman', house: 'Banu Hud', born: 1095, traits: ['deceitful', 'ambitious'], liege: 'wal', culture: 'andalusi' },
  { key: 'alm', name: 'Ali', house: 'Lamtuna', born: 1088, traits: ['brave', 'wrathful'], liege: 'wal', culture: 'andalusi' },
  { key: 'tsh', name: 'Tashfin', house: 'Lamtuna', born: 1106, traits: ['brave', 'ambitious'], skills: sk(12, 8, 8, 6), liege: 'wal', culture: 'andalusi' },
  { key: 'umr', name: 'Umar', house: 'Massufa', born: 1080, traits: ['greedy', 'calm'], liege: 'wal', culture: 'andalusi' },
  { key: 'wzr', name: 'Sidray', house: 'Banu Wazir', born: 1090, traits: ['ambitious', 'deceitful'], liege: 'wal', culture: 'andalusi' },
  { key: 'tah', name: 'Ahmad', house: 'Banu Tahir', born: 1085, traits: ['content', 'pious'], liege: 'wal', culture: 'andalusi' },
  // the Kingdom of Italy: an emperor across the Alps, and the cities and marquises who rule in his name
  { key: 'ovn', name: 'Oberto', house: 'Vintimille', born: 1085, traits: ['greedy', 'brave'], liege: 'rb3', culture: 'toulousain' },
  { key: 'rnm', name: 'Ranieri', house: 'Aleramici', born: 1084, traits: ['ambitious', 'pious'], skills: sk(9, 9, 8, 7), liege: 'lo3', culture: 'lombard' },
  { key: 'emb', name: 'Guglielmo', house: 'Embriaco', born: 1088, traits: ['greedy', 'ambitious', 'brave'], skills: sk(10, 10, 12, 9), liege: 'lo3', culture: 'lombard', gold: 300 },
  { key: 'vis', name: 'Guido', house: 'Visconti', born: 1085, traits: ['proud', 'ambitious'], liege: 'lo3', culture: 'lombard', gold: 250 },
  { key: 'sbf', name: 'Bonifacio', house: 'Sanbonifacio', born: 1080, traits: ['brave', 'calm'], liege: 'lo3', culture: 'lombard' },
  { key: 'fol', name: 'Folco', house: 'Este', born: 1070, traits: ['ambitious', 'deceitful'], skills: sk(8, 10, 9, 10), liege: 'lo3', culture: 'lombard' },
  { key: 'dog', name: 'Domenico', house: 'Michiel', born: 1075, epithet: 'il Doge', traits: ['brave', 'ambitious', 'pious'], skills: sk(12, 11, 13, 8), culture: 'venetian', gold: 600, prestige: 500 },
  { key: 'cnt', name: 'Konrad', house: 'Scheyern', born: 1085, traits: ['content', 'honest'], skills: sk(8, 9, 9, 6), liege: 'lo3', culture: 'german', prestige: 300 },
  { key: 'gui', name: 'Guido', house: 'Guidi', born: 1100, epithet: 'Guerra', traits: ['brave', 'ambitious'], liege: 'cnt', culture: 'tuscan' },
  { key: 'pis', name: 'Ugolino', house: 'Gherardesca', born: 1085, traits: ['greedy', 'proud'], liege: 'lo3', culture: 'tuscan', gold: 300 },
  { key: 'ald', name: 'Ildebrandino', house: 'Aldobrandeschi', born: 1078, traits: ['proud', 'vengeful'], liege: 'cnt', culture: 'tuscan' },
  { key: 'wrn', name: 'Guarnieri', house: 'Ancona', born: 1080, traits: ['brave', 'greedy'], liege: 'lo3', culture: 'german' },
  // Rome: the Frangipani hold the city and the papacy's ear; the counts of Tusculum hold the hills
  { key: 'lfr', name: 'Leone', house: 'Frangipane', born: 1075, traits: ['ambitious', 'deceitful', 'wrathful'], skills: sk(9, 10, 9, 13), culture: 'roman', gold: 300, prestige: 300 },
  // the Church: Pope Honorius, made by the Frangipani; the Pierleoni, converted Jewish bankers, and their cardinal son
  { key: 'hon', name: 'Lamberto', house: 'Scannabecchi', born: 1060, epithet: 'Honorius II', traits: ['calm', 'deceitful'], skills: sk(5, 13, 10, 11), culture: 'lombard', gold: 300, prestige: 800, cleric: true },
  { key: 'pl1', name: 'Pietro', house: 'Pierleoni', born: 1060, epithet: 'Leonis', traits: ['greedy', 'ambitious'], skills: sk(5, 12, 15, 10), culture: 'roman', gold: 700, prestige: 250, liege: 'lfr' },
  { key: 'ppl', name: 'Pietro', house: 'Pierleoni', born: 1090, father: 'pl1', traits: ['ambitious', 'proud'], skills: sk(4, 14, 10, 11), culture: 'roman', liege: 'pl1', cleric: true, prestige: 200 },
  { key: 'gpp', name: 'Gregorio', house: 'Papareschi', born: 1090, traits: ['pious', 'calm'], skills: sk(4, 12, 8, 9), culture: 'roman', liege: 'lfr', cleric: true, prestige: 150 },
  { key: 'tol', name: 'Tolomeo', house: 'Tuscolo', born: 1095, traits: ['proud', 'brave'], culture: 'roman' },
  // the Norman south: the sons of Tancred of Hauteville and their rivals
  { key: 'tcd', name: 'Tancrède', house: 'Hauteville', born: 980, dead: 1041 },
  { key: 'rgu', name: 'Robert', house: 'Hauteville', born: 1015, epithet: 'Guiscard', father: 'tcd', dead: 1085 },
  { key: 'rg1', name: 'Roger', house: 'Hauteville', born: 1031, epithet: 'Bosso', father: 'tcd', dead: 1101 },
  { key: 'rbo', name: 'Roger', house: 'Hauteville', born: 1060, epithet: 'Borsa', father: 'rgu', dead: 1111 },
  { key: 'bo1', name: 'Bohémond', house: 'Hauteville', born: 1054, father: 'rgu', dead: 1111 },
  { key: 'w2a', name: 'Guillaume', house: 'Hauteville', born: 1095, father: 'rbo', traits: ['content', 'pious', 'craven'], skills: sk(6, 8, 7, 5), culture: 'italo-norman', prestige: 500, gold: 200, spouse: 'gai' },
  { key: 'gai', name: 'Gaitelgrima', house: "Sant'Agata", sex: 'F', born: 1098, liege: 'w2a', culture: 'campanian' },
  { key: 'rg2', name: 'Roger', house: 'Hauteville', born: 1095, father: 'rg1', traits: ['ambitious', 'deceitful', 'calm'], skills: sk(10, 13, 14, 12), liege: 'w2a', culture: 'italo-norman', prestige: 600, gold: 500, spouse: 'elv' },
  { key: 'elv', name: 'Elvira', house: 'Jiménez', sex: 'F', born: 1100, father: 'a6', liege: 'rg2', culture: 'castilian' },
  { key: 'rgj', name: 'Roger', house: 'Hauteville', born: 1118, father: 'rg2', mother: 'elv', liege: 'rg2', culture: 'italo-norman' },
  { key: 'tcs', name: 'Tancrède', house: 'Hauteville', born: 1119, father: 'rg2', mother: 'elv', liege: 'rg2', culture: 'italo-norman' },
  { key: 'afc', name: 'Alfonso', house: 'Hauteville', born: 1121, father: 'rg2', mother: 'elv', liege: 'rg2', culture: 'italo-norman' },
  { key: 'bo2', name: 'Bohémond', house: 'Hauteville', born: 1108, father: 'bo1', traits: ['brave', 'proud', 'ambitious'], skills: sk(12, 8, 6, 6), liege: 'w2a', culture: 'italo-norman' },
  { key: 'hdv', name: 'Henri', house: 'Aleramici', born: 1075, epithet: 'del Vasto', traits: ['greedy', 'calm'], liege: 'rg2', culture: 'lombard' },
  { key: 'ham', name: 'Ibrahim', house: 'Banu Hammud', born: 1085, traits: ['calm', 'content'], liege: 'rg2', culture: 'siculo-arab' },
  { key: 'rlo', name: 'Robert', house: 'Loritello', born: 1085, traits: ['ambitious', 'brave', 'deceitful'], liege: 'w2a', culture: 'italo-norman' },
  { key: 'jo2', name: 'Jourdain', house: 'Drengot', born: 1080, traits: ['brave', 'greedy'], skills: sk(11, 8, 8, 7), culture: 'italo-norman', prestige: 350 },
  { key: 'rbc', name: 'Robert', house: 'Drengot', born: 1105, father: 'jo2', traits: ['brave', 'proud'], liege: 'jo2', culture: 'italo-norman' },
  { key: 'se7', name: 'Sergio', house: 'Sergi', born: 1090, traits: ['calm', 'content'], culture: 'campanian', gold: 200 },
  { key: 'gri', name: 'Grimoaldo', house: 'Alferanite', born: 1080, traits: ['ambitious', 'proud', 'vengeful'], culture: 'apulian', prestige: 200 },
  { key: 'pla', name: 'Pedro', house: 'Lara', born: 1080, traits: ['ambitious', 'deceitful', 'brave'], skills: sk(10, 9, 8, 12), liege: 'urr', culture: 'castilian', prestige: 250 },
];

export interface StartHouse { house: string; key: string; blurb: string; difficulty: string }
export const START_HOUSES: StartHouse[] = [
  { house: 'Poitiers', key: 'w9', difficulty: 'Ruler', blurb: 'Duke Guillaume rules all Aquitaine, but holds more land than he can manage. His heir resents him and the Viscount of Châtellerault wants his wife back.' },
  { house: 'Lusignan', key: 'hu7', difficulty: 'Climber', blurb: 'A single castle in Poitou and an endless appetite. The Lusignans have outgrown their lands.' },
  { house: 'Taillefer', key: 'vu2', difficulty: 'Climber', blurb: 'The counts of Angoulême: proud, quarrelsome, and well placed between duke and Limousin.' },
  { house: 'Châtellerault', key: 'am1', difficulty: 'Wronged', blurb: 'Viscount Aimery\'s wife lives openly with the Duke. Revenge, or advantage? His granddaughter may one day be duchess.' },
  { house: 'Béarn', key: 'ga4', difficulty: 'Frontier', blurb: 'Gaston the Crusader holds the Pyrenean frontier with his half-brother in Bigorre.' },
  { house: 'Blois', key: 'th4', difficulty: 'Kingmaker', blurb: 'Thibaut holds Blois, Chartres and Champagne. Nephew of King Henry of England, rival of King Louis, and his younger brother Étienne has ambitions of his own.' },
  { house: 'Barcelona', key: 'rb3', difficulty: 'Prince', blurb: 'Ramon Berenguer rules Barcelona and Girona, owes nominal homage to a distant French king, and watches the childless Battler in Aragon.' },
  { house: 'Aragón', key: 'al1', difficulty: 'Childless king', blurb: 'Alfonso the Battler, king of Aragon and Navarre, has never lost a war, and has no son. His only brother is a monk.' },
  { house: 'Normandie', key: 'he1', difficulty: 'Succession', blurb: 'Henry Beauclerc is King of England and, for Normandy alone, the man of the French king he beat at Brémule. His only legitimate heir is his daughter the Empress; his nephew Étienne is charming, and the barons are listening.' },
  { house: 'Dunkeld', key: 'dv1', difficulty: 'Two crowns', blurb: 'David, King of Scots, was raised at Henry\'s court and is his man for Huntingdon. The mormaers find him too French, and Óengus of Moray thinks the throne is his.' },
  { house: 'Ivrea', key: 'a7', difficulty: 'Heir', blurb: 'Alfonso, twenty, holds Toledo while his mother Queen Urraca rules León and Castile with her lover at her side. Her former husband, the Battler of Aragon, holds Castilian land.' },
  { house: 'Moray', key: 'oen', difficulty: 'Claimant', blurb: 'Óengus of Moray, grandson of a king, holds the north and owes a usurper nothing but hatred.' },
  { house: 'Hauteville', key: 'rg2', difficulty: 'Upstart', blurb: 'Roger, Count of Sicily, rules a rich island of Greeks, Arabs and Normans, and is the man of his feeble, childless cousin the Duke of Apulia. All of Guiscard\'s inheritance could be his.' },
  { house: 'Michiel', key: 'dog', difficulty: 'Merchant', blurb: 'Doge Domenico Michiel is home from taking Tyre. Venice is rich, answers to no king, and has no land to spare.' },
  { house: 'Anjou', key: 'fu5', difficulty: 'Rival', blurb: 'Count Foulques rules Anjou and Touraine on Aquitaine\'s northern border, and he wants more.' },
];

export function newGame(seed: number, startKey: string): Game {
  const g: Game = {
    seed: seed || 1, turn: 0, player: 0, playerHouse: 0, chars: {}, counties: [], houses: {}, council: {},
    plots: [], wars: [], truces: [], log: [], nextId: 1, decisions: [], titles: [], acts: [],
  };
  setGame(g);
  rnd(); rnd();
  const H: Record<string, House> = {};
  for (const [n, a, b] of HOUSES) H[n] = addHouse(n, a, b);
  const houseFor = (n: string) => H[n] ?? (H[n] = addHouse(n, hsl(), hsl(true)));
  const K: Record<string, Character> = {};
  for (const p of PEOPLE) {
    const c = makeChar({
      name: p.name, house: houseFor(p.house).id, sex: p.sex ?? 'M', born: p.born, epithet: p.epithet,
      historical: true, gold: p.gold ?? ri(15, 40), prestige: p.prestige ?? ri(50, 200), culture: p.culture ?? HOUSE_CULTURE[p.house] ?? 'french', bastard: p.bastard, ...(p.cleric ? { cleric: true } : {}),
      ...(p.traits ? { traits: p.traits } : {}), ...(p.skills ? { skills: p.skills } : {}),
    });
    if (p.dead) { c.alive = false; c.died = p.dead; noteDeath(); }
    K[p.key] = c;
  }
  for (const p of PEOPLE) {
    const c = K[p.key];
    if (p.father) { c.father = K[p.father].id; K[p.father].children.push(c.id); }
    if (p.mother) { c.mother = K[p.mother].id; K[p.mother].children.push(c.id); }
    if (p.spouse) { c.spouse = K[p.spouse].id; K[p.spouse].spouse = c.id; }
    if (p.liege) c.liege = K[p.liege].id;
  }
  for (const s of COUNTIES) {
    const k: County = {
      id: newId(), name: s.name, seat: s.seat, lon: s.lon, lat: s.lat, holder: K[s.holder].id,
      coastal: !!s.coastal, devastation: 0, culture: s.culture ?? SEAT_CULTURE[s.seat] ?? 'french',
      holdings: { town: s.h[0], castle: s.h[1], abbey: s.h[2], port: s.h[3] } as Record<HoldingKind, number>,
    };
    g.counties.push(k);
  }
  // lordships: castles and towns inside a map county, held in their own right
  for (const [ls, parent] of Object.entries(WITHIN)) {
    const k = g.counties.find(x => x.seat === ls)!; const P = g.counties.find(x => x.seat === parent)!;
    k.within = P.id;
    const h = k.holdings; h.town = Math.min(h.town, 1); h.castle = Math.max(1, Math.min(h.castle, 2)); h.abbey = Math.min(h.abbey, 1); h.port = Math.min(h.port, 1);
  }
  // titles above counties
  const kid = (seat: string) => g.counties.find(k => k.seat === seat)!.id;
  const mk = (name: string, short: string, tier: 3 | 4, holder: string, seat: string, dj: string[], color: string) =>
    g.titles.push({ id: newId(), name, short, tier, holder: K[holder].id, seat: kid(seat), dejure: dj.map(kid), created: -400, color });
  const IBERIA = ['Pamplona', 'Jaca', 'Huesca', 'Zaragoza', 'Tudela', 'Urgell', 'Barcelona', 'Girona'];
  const WALES = ['Bangor', 'Mathrafal', 'Dinefwr'];
  const PORTUGAL = ['Guimarães', 'Coimbra'];
  const ANDALUS = ['Lleida', 'Tortosa', 'Valencia', 'Murcia', 'Almería', 'Granada', 'Córdoba', 'Calatrava', 'Seville', 'Silves', 'Lisbon', 'Badajoz'];
  const ITALY = ['Pavia', 'Milan', 'Turin', 'Casale', 'Genoa', 'Verona', 'Este', 'Canossa', 'Modigliana', 'Florence', 'Pisa', 'Lucca', 'Grosseto', 'Ancona', 'Spoleto'];
  const SOUTH = ['Rome', 'Tusculum', 'Venice', 'Chieti', 'Capua', 'Naples', 'Salerno', 'Melfi', 'Bari', 'Taranto', 'Otranto', 'Cosenza', 'Palermo', 'Messina', 'Syracuse', 'Paternò', 'Agrigento'];
  const GERMANY = ['Aachen', 'Strasbourg', 'Nancy', 'Leuven', 'Mons'];
  const ARLES = ['Besançon', 'Dole', 'Arles', 'Avignon', 'Nice', 'Grenoble', 'Lyon', 'Chambéry'];
  const ENGLAND = ['Cardiff', 'Pembroke', 'London', 'Winchester', 'Canterbury', 'Lewes', 'Wallingford', 'Gloucester', 'Exeter', 'Huntingdon', 'Lincoln', 'Chester', 'York', 'Carlisle', 'Bamburgh'];
  const SCOTLAND = ['Edinburgh', 'Roxburgh', 'Glasgow', 'Dunfermline', 'Perth', 'Aberdeen', 'Elgin', 'Kirkcudbright', 'Lochmaben'];
  const CASTILE = ['León', 'Burgos', 'Lara', 'Valladolid', 'Segovia', 'Toledo', 'Soria', 'Santiago', ...PORTUGAL];
  const EMPIRE = ['Besançon', 'Dole'];
  const notFrance = new Set([...IBERIA, ...ENGLAND, ...SCOTLAND, ...CASTILE, ...EMPIRE, ...WALES, ...ANDALUS, ...GERMANY, ...ARLES, ...ITALY, ...SOUTH, 'Nájera']);
  mk('Kingdom of France', 'France', 4, 'lo6', 'Paris', g.counties.map(k => k.seat).filter(x => !notFrance.has(x)), '#1f3f8f');
  mk('Kingdom of England', 'England', 4, 'he1', 'London', ENGLAND, '#9e1b22');
  g.titles[g.titles.length - 1].historic = WALES.map(kid);   // the English crown claims overlordship of the Welsh princes
  mk('Kingdom of Scotland', 'Scotland', 4, 'dv1', 'Edinburgh', SCOTLAND, '#2a4a8a');
  g.titles[g.titles.length - 1].historic = [kid('Carlisle'), kid('Bamburgh')];
  mk('Kingdom of León and Castile', 'Castile', 4, 'urr', 'Burgos', CASTILE, '#7a1a3a');
  g.titles[g.titles.length - 1].historic = [kid('Nájera'), kid('Valencia')];   // and the Cid's Valencia
  mk('Kingdom of Arles', 'Arles', 4, 'lo3', 'Arles', ARLES, '#3a3a3a');
  mk('Kingdom of Germany', 'Germany', 4, 'lo3', 'Aachen', GERMANY, '#1a1a1a');
  mk('Kingdom of Gwynedd', 'Gwynedd', 4, 'gac', 'Bangor', ['Bangor'], '#2a7a2a');
  mk('Principality of Powys', 'Powys', 3, 'mab', 'Mathrafal', ['Mathrafal'], '#b02a2a');
  g.titles[g.titles.length - 1].rank = ['Prince', 'Princess'];
  mk('Principality of Deheubarth', 'Deheubarth', 3, 'gar', 'Dinefwr', ['Dinefwr'], '#c4a02a');
  g.titles[g.titles.length - 1].rank = ['Prince', 'Princess']; g.titles[g.titles.length - 1].historic = [kid('Pembroke')];
  mk('County of Portugal', 'Portugal', 3, 'ter', 'Guimarães', PORTUGAL, '#2a5a9a');
  g.titles[g.titles.length - 1].rank = ['Count', 'Countess']; g.titles[g.titles.length - 1].historic = [kid('Lisbon')];
  mk('Almoravid Emirate in al-Andalus', 'al-Andalus', 4, 'wal', 'Valencia', ANDALUS, '#1a6a5a');
  g.titles[g.titles.length - 1].rank = ['Emir', 'Emira'];
  mk('County of Flanders', 'Flanders', 3, 'chf', 'Bruges', ['Bruges', 'Saint-Omer'], '#e8c33a');
  g.titles[g.titles.length - 1].rank = ['Count', 'Countess'];
  mk('County of Provence', 'Provence', 3, 'rb3', 'Arles', ['Arles', 'Avignon', 'Nice'], '#f0c419');
  g.titles[g.titles.length - 1].rank = ['Count', 'Countess'];
  g.titles[g.titles.length - 1].heldOf = g.titles.find(t => t.short === 'Arles')!.id;
  mk('County of Burgundy', 'Franche-Comté', 3, 'rn3', 'Besançon', EMPIRE, '#2a4a8a');
  g.titles[g.titles.length - 1].rank = ['Count', 'Countess'];
  g.titles[g.titles.length - 1].heldOf = g.titles.find(t => t.short === 'Arles')!.id;
  mk('Earldom of Huntingdon', 'Huntingdon', 3, 'dv1', 'Huntingdon', ['Huntingdon'], '#c49a2a');
  g.titles[g.titles.length - 1].rank = ['Earl', 'Countess'];
  g.titles[g.titles.length - 1].heldOf = g.titles.find(t => t.short === 'England')!.id;
  mk('Kingdom of Aragon', 'Aragon', 4, 'al1', 'Zaragoza', ['Zaragoza', 'Huesca', 'Jaca'], '#e3b51e');
  g.titles[g.titles.length - 1].historic = [kid('Lleida')];
  mk('Kingdom of Navarre', 'Navarre', 4, 'al1', 'Pamplona', ['Pamplona', 'Tudela', 'Nájera'], '#9b1c2c');
  mk('Duchy of Normandy', 'Normandy', 3, 'he1', 'Rouen', ['Rouen', 'Évreux', 'Gisors'], '#b3121f');
  // Henry is a king in England, but for Normandy he is the French king's man
  g.titles[g.titles.length - 1].heldOf = g.titles.find(t => t.short === 'France')!.id;
  mk('Duchy of Burgundy', 'Burgundy', 3, 'hu2', 'Dijon', ['Dijon', 'Nevers', 'Auxerre', 'Autun', 'Chalon', 'Mâcon'], '#1f4f9a');
  mk('County of Barcelona', 'Barcelona', 3, 'rb3', 'Barcelona', ['Barcelona', 'Girona', 'Urgell', 'Perpignan'], '#f0c419');
  g.titles[g.titles.length - 1].rank = ['Count', 'Countess']; g.titles[g.titles.length - 1].historic = [kid('Tortosa')];
  mk('Duchy of Aquitaine', 'Aquitaine', 3, 'w9', 'Poitiers', ['Poitiers', 'Lusignan', 'Thouars', 'Châtellerault', 'La Rochelle', 'Saintes', 'Angoulême', 'Limoges', 'Le Dorat', 'Périgueux', 'Clermont'], '#c8a02a');
  mk('Duchy of Gascony', 'Gascony', 3, 'w9', 'Bordeaux', ['Bordeaux', 'Bazas', 'Agen', 'Auch', 'Morlaàs', 'Tarbes', 'Dax', 'Bayonne'], '#b2242a');
  // Italy
  mk('Kingdom of Italy', 'Italy', 4, 'lo3', 'Pavia', ITALY, '#4a7a3a');
  const italy = g.titles[g.titles.length - 1].id;
  const style = (r: [string, string], heldOf?: number) => { const t = g.titles[g.titles.length - 1]; t.rank = r; if (heldOf !== undefined) t.heldOf = heldOf; };
  mk('March of Tuscany', 'Tuscany', 3, 'cnt', 'Lucca', ['Lucca', 'Pisa', 'Florence', 'Grosseto', 'Canossa', 'Modigliana'], '#a04a6a'); style(['Margrave', 'Margravine'], italy);
  mk('March of Montferrat', 'Montferrat', 3, 'rnm', 'Casale', ['Casale'], '#c0303a'); style(['Marquis', 'Marchioness'], italy);
  mk('Republic of Venice', 'Venice', 3, 'dog', 'Venice', ['Venice'], '#b0242a'); style(['Doge', 'Dogaressa']);
  mk('Duchy of Apulia and Calabria', 'Apulia', 3, 'w2a', 'Salerno', ['Salerno', 'Melfi', 'Bari', 'Taranto', 'Otranto', 'Cosenza', 'Chieti'], '#2a5aa8');
  mk('County of Sicily', 'Sicily', 3, 'rg2', 'Palermo', ['Palermo', 'Messina', 'Syracuse', 'Paternò', 'Agrigento'], '#d8a02a'); style(['Count', 'Countess']);
  mk('Principality of Capua', 'Capua', 3, 'jo2', 'Capua', ['Capua'], '#5a2a6a'); style(['Prince', 'Princess']);
  mk('Duchy of Naples', 'Naples', 3, 'se7', 'Naples', ['Naples'], '#3a8a9a');
  mk('Duchy of Brittany', 'Brittany', 3, 'co3', 'Nantes', ['Nantes', 'Rennes', 'Quimper', 'Saint-Pol', 'Fougères', 'Vannes'], '#dddddd');

  // populate: spouses, children and household knights for landed lords without them
  for (const c of Object.values(g.chars)) {
    if (!c.alive || !g.counties.some(k => k.holder === c.id)) continue;
    const a = 1125 - c.born;
    if (c.spouse === undefined && a > 22 && chance(0.8) && c.id !== K.am1.id && c.id !== K.w9.id) {
      const w = makeChar({ name: pickName(c.culture, 'F'), house: houseFor(lesserHouse(c.culture)).id, sex: 'F', born: c.born + ri(3, 14), liege: c.id, culture: c.culture });
      c.spouse = w.id; w.spouse = c.id;
      if (!c.children.length) {
        const n = ri(1, 4);
        for (let i = 0; i < n; i++) {
          const b = Math.min(1124, w.born + ri(17, 34));
          if (b > 1124) continue;
          const sex: Sex = chance(0.55) ? 'M' : 'F';
          const ch = makeChar({ name: sex === 'M' ? (i === 0 && chance(.5) ? c.name : pickName(c.culture, 'M')) : pickName(c.culture, 'F'), house: c.house, sex, born: b, father: c.id, mother: w.id, liege: c.id, traits: randomTraits(3, [...c.traits, ...w.traits]) });
          c.children.push(ch.id); w.children.push(ch.id);
        }
      }
    }
    // household knights for bigger lords
    const knights = g.counties.filter(k => k.holder === c.id).length >= 2 ? 2 : chance(0.4) ? 1 : 0;
    for (let i = 0; i < knights; i++) {
      makeChar({ name: pickName(c.culture, 'M'), house: houseFor(lesserHouse(c.culture)).id, sex: 'M', born: ri(1085, 1105), liege: c.id, skills: randSkills(7) });
    }
  }
  // the families of each county: gentry who belong to the land, at the court of whoever holds it
  for (const k of g.counties) {
    if (k.within !== undefined) continue;
    const name = NATIVE[k.seat]; if (!name) continue;
    const lord = C(k.holder); const cul = k.culture;
    const hh = houseFor(name);
    const head = makeChar({ name: pickName(cul, 'M'), house: hh.id, sex: 'M', born: ri(1072, 1098), liege: lord.id, culture: cul, native: k.id, skills: randSkills(8) });
    if (chance(0.75)) {
      const w = makeChar({ name: pickName(cul, 'F'), house: houseFor(lesserHouse(cul)).id, sex: 'F', born: head.born + ri(2, 12), liege: lord.id, culture: cul, native: k.id });
      head.spouse = w.id; w.spouse = head.id;
      for (let i = ri(0, 2); i > 0; i--) {
        const b = w.born + ri(18, 32); if (b > 1124) continue;
        const sex: Sex = chance(0.5) ? 'M' : 'F';
        const ch = makeChar({ name: pickName(cul, sex), house: hh.id, sex, born: b, father: head.id, mother: w.id, liege: lord.id, culture: cul, native: k.id, traits: randomTraits(3, [...head.traits, ...w.traits]) });
        head.children.push(ch.id); w.children.push(ch.id);
      }
    }
  }
  // seeded grudges & bonds from history
  remember(K.am1.id, { about: K.w9.id, text: 'Took my wife Dangereuse as his mistress', value: -70, fade: 0, tag: 'wife' });
  remember(K.fr2.id, { about: K.lo3.id, text: 'Took the crown that should have been ours', value: -55, fade: 0 });
  remember(K.kr3.id, { about: K.lo3.id, text: 'Took the crown that should have been ours', value: -45, fade: 0 });
  remember(K.ter.id, { about: K.fpt.id, text: 'Lover', value: 50, fade: 0 });
  remember(K.fpt.id, { about: K.ter.id, text: 'Lover', value: 45, fade: 0 });
  remember(K.afh.id, { about: K.fpt.id, text: 'A Galician rules my mother and my land', value: -50, fade: 0 });
  remember(K.afh.id, { about: K.ter.id, text: 'Keeps Portugal from me', value: -25, fade: 0 });
  remember(K.gar.id, { about: K.he1.id, text: 'His Normans hold my father\'s lands', value: -40, fade: 0 });
  remember(K.wyp.id, { about: K.chf.id, text: 'Stands between me and Flanders', value: -15, fade: 0, secret: true });
  remember(K.wal.id, { about: K.al1.id, text: 'Took Zaragoza from the faithful', value: -60, fade: 0 });
  remember(K.al1.id, { about: K.wal.id, text: 'Holds Christian lands', value: -40, fade: 0 });
  K.afh.claims.push(...g.counties.filter(k => ['Guimarães', 'Coimbra'].includes(k.seat)).map(k => k.id));
  K.wyp.claims.push(g.counties.find(k => k.seat === 'Bruges')!.id);
  remember(K.w10.id, { about: K.w9.id, text: 'Flaunts his mistress at court', value: -30, fade: 60 });
  remember(K.aen.id, { about: K.w9.id, text: 'Shamed my father', value: -20, fade: 60 });
  remember(K.dan.id, { about: K.w9.id, text: 'Lover', value: 50, fade: 0 });
  remember(K.w9.id, { about: K.dan.id, text: 'Lover', value: 50, fade: 0 });
  remember(K.hu7.id, { about: K.w9.id, text: 'Withheld Couhé from Lusignan', value: -25, fade: 40 });
  remember(K.vu2.id, { about: K.ad3.id, text: 'Old border feud over the Limousin', value: -30, fade: 0 });
  remember(K.ad3.id, { about: K.vu2.id, text: 'Old border feud over the Angoumois', value: -30, fade: 0 });
  remember(K.ga4.id, { about: K.w9.id, text: 'Fought together on crusade', value: 25, fade: 0 });
  remember(K.fu5.id, { about: K.w9.id, text: 'Covets the Loudunais border', value: -15, fade: 40 });
  remember(K.w9.id, { about: K.aj.id, text: 'Claims Toulouse through his late wife', value: -20, fade: 0 });
  remember(K.aj.id, { about: K.w9.id, text: 'Occupied Toulouse in my youth', value: -35, fade: 0 });
  K.w9.claims.push(g.counties.find(k => k.seat === 'Toulouse')!.id);
  K.hu7.claims.push(g.counties.find(k => k.seat === 'Saintes')!.id);
  K.fu5.claims.push(g.counties.find(k => k.seat === 'Thouars')!.id);
  remember(K.he1.id, { about: K.lo6.id, text: 'Beaten at Brémule, yet he still schemes', value: -30, fade: 0 });
  remember(K.lo6.id, { about: K.he1.id, text: 'Routed my knights at Brémule', value: -35, fade: 0 });
  remember(K.amm.id, { about: K.he1.id, text: 'Crushed our revolt of 1124', value: -45, fade: 0 });
  remember(K.he1.id, { about: K.amm.id, text: 'Rebelled against me in 1124', value: -35, fade: 0 });
  remember(K.th4.id, { about: K.lo6.id, text: 'Old wars over Le Puiset', value: -20, fade: 60 });
  remember(K.amm.id, { about: K.fu5.id, text: 'My sister Bertrade\'s son', value: 25, fade: 0 });
  remember(K.fu5.id, { about: K.amm.id, text: 'My mother\'s brother', value: 25, fade: 0 });
  remember(K.al1.id, { about: K.ga4.id, text: 'Brothers in arms at Zaragoza', value: 35, fade: 0 });
  remember(K.ga4.id, { about: K.al1.id, text: 'Brothers in arms at Zaragoza', value: 35, fade: 0 });
  remember(K.rot.id, { about: K.al1.id, text: 'Granted me Tudela', value: 30, fade: 0 });
  remember(K.al1.id, { about: K.rb3.id, text: 'Rival for Lleida and the Ebro', value: -20, fade: 0 });
  remember(K.rb3.id, { about: K.al1.id, text: 'Rival for Lleida and the Ebro', value: -20, fade: 0 });
  remember(K.ba4.id, { about: K.aj.id, text: 'Toulouse covets Carcassonne', value: -25, fade: 0 });
  remember(K.emp.id, { about: K.ste.id, text: 'Covets my inheritance', value: -15, fade: 0 });
  // the Anglo-Norman world
  K.rc.prisonerOf = K.he1.id; K.clt.claims.push(kid('Rouen'));
  remember(K.clt.id, { about: K.he1.id, text: 'Keeps my father in chains and holds my inheritance', value: -70, fade: 0 });
  remember(K.he1.id, { about: K.clt.id, text: 'Pretender to my duchy', value: -40, fade: 0 });
  remember(K.lo6.id, { about: K.clt.id, text: 'My protégé, rightful duke of Normandy', value: 30, fade: 0 });
  remember(K.rc.id, { about: K.he1.id, text: 'My brother, my gaoler', value: -60, fade: 0 });
  remember(K.bfc.id, { about: K.emp.id, text: 'Sworn to the Empress', value: 30, fade: 0 });
  remember(K.ste.id, { about: K.he1.id, text: 'My uncle and patron', value: 30, fade: 0 });
  remember(K.he1.id, { about: K.ste.id, text: 'My favourite nephew', value: 25, fade: 0 });
  remember(K.rog.id, { about: K.emp.id, text: 'My half-sister, the rightful heir', value: 25, fade: 0 });
  // Scotland
  remember(K.dv1.id, { about: K.he1.id, text: 'Raised me at his court', value: 25, fade: 0 });
  remember(K.he1.id, { about: K.dv1.id, text: 'My wife\'s brother, my man for Huntingdon', value: 20, fade: 0 });
  remember(K.dv1.id, { about: K.emp.id, text: 'My sister\'s daughter', value: 25, fade: 0 });
  remember(K.oen.id, { about: K.dv1.id, text: 'Sits on the throne of my grandfather Lulach\'s line', value: -55, fade: 0 });
  remember(K.dv1.id, { about: K.oen.id, text: 'A rival for my throne', value: -30, fade: 0 });
  remember(K.rbr.id, { about: K.dv1.id, text: 'Old friend from the English court', value: 30, fade: 0 });
  remember(K.fga.id, { about: K.dv1.id, text: 'A Frenchified king', value: -15, fade: 0 });
  K.oen.claims.push(kid('Perth'));
  // Castile
  remember(K.urr.id, { about: K.al1.id, text: 'My cruel husband, now my enemy', value: -60, fade: 0 });
  remember(K.al1.id, { about: K.urr.id, text: 'Faithless wife who fled my bed', value: -50, fade: 0 });
  remember(K.urr.id, { about: K.pla.id, text: 'Secret lover', value: 50, fade: 0, secret: true });
  remember(K.pla.id, { about: K.urr.id, text: 'Secret lover', value: 50, fade: 0, secret: true });
  remember(K.a7.id, { about: K.pla.id, text: 'My mother\'s favourite, who would rule through her', value: -40, fade: 0 });
  remember(K.a7.id, { about: K.al1.id, text: 'Holds Castilian lands that are mine', value: -30, fade: 0 });
  remember(K.a7.id, { about: K.urr.id, text: 'Keeps me from my crown', value: -20, fade: 40 });
  // the County of Burgundy owes the Emperor homage it would rather not give
  remember(K.rn3.id, { about: K.lo3.id, text: 'A Saxon emperor has no business in Burgundy', value: -35, fade: 0 });
  remember(K.a7.id, { about: K.rn3.id, text: 'My cousin of Burgundy', value: 15, fade: 0 });
  // Italy
  remember(K.gri.id, { about: K.w2a.id, text: 'The Normans are no lords of Bari', value: -35, fade: 0 });
  remember(K.w2a.id, { about: K.gri.id, text: 'Holds Bari against his duke', value: -25, fade: 0 });
  remember(K.rg2.id, { about: K.w2a.id, text: 'A feeble duke squanders Guiscard\'s inheritance', value: -15, fade: 0, secret: true });
  remember(K.bo2.id, { about: K.rg2.id, text: 'Covets my father\'s inheritance', value: -20, fade: 0 });
  remember(K.rlo.id, { about: K.w2a.id, text: 'A weak duke over better men', value: -20, fade: 0 });
  remember(K.emb.id, { about: K.pis.id, text: 'Rivals for Corsica and the sea', value: -40, fade: 0 });
  remember(K.pis.id, { about: K.emb.id, text: 'Rivals for Corsica and the sea', value: -40, fade: 0 });
  remember(K.lfr.id, { about: K.tol.id, text: 'The Tusculans are the Empire\'s dogs', value: -30, fade: 0 });
  remember(K.tol.id, { about: K.lfr.id, text: 'The Frangipani rule Rome by fear', value: -30, fade: 0 });
  // the Holy See at 1125
  g.papacy = { pope: K.hon.id, names: { Innocent: 2, Anacletus: 2, Celestine: 2, Lucius: 2, Eugene: 3, Anastasius: 4, Adrian: 4, Alexander: 3, Victor: 4, Gregory: 8, Urban: 3, Clement: 3, Paschal: 3, Callixtus: 3, Gelasius: 3, Honorius: 3 } };
  K.pl1.native = g.counties.find(k => k.seat === 'Rome')!.id;
  remember(K.hon.id, { about: K.lfr.id, text: 'Made me Pope, with swords in the Lateran', value: 40, fade: 0 });
  remember(K.hon.id, { about: K.lo3.id, text: 'The Concordat holds: a dutiful emperor', value: 25, fade: 0 });
  remember(K.hon.id, { about: K.rg2.id, text: 'A greedy Norman who covets Apulia', value: -20, fade: 0 });
  remember(K.hon.id, { about: K.pl1.id, text: 'His son was to be Pope, not I', value: -20, fade: 0 });
  remember(K.pl1.id, { about: K.lfr.id, text: 'Stole the election from my son', value: -40, fade: 0 });
  remember(K.ppl.id, { about: K.hon.id, text: 'Sits on the throne meant for me', value: -30, fade: 0, secret: true });
  remember(K.rg2.id, { about: K.ppl.id, text: 'A cardinal who might be bought', value: 15, fade: 0, secret: true });
  remember(K.vis.id, { about: K.lo3.id, text: 'An emperor has no business in Milan', value: -20, fade: 0 });
  remember(K.hdv.id, { about: K.rg2.id, text: 'My sister Adelaide\'s son', value: 30, fade: 0 });
  remember(K.rg2.id, { about: K.hdv.id, text: 'My mother\'s brother', value: 25, fade: 0 });
  remember(K.rnm.id, { about: K.hdv.id, text: 'Our kinsman in Sicily', value: 20, fade: 0 });
  K.al1.claims.push(g.counties.find(k => k.seat === 'Barcelona')!.id);
  K.aj.claims.push(g.counties.find(k => k.seat === 'Carcassonne')!.id);
  K.he1.claims.push(g.counties.find(k => k.seat === 'Chartres')!.id);
  // councils
  g.council[K.w9.id] = { marshal: K.ray.id, chancellor: K.dan.id };
  g.council[K.lo6.id] = {};
  g.council[K.fu5.id] = { marshal: K.gp.id };

  for (const c of Object.values(g.chars)) if (c.alive) g.houses[c.house].prestige += c.prestige;
  const start = K[startKey] ?? K.w9;
  g.player = start.id; g.playerHouse = start.house;
  g.log.push({ t: 0, kind: 'you', mine: true, text: `Spring of the year 1125. ${'[[' + start.id + '|' + start.name + ']]'} is head of the house of ${g.houses[start.house].name}.` });
  return g;
}
function hsl(light = false) {
  const h = ri(0, 359);
  return light ? `hsl(${h} 45% 82%)` : `hsl(${h} 50% 38%)`;
}
export { START_YEAR };
void C;
