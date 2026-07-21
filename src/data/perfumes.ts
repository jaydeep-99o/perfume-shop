// Product catalogue for the showcase.
//
// Each perfume drives both the 3D model (its silhouette + colour) and the
// product UI. `shape` params feed the procedural bottle builder in
// `three/Bottle.tsx`, so tweaking these numbers restyles the glass with no
// new assets required.

export type Notes = {
  top: string[];
  heart: string[];
  base: string[];
};

export type BottleShape = {
  /** Max body radius of the flacon. */
  radius: number;
  /** Height of the main body. */
  height: number;
  /** Radius of the neck. */
  neck: number;
  /** How square vs. rounded the shoulders are (0 round → 1 boxy). */
  shoulder: number;
  /** Fill level of the liquid, 0–1 of the body height. */
  fill: number;
  /** Cap style. */
  cap: 'dome' | 'cube' | 'tall' | 'disc';
};

export type Perfume = {
  id: string;
  name: string;
  subtitle: string;
  tagline: string;
  description: string;
  price: number;
  volumeMl: number;
  notes: Notes;
  /** Liquid colour + the glow it casts under bloom. */
  accent: string;
  /** Subtle tint of the glass itself. */
  glass: string;
  /** Metallic cap colour. */
  cap: string;
  shape: BottleShape;
};

export const perfumes: Perfume[] = [
  {
    id: 'noir-velour',
    name: 'Noir Velour',
    subtitle: 'Eau de Parfum',
    tagline: 'Midnight rose, wrapped in smoke.',
    description:
      'A dusky, velvet-soft rose laid over leather and a curl of incense. Noir Velour is the scent of a dim room, a low light, and a secret kept close.',
    price: 220,
    volumeMl: 90,
    notes: {
      top: ['Black Pepper', 'Saffron'],
      heart: ['Turkish Rose', 'Orris'],
      base: ['Leather', 'Incense', 'Amber'],
    },
    accent: '#b8434f',
    glass: '#3a1418',
    cap: '#e7c873',
    shape: { radius: 0.62, height: 1.0, neck: 0.2, shoulder: 0.35, fill: 0.72, cap: 'dome' },
  },
  {
    id: 'lumiere-dor',
    name: "Lumière d'Or",
    subtitle: 'Extrait de Parfum',
    tagline: 'Sunlight you can wear.',
    description:
      'Bergamot and bitter orange struck against warm amber and honey. A radiant, golden trail that lingers like late afternoon light.',
    price: 245,
    volumeMl: 75,
    notes: {
      top: ['Bergamot', 'Bitter Orange'],
      heart: ['Neroli', 'Honey'],
      base: ['Amber', 'Tonka Bean'],
    },
    accent: '#f2b705',
    glass: '#3a2c08',
    cap: '#f0d98a',
    shape: { radius: 0.55, height: 1.15, neck: 0.17, shoulder: 0.2, fill: 0.78, cap: 'tall' },
  },
  {
    id: 'brume-marine',
    name: 'Brume Marine',
    subtitle: 'Eau de Toilette',
    tagline: 'The first breath of the sea.',
    description:
      'Cool, mineral and clean — sea salt and driftwood over a whisper of green fig. Brume Marine is air off the water at dawn.',
    price: 165,
    volumeMl: 100,
    notes: {
      top: ['Sea Salt', 'Bergamot'],
      heart: ['Green Fig', 'Marine Accord'],
      base: ['Driftwood', 'Ambergris'],
    },
    accent: '#3aa6c9',
    glass: '#0e2e38',
    cap: '#cfd8dc',
    shape: { radius: 0.66, height: 0.92, neck: 0.22, shoulder: 0.6, fill: 0.68, cap: 'disc' },
  },
  {
    id: 'jardin-secret',
    name: 'Jardin Secret',
    subtitle: 'Eau de Parfum',
    tagline: 'A garden no one else has found.',
    description:
      'Dewy lily of the valley and crushed green stems over soft musk. Jardin Secret is the cool hush of leaves after rain.',
    price: 190,
    volumeMl: 90,
    notes: {
      top: ['Galbanum', 'Violet Leaf'],
      heart: ['Lily of the Valley', 'Jasmine'],
      base: ['White Musk', 'Vetiver'],
    },
    accent: '#6fae5a',
    glass: '#142c12',
    cap: '#d8e0c0',
    shape: { radius: 0.58, height: 1.05, neck: 0.18, shoulder: 0.3, fill: 0.7, cap: 'dome' },
  },
  {
    id: 'oud-mystique',
    name: 'Oud Mystique',
    subtitle: 'Extrait de Parfum',
    tagline: 'Resin, smoke, and old gold.',
    description:
      'Deep, resinous oud over patchouli and a drop of rose. Oud Mystique is heat and shadow — a scent that arrives before you do.',
    price: 280,
    volumeMl: 75,
    notes: {
      top: ['Cardamom', 'Raspberry'],
      heart: ['Oud', 'Rose'],
      base: ['Patchouli', 'Sandalwood', 'Vanilla'],
    },
    accent: '#a8551f',
    glass: '#2a1606',
    cap: '#e7c873',
    shape: { radius: 0.6, height: 0.98, neck: 0.19, shoulder: 0.75, fill: 0.74, cap: 'cube' },
  },
  {
    id: 'petale-rose',
    name: 'Pétale Rose',
    subtitle: 'Eau de Parfum',
    tagline: 'Soft as the first touch of spring.',
    description:
      'Peony and lychee dusted with powdery iris. Pétale Rose is light, blushing and tender — a scent that smiles.',
    price: 175,
    volumeMl: 90,
    notes: {
      top: ['Lychee', 'Pink Pepper'],
      heart: ['Peony', 'Rose Petals'],
      base: ['Iris', 'White Musk'],
    },
    accent: '#e58fb0',
    glass: '#3a1626',
    cap: '#f3d4df',
    shape: { radius: 0.6, height: 1.02, neck: 0.2, shoulder: 0.25, fill: 0.71, cap: 'dome' },
  },
];

export const getPerfume = (id: string | null) =>
  id ? perfumes.find((p) => p.id === id) ?? null : null;
