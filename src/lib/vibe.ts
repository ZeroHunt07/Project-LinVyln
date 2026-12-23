export type SongVibe = 'hype' | 'sad' | 'chill' | 'night' | 'love' | 'groovy' | 'default';

const VIBE_RULES: Array<{ vibe: SongVibe; words: RegExp }> = [
  {
    vibe: 'sad',
    words: /\b(sad|cry|crying|lonely|alone|rain|rainy|heartbreak|broken|tears?|miss you|gone|hurt|blue|sorrow|goodbye|empty|melancholy|depressed|grief|sorry|faded|pain)\b/i,
  },
  {
    vibe: 'love',
    words: /\b(love|heart|kiss|darling|sweet|forever|romance|romantic|crush|baby|honey|adore|yours|lover|hold me|valentine|angel)\b/i,
  },
  {
    vibe: 'hype',
    words: /\b(phonk|rock|metal|rave|punk|edm|bass|hype|fire|beast|rage|power|party|turn up|banger|lit|wild|fast|hard|speed|burn|thunder|volt|energy|sprint|remix)\b/i,
  },
  {
    vibe: 'night',
    words: /\b(night|midnight|moon|star|stars|dream|dreams|dreaming|neon|3am|2am|insomnia|dark|shadow|galaxy|space|cosmic|twilight|nocturne|afterhours|after hours|dusk)\b/i,
  },
  {
    vibe: 'groovy',
    words: /\b(funk|disco|groove|groovy|dance|dancing|pop|retro|city|synth|soul|boogie|rhythm|beat|vibe|party|electric|summer|drive|cruisin|cruise)\b/i,
  },
  {
    vibe: 'chill',
    words: /\b(lofi|lo-fi|ambient|jazz|piano|acoustic|calm|study|chill|breeze|coffee|soft|slow|gentle|peace|clouds?|meadow|sunset|ocean|waves?|morning|tea|relax)\b/i,
  },
];

export function detectSongVibe(title?: string, artist?: string, album?: string, rpm?: number): SongVibe {
  const haystack = `${title || ''} ${artist || ''} ${album || ''}`.trim();
  if (haystack) {
    for (const rule of VIBE_RULES) {
      if (rule.words.test(haystack)) return rule.vibe;
    }
  }
  if (rpm === 78) return 'hype';
  if (rpm === 45) return 'groovy';
  return 'default';
}

export const VIBE_PARTICLES: Record<SongVibe, { glyphs: string[]; colors: string[]; intervalMs: number }> = {
  hype: { glyphs: ['!', '✦', '♪', '⚡'], colors: ['#f5b841', '#f07167', '#fff2cc'], intervalMs: 900 },
  sad: { glyphs: ['·', '˙', '~', '♪'], colors: ['#88b4e8', '#a9c7ea', '#c7d3e3'], intervalMs: 1850 },
  chill: { glyphs: ['~', '♪', '·', '⋆'], colors: ['#d8e2dc', '#e8d8b9', '#b8cfc8'], intervalMs: 1800 },
  night: { glyphs: ['✦', '⋆', '·', '☾'], colors: ['#e8d49b', '#c6cef0', '#f4ebd0'], intervalMs: 1650 },
  love: { glyphs: ['♥', '♡', '♪'], colors: ['#eb7a7a', '#f2a2a8', '#ffd1d6'], intervalMs: 1300 },
  groovy: { glyphs: ['♫', '♪', '✦', '♩'], colors: ['#f0b84d', '#e59a6a', '#f2ead8'], intervalMs: 1050 },
  default: { glyphs: ['♪', '♫'], colors: ['#eae5d9', '#f0b84d'], intervalMs: 1500 },
};
