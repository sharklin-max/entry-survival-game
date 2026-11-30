// SALT TIDE — tuning, resources, recipes, medals.
// One clear job: every number the game balances on lives here, nowhere else.

const TUNE = {
  tile: 32,               // px per world tile
  worldW: 56,             // tiles
  worldH: 36,             // tiles
  dayLength: 150,         // seconds per full day (dawn 15 / day 60 / dusk 15 / night 60)
  tideLength: 75,         // seconds per tide cycle (low 25 / rising 12 / high 25 / falling 13)
  daysToWin: 7,           // survive to the dawn of day 8
  playerSpeed: 165,       // px per second on land
  waterSpeed: 0.55,       // speed multiplier wading
  gatherRange: 64,        // px: how close a node must be to gather
  attackRange: 74,        // px: spear / fist reach
  fistDamage: 10,
  spearDamage: 26,
  houndDamage: 8,
  houndHp: 40,
  wraithHp: 30,
  wraithWarmthDrain: 16, // warmth per second while a wraith touches you
  hungerDrain: 100 / 300,   // hunger per second (a full belly lasts ~5 min)
  hungerNightMult: 1.4,
  warmthDrainNight: 100 / 240,
  warmthDrainWater: 100 / 90,
  fireWarmthRadius: 170,  // px around a lit campfire that restores warmth
  fireWarmthRate: 22,     // warmth per second near fire
  torchLightRadius: 150,
  lampWardRadius: 170,    // px around a salt lamp that wraiths will not enter
  trapDamage: 30,
  starveHpDrain: 2.5,     // hp per second while hunger or warmth is empty
  leanToHeal: 30,         // hp restored by sleeping a night in a lean-to
  saltPanCooldown: 8,     // seconds between salt harvests at a pan
  rackDryTime: 20,        // seconds for a clam to dry into a ration
  houndNightCount: 3,     // hounds that spawn each night
  wraithHighTideCount: 2, // wraiths that spawn on a high-tide night
};

// The seven things you can carry. Colour is the HUD chip colour.
const RESOURCES = {
  wood:  { name: 'Wood',  color: '#a4713d', glyph: 'W' },
  stone: { name: 'Stone', color: '#9aa0a8', glyph: 'S' },
  reed:  { name: 'Reed',  color: '#7fae4e', glyph: 'R' },
  berry: { name: 'Berry', color: '#c65b7c', glyph: 'B' },
  clam:  { name: 'Clam',  color: '#d8c9a3', glyph: 'C' },
  salt:  { name: 'Salt',  color: '#f2f0e6', glyph: '◊' },
  hide:  { name: 'Hide',  color: '#8a6b4f', glyph: 'H' },
};

// Twelve recipes. kind: 'tool' (held), 'build' (placed on the ground),
// 'food' (eaten on the spot). Buildings are the six 'build' entries.
// The title's numbers come from here: 12 recipes, 6 builds.
const RECIPES = [
  { id: 'torch',      kind: 'tool',  name: 'Torch',       cost: { wood: 2, reed: 1 },
    desc: 'Light + warmth for 60s. Night stops biting.' },
  { id: 'spear',      kind: 'tool',  name: 'Spear',       cost: { wood: 2, stone: 1 },
    desc: 'Attack 26 instead of 10. Hounds learn respect.' },
  { id: 'campfire',   kind: 'build', name: 'Campfire',    cost: { stone: 4, wood: 3 },
    desc: 'Warmth, light, and a place to cook clams.' },
  { id: 'leanto',     kind: 'build', name: 'Lean-to',     cost: { wood: 5, reed: 3 },
    desc: 'Sleep through the night. Wake healed +30.' },
  { id: 'saltpan',    kind: 'build', name: 'Salt Pan',    cost: { stone: 3, wood: 2 },
    desc: 'Evaporate seawater: click it for +1 salt.' },
  { id: 'rack',       kind: 'build', name: 'Drying Rack', cost: { wood: 3, reed: 2 },
    desc: 'Dries a clam into a ration by itself.' },
  { id: 'spiketrap',  kind: 'build', name: 'Spike Trap',  cost: { wood: 3, stone: 2 },
    desc: '30 damage to anything that steps on it.' },
  { id: 'saltlamp',   kind: 'build', name: 'Salt Lamp',   cost: { salt: 2, reed: 1 },
    desc: 'Wraiths will not cross its light.' },
  { id: 'cookedclam', kind: 'food',  name: 'Cooked Clam', cost: { clam: 1 },
    desc: '+35 hunger. Needs a campfire nearby.' },
  { id: 'saltedration', kind: 'food', name: 'Salted Ration', cost: { clam: 1, salt: 1 },
    desc: '+55 hunger, +10 health. The marsh staple.' },
  { id: 'berrymeal',  kind: 'food',  name: 'Berry Meal',  cost: { berry: 3 },
    desc: '+20 hunger. Sweet, fast, gone too soon.' },
  { id: 'bandage',    kind: 'food',  name: 'Moss Bandage', cost: { reed: 2, berry: 1 },
    desc: '+25 health. Reed and berry, pressed tight.' },
];

// Medals: the achievement row. id, name, and the one-line rule that earns it.
const MEDALS = [
  { id: 'first-salt', name: 'First Salt',   rule: 'Gather or evaporate your first salt' },
  { id: 'night-one',  name: 'Night One',    rule: 'Live to see the dawn of day 2' },
  { id: 'builder',    name: 'Three Builds', rule: 'Raise any 3 buildings' },
  { id: 'slayer',     name: 'Hound Slayer', rule: 'Kill a mire hound' },
  { id: 'tide-master',name: 'Tide Master',  rule: 'Stand in high tide at night and live' },
  { id: 'seven-days', name: 'Seven Days',   rule: 'Survive to the dawn of day 8' },
];

// Gathering nodes: what the world grows.
const NODE_DEFS = {
  pine:  { yield: { wood: 3 },  hits: 3, label: 'Pine',      color: '#2e6b34' },
  rock:  { yield: { stone: 2 }, hits: 3, label: 'Boulder',   color: '#8b8f96' },
  reed:  { yield: { reed: 2 },  hits: 2, label: 'Reed bed',  color: '#7fae4e' },
  bush:  { yield: { berry: 2 }, hits: 2, label: 'Berry bush',color: '#c65b7c' },
  clam:  { yield: { clam: 2 },  hits: 1, label: 'Clam bed',  color: '#d8c9a3', tideOnly: true },
  salt:  { yield: { salt: 1 },  hits: 1, label: 'Salt crust',color: '#f2f0e6', tideOnly: true },
};

// Threats.
const ENEMY_DEFS = {
  hound:  { name: 'Mire Hound', hp: TUNE.houndHp, speed: 118, damage: TUNE.houndDamage,
            color: '#5a4632', drop: { hide: 1 }, aggro: 340 },
  wraith: { name: 'Fog Wraith', hp: TUNE.wraithHp, speed: 82, damage: 0,
            color: '#b8c4d4', drop: { salt: 2 }, aggro: 420 },
};
