export type ObjectiveType = 'kill' | 'collect' | 'reach';

export interface QuestObjective {
  type: ObjectiveType;
  /** kill: enemyId, collect: itemId, reach: islandId */
  target: string;
  count: number;
  label: string;
}

export interface QuestReward {
  xp: number;
  gold: number;
  pearls?: number;
  items?: { itemId: string; qty: number }[];
}

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  giver: string;
  objectives: QuestObjective[];
  rewards: QuestReward;
  requires: { quests?: string[]; level?: number };
  dialogOffer: string;
  dialogProgress: string;
  dialogDone: string;
}

export const QUESTS: QuestDef[] = [
  {
    id: 'q_rough_start',
    title: 'Ein holpriger Start',
    description: 'Golemlinge machen den Strand von Morgenriff unsicher. Besiege 5 von ihnen.',
    giver: 'mira',
    objectives: [{ type: 'kill', target: 'golemling', count: 5, label: 'Golemlinge besiegt' }],
    rewards: { xp: 150, gold: 100, items: [{ itemId: 'potion_small', qty: 3 }] },
    requires: {},
    dialogOffer: 'Ah, ein neues Gesicht! Seit die Kristalle leuchten, wandern Golemlinge über unseren Strand. Kannst du fünf von ihnen erledigen?',
    dialogProgress: 'Die Golemlinge lagern westlich und nördlich vom Dorf. Pass auf ihre Schläge auf – sie holen sichtbar aus.',
    dialogDone: 'Großartig! So jemanden wie dich hat Morgenriff gebraucht.',
  },
  {
    id: 'q_crystal_shards',
    title: 'Glimmende Splitter',
    description: 'Mira möchte wissen, woher das Leuchten kommt. Bring ihr 6 Kristallsplitter.',
    giver: 'mira',
    objectives: [{ type: 'collect', target: 'crystal_shard', count: 6, label: 'Kristallsplitter' }],
    rewards: { xp: 250, gold: 150 },
    requires: { quests: ['q_rough_start'] },
    dialogOffer: 'Diese Splitter ... sie pulsieren wie ein Herzschlag. Bring mir sechs davon, dann finde ich heraus, woher sie kommen.',
    dialogProgress: 'Golemlinge tragen die Splitter in sich. Sammle sie einfach auf, wenn sie fallen.',
    dialogDone: 'Sie stammen alle von derselben Quelle: der Kristallklippe im Südosten.',
  },
  {
    id: 'q_across_reef',
    title: 'Über das Riff',
    description: 'Nimm das Boot am Steg und segle zur Kristallklippe im Südosten.',
    giver: 'mira',
    objectives: [{ type: 'reach', target: 'crystal_cliff', count: 1, label: 'Kristallklippe erreicht' }],
    rewards: { xp: 300, gold: 120 },
    requires: { quests: ['q_crystal_shards'] },
    dialogOffer: 'Am Steg liegt mein altes Boot. Nimm es und segle zur Kristallklippe. Aber sei vorsichtig.',
    dialogProgress: 'Die Kristallklippe liegt im Südosten. Öffne die Karte mit M, wenn du dich verirrst.',
    dialogDone: 'Du bist zurück! Und? Hast du den Koloss gesehen?',
  },
  {
    id: 'q_colossus',
    title: 'Der Kristallkoloss',
    description: 'Besiege Brakka, den Kristallkoloss, im Herzen der Kristallklippe.',
    giver: 'mira',
    objectives: [{ type: 'kill', target: 'crystal_colossus', count: 1, label: 'Brakka besiegt' }],
    rewards: { xp: 800, gold: 500, pearls: 5 },
    requires: { quests: ['q_across_reef'], level: 5 },
    dialogOffer: 'Ein Koloss aus Kristall nährt sich vom Riff. Wenn ihn jemand aufhalten kann, dann du. Empfohlen: Level 7.',
    dialogProgress: 'Achte auf die roten Markierungen am Boden – dort schlägt er zu. Weiche mit C aus!',
    dialogDone: 'Du hast es geschafft! Ganz Morgenriff wird sich an diesen Tag erinnern.',
  },
];

export function getQuest(id: string): QuestDef {
  const q = QUESTS.find((x) => x.id === id);
  if (!q) throw new Error(`Unbekannte Quest: ${id}`);
  return q;
}
