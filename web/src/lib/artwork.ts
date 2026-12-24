// Defines the one-bit scene catalogue, scene suggestions and the dither settings for image covers.

/**
 * The nine one-bit still lifes from the design, in the design's 01-09 order. Each is a
 * 180x112 two-colour PNG (ink #0f1730 on paper #f7f8fb) that must only be scaled by whole
 * numbers, so the art stays crisp.
 */
export const sceneArtwork = [
  { id: 'balance', label: 'Balance', description: 'Balance scales in an arched niche' },
  { id: 'hourglass', label: 'Hourglass', description: 'An hourglass on a plinth' },
  { id: 'polyhedron', label: 'Polyhedron', description: 'An irregular polyhedron and a sphere' },
  { id: 'coins', label: 'Coins', description: 'A stack of coins' },
  { id: 'dividers', label: 'Dividers', description: 'A pair of drafting dividers' },
  { id: 'steps', label: 'Steps', description: 'Four stepped blocks with a ball on the tallest' },
  { id: 'books', label: 'Books', description: 'A stack of five books' },
  { id: 'magic-square', label: 'Magic square', description: 'A 4x4 magic square on an easel' },
  { id: 'bank', label: 'Bank', description: 'A classical bank facade with columns' },
] as const;
export type Scene = (typeof sceneArtwork)[number];
export type SceneId = Scene['id'];
export const sceneIds = sceneArtwork.map((scene) => scene.id) as [SceneId, ...SceneId[]];
/** Natural size of every scene bitmap and of the card dither grid. */
export const SCENE_WIDTH = 180;
export const SCENE_HEIGHT = 112;
/** The shared one-bit note banner, for notes without a cover. */
export const noteBanner = {
  src: '/images/working-papers/note-banner.png',
  width: 720,
  height: 180,
};

export const sceneImage = (id: SceneId) => `/images/working-papers/scenes/${id}.png`;
/** A wide drawing of the same scene for the note band: scripts/generate-note-banners.mjs. */
export const sceneBanner = (id: SceneId) => `/images/working-papers/note-banners/${id}.png`;
export const sceneFor = (id: string | undefined) => sceneArtwork.find((scene) => scene.id === id);

// Keywords are checked in this order, so "Bank capital allocation" suggests the bank. Short
// tokens start at a word boundary, so "Calendar", "Chemicals" and "Livestock" do not match.
const sceneKeywords: [RegExp, SceneId][] = [
  [/\b(?:bank|credit|lend|deposit)/, 'bank'],
  [/capital allocation|dividend|buyback|payout/, 'magic-square'],
  [/sector|industry|retail|inventory/, 'books'],
  [/\b(?:personal|loans?\b|household|emis?\b|amorti[sz])/, 'steps'],
  [/corporate|working capital|treasury|cash conversion/, 'coins'],
  [/valuation|dcf|multiple|discount/, 'polyhedron'],
  [/account|audit|cash.?flow|statement/, 'hourglass'],
  [/\b(?:equit|stock|share|margin|moat)/, 'balance'],
];

/**
 * Suggests a scene from a note's free-text category, else rotates through the catalogue by
 * note number (1 → balance … 9 → bank, 10 → balance). It is only a default: a saved scene wins.
 */
export function suggestedScene(category: string, number: number): Scene {
  const text = category.toLowerCase();
  const match = sceneKeywords.find(([pattern]) => pattern.test(text));
  if (match) return sceneFor(match[1])!;
  const position = Number.isFinite(number) ? Math.max(1, Math.floor(number)) : 1;
  return sceneArtwork[(position - 1) % sceneArtwork.length];
}

/**
 * A single saved record does not know its automatic notebook position, so legacy covers on
 * notes without a saved number rotate by a stable hash of the note id instead.
 */
export function stableNoteNumber(id: string) {
  let hash = 2166136261;
  for (const character of id) hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619) >>> 0;
  return (hash % sceneArtwork.length) + 1;
}

/** Editable one-bit dither for image covers; brightness and contrast are percentages. */
export const ditherDefaults = { enabled: false, brightness: 0, contrast: 0 } as const;
export const DITHER_RANGE = { min: -100, max: 100, step: 5 } as const;
/** Grid sizes in dither dots. Cards match the scenes; the band matches the note banner. */
export const ditherGrids = {
  card: { width: SCENE_WIDTH, height: SCENE_HEIGHT },
  band: { width: noteBanner.width, height: noteBanner.height },
} as const;
export type ArtSurface = keyof typeof ditherGrids;
