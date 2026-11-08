export type IqraVoiceMode = 'male' | 'female' | 'device';

type NamedVoice = Pick<SpeechSynthesisVoice, 'name' | 'lang'>;

const FEMALE_NAMES = /(?:^|[\s_(-])(female|woman|laila|layla|hoda|mariam|meryem|salma|zeina|zariyah|fatima|sana|amina)(?:$|[\s_()-])/i;
const MALE_NAMES = /(?:^|[\s_(-])(male|man|maged|tarik|naayf|hamed|mehdi|salman|fahad)(?:$|[\s_()-])/i;

const isArabicVoice = (voice: NamedVoice) => /^ar(?:-|$)/i.test(voice.lang) || /arabic/i.test(voice.name);

export function findIqraVoice<T extends NamedVoice>(voices: readonly T[], mode: IqraVoiceMode): T | null {
  const arabic = voices.filter(isArabicVoice);
  if (mode === 'device') return arabic[0] || null;
  const pattern = mode === 'female' ? FEMALE_NAMES : MALE_NAMES;
  const opposite = mode === 'female' ? MALE_NAMES : FEMALE_NAMES;
  return arabic.find((voice) => pattern.test(voice.name) && !opposite.test(voice.name)) || null;
}
