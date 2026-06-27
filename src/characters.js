// characters.js
// ─────────────────────────────────────────────────────────────────────────────
// Character roster — 2 original fighters with distinct colours, stats, and
// special "Focus Mode" finishing moves unlocked via EEG calm detection.
// ─────────────────────────────────────────────────────────────────────────────

export const CHARACTERS = {
  ember: {
    id: 'ember',
    name: 'EMBER KAI',
    title: 'The Flame Fist',
    color: '#ff6622',
    glowColor: '#ffaa00',
    secondaryColor: '#ff2200',
    bodyColor: 0xaa2200,
    emissiveColor: 0xff8800,
    description: 'A warrior infused with volcanic energy. Strikes hit harder the calmer his mind becomes.',
    stats: { power: 8, speed: 6, defense: 6 },
    finisherName: 'INFERNO COLLAPSE',
    finisherDesc: 'Channels pure focus into a devastating eruption that ends the fight instantly.',
    portrait: '🔥',
  },
  voltrix: {
    id: 'voltrix',
    name: 'VOLTRIX',
    title: 'The Storm Sovereign',
    color: '#00ddff',
    glowColor: '#66ffff',
    secondaryColor: '#0088ff',
    bodyColor: 0x0044aa,
    emissiveColor: 0x00ccff,
    description: 'A being of pure electrical current. When focused, becomes a blur of lightning.',
    stats: { power: 7, speed: 9, defense: 5 },
    finisherName: 'THUNDER ASCENSION',
    finisherDesc: 'Focus channels into a storm of lightning that obliterates the opponent.',
    portrait: '⚡',
  },
};

export const CHAR_LIST = Object.values(CHARACTERS);

export function getCharacter(id) {
  return CHARACTERS[id] || CHARACTERS.ember;
}
