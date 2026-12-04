# History mapping: what in the game comes from what in the record

The game does not script history. It gives characters the kinds of actions
that medieval lords actually took, with the reactions those actions provoked,
and lets the 1125 start play out. This file lists each action type and the
12th–14th century events it was modelled on, so that emergent results can be
checked against the record.

Each action belongs to a **base type** (see `src/actions.ts`, `src/history.ts`).
A base type says who cares about the act and how much: vassals, kin, the pious,
witnesses, the dispossessed. Particular actions scale or override that.

## The reign of Edward II as a test case

Edward II (r. 1307–1327) runs through almost every mechanism below, which is
why it is the test case:

| Event | Year | Game mechanism |
|---|---|---|
| Gaveston's elevation, magnates' fury | 1307–08 | Upstart multiplier: favour heaped on a low-born favourite costs the giver opinion with every great vassal |
| Gaveston exiled at the barons' demand | 1308, 1311 | EXILE, forced through COERCION |
| The Ordinances | 1311 | CONSTRAINT: `ordinances` binds the ruler (no wars, grants or revocations without the magnates) |
| Edward repudiates the Ordinances | 1312, 1322 | `defy_ordinances`, a BETRAYAL; the magnates rise |
| Gaveston executed by Warwick and Lancaster | 1312 | EXECUTION without the king's leave; blood feud with the king |
| Lancaster executed after Boroughbridge | 1322 | EXECUTION of a rebel magnate; kin and the pious remember it |
| Mortimer escapes the Tower | 1323 | ESCAPE |
| Isabella and Mortimer invade | 1326 | Exile restoration war (`War.for`), backed by a host ruler |
| Edward deposed for his son | 1327 | DEPOSITION: needs half the vassals hostile and the heir's consent; the fallen king is kept prisoner |
| Edward III a minor; Mortimer rules | 1327–30 | REGENCY: a guardian holds the child's lands and marriage, skims, can be overthrown |

## Action types and their sources

### EXILE
Banishment from the realm: lands forfeit, the exile lives at a foreign host's
court and remains a claimant who can come back with an army.
*Sources:* Gaveston (1308, 1311); Henry of Bolingbroke (1398); Thomas Becket's
self-exile (1164); the Despensers (1321).

### EXECUTION
Putting a noble or a hostage to death. Kin keep the grudge for generations;
killing kin, a child or a hostage brings excommunication.
*Sources:* Gaveston (1312); Thomas of Lancaster (1322); the Despensers (1326);
Arthur of Brittany (1203, by rumour at John's hand); Henry I's granddaughters,
held as hostages, blinded in reprisal (1119).

### COERCION and CONSTRAINT
Magnates force a ruler to yield by threat of arms, or bind him by ordinances to
the advice of a council. A ruler who repudiates them is an oath-breaker.
*Sources:* Magna Carta (1215) and its repudiation; the Provisions of Oxford
(1258); the Ordinances of 1311.

### DEPOSITION
Unmaking a crowned ruler and setting up the heir. It requires broad hostility
among the magnates and an heir who consents.
*Sources:* Edward II (1327); Richard II (1399); Adolf of Nassau (1298); Sancho II
of Portugal (1245); in this game's start, the Anarchy's claim that Stephen held
Mathilde's throne.

### ANNULMENT
An heirless ruler sets aside his wife. Her lands go with her, and she may marry
his rival.
*Sources:* Louis VII and Eleanor of Aquitaine (1152), after which Aquitaine
passed to Henry of Anjou; Philip II and Ingeborg (1193).

### ESCAPE
Breaking out of captivity.
*Sources:* Mortimer from the Tower (1323); Empress Mathilde across the ice from
Oxford (1142).

### CHURCH
Excommunication for killing kin, children or hostages, or for adultery; penance
to lift it. Pious vassals refuse to march for an excommunicate.
*Sources:* Henry II's penance at Canterbury (1174); Philip I excommunicated over
Bertrade (1094); Raymond VI of Toulouse (1208).

### CALAMITY
Famine and pestilence strike regions. A lord can open the granaries (costly,
loved) or let them starve (hated).
*Sources:* The Great Famine (1315–17); the Black Death (1348–50), here at a low
yearly chance so it can arrive early.

### REGENCY
A child ruler under a guardian: the lord by right of wardship, else the mother,
an uncle or a magnate. Guardians skim revenues, marry the ward into their own
house, and may plot. A rival can seize the guardianship.
*Sources:* William Marshal's regency for Henry III (1216); Blanche of Castile for
Louis IX (1226); Mortimer for Edward III (1327); the sale of wardships under
Henry II and John.

### GUARANTEE
Hostages given as surety for a peace, returned when it expires. A hostage held
by an enemy stops the giver making war on the holder.
*Sources:* William Marshal as a child hostage at Newbury (1152); the hostages of
the Treaty of Falaise (1174).

### The upstart multiplier
Favour shown to someone of low rank or recent arrival costs more with the great
vassals than the same favour shown to one of their own.
*Sources:* Gaveston; the Despensers; Peter des Roches and the Poitevins under
Henry III (1232–34).

### Weak thrones
A throne is weak when it stands empty, when its ruler is a child, a captive or
an exile, holds under a third of its lands, or is wholly foreign to its people.
The strongest lord of the land's own culture (at least two counties, half again
the ruler's strength, holding or bordering its lands) may claim it: acclaimed
if it is empty, by a throne war if someone sits on it. An empty crown that none
of its people can claim passes after two years to whoever rules its seat.
*Sources:* Stephen of Blois seizing the English crown while Mathilde was abroad
(1135); Owain Gwynedd's rise as the strongest Welsh prince (1137); Hugh Capet
acclaimed by the Frankish magnates over the last Carolingian (987); Gwynedd
absorbed by the English crown after 1283.

## Betrothals and marriage blocs

Children are promised young, above all heirs and heiresses, and wed at sixteen.
A marriage moves the bride into her husband's household and creates a marriage
treaty between the houses, which ends when either spouse dies.
*Sources:* Henry the Young King betrothed to Margaret of France as infants
(1158), with the Vexin as dowry; Eleanor of Aquitaine's two marriages.

## Treaty decay

Nothing is eternal. Each treaty loses strength every season, slowly while the
lords who swore it live and quickly once they are dead; a marriage treaty lasts
exactly as long as the marriage. This stops the map locking into two great
blocs, as alliances in the period rarely outlived their makers.
*Sources:* the Angevin–Capetian truces, renewed and broken with each new king;
the Treaty of Le Goulet (1200), dead within two years.

## The map at 1125

The start covers the Angevin, Capetian and Anglo-Norman lands, Brittany, Wales,
the Rhône and Provence (the Kingdom of Arles held by the emperor Lothaire),
the Empire's western edge, Flanders and the Vexin, Christian Iberia including
the County of Portugal, and the Almoravid frontier in al-Andalus. Historic
claims (England over Wales, Aragon over Lleida, Castile over Valencia,
Barcelona over Tortosa) give the AI reasons to fight where the record shows
fighting.

## Italy at 1125

- **The Kingdom of Italy** is Lothaire's in name, held from Pavia. The real
  powers are the cities and marquises:
  - Genoa and Pisa, rivals at sea;
  - Milan;
  - Montferrat;
  - Este and Verona;
  - Conrad's March of Tuscany, the remains of Matilda's lands;
  - Ancona and Spoleto.
- **Venice** is a republic under Doge Domenico Michiel, home from taking Tyre.
- **Rome** belongs to the Frangipani, with the Pierleoni at their court and the
  counts of Tusculum in the hills.
- **The Norman south:**
  - William II of Apulia is weak and childless;
  - his cousin Roger II holds Sicily and Calabria and is next in line in the house
    of Hauteville;
  - Bohemond II holds Taranto;
  - Robert of Loritello holds the Abruzzi;
  - the Drengot princes hold Capua;
  - Grimoaldo holds Bari against the Normans;
  - Naples is still an independent duchy.
- **Sicily** has a Greek and Arab population under Norman lords, with an Arab
  vassal at Agrigento and Arab families at Palermo's court.

Several Italian rulers are not well recorded for 1125. For these the game uses a
stand-in head of a real family: Embriaco at Genoa, Visconti at Milan,
Sanbonifacio at Verona, Gherardesca at Pisa, Aldobrandeschi in the Maremma, the
Wernerids at Ancona, and the Ventimiglia counts at Nice. The communes' consuls
are represented as lords. The same goes for the Almoravid governors of Seville,
Lisbon, Badajoz and Murcia, and for Tashfin at Granada.

## The Papacy

The Pope is a person, not a force of nature. At 1125 he is Honorius II
(Lamberto Scannabecchi), made Pope in 1124 by the swords of Leone Frangipane.
He likes the Frangipani and the Emperor and distrusts Roger of Sicily and the
Pierleoni. Pietro Pierleoni (1060), the converted Jewish banker, is at Rome with
his son Cardinal Pietro, the future Anacletus II, and Cardinal Gregorio
Papareschi, the future Innocent II, is a Frangipani client. Churchmen are
flagged `cleric`. They do not marry, inherit or hold fiefs.

**Elections.** When a Pope dies, each patron puts forward a churchman: the lord
of Rome, the heads of the Frangipani and the Pierleoni, and the Emperor. A
patron uses a cleric of his own house or court if he has one and otherwise
finds one. The weight of each candidate comes from the patron's standing, the
Pierleoni's gold and the gold princes spend on him, plus chance. The player is
asked whether to back a candidate (100 gold). Losing patrons resent the winner.

**Schism.** If the runner-up comes within a fifth of the winner and his patron
is ambitious, proud or deceitful, the faction may set up its own pope, as in
1130. Each ruler then obeys one pope: an AI realm follows its top liege's
opinion, and the player chooses (and can switch). The devout shun only those
excommunicated by the pope they obey, and the other pope reads to them as a
schismatic. The schism ends when either pope dies.

**Levers.** All are paid to the Pope you obey, and each turns on his opinion of
you:
- gifts to Rome (+14, fading);
- an excommunication of an enemy (100 gold; he must favour you by 30 and think
  far less of them; if he refuses, the gold is lost);
- legitimising a bastard (60 gold, favour 10);
- a royal crown for an independent duke of four or more counties (200 gold;
  favour 40 from a Pope, 10 from an antipope, who needs friends). Kings whose
  lands the new kingdom touches resent it;
- an annulment, which now needs the Pope's assent (he refuses if the wife's
  family stands higher with him) and 50 gold.

A Pope who hates you can refuse penance. A Pope overlooks open adultery in his
friends, and may curse a great prince he loathes or a lord of Rome who turns
on him.

In the test runs, a Pierleoni pope often wins the first election and later
crowns Roger, as Anacletus did in 1130. Popes elected after that come from
whoever holds Rome or from the Emperor.

(Fixed alongside this: the adultery excommunication had never fired, because it
looked for a memory text that the game never writes.)
