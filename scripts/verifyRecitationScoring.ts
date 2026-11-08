import { analyzeAyahRecitation } from '../src/services/scoringEngine.js';
import { evaluateOfflineUstadzRubric } from '../src/services/ustadzAiEvaluationEngine.js';
import { AyahData } from '../src/types/index.js';
import { audioBase64Payload } from '../src/services/audioDataUrl.js';
import { USTADZ_AI_SCORING_ENABLED } from '../src/config/recitationAvailability.js';
import { readFileSync } from 'node:fs';

if (USTADZ_AI_SCORING_ENABLED) throw new Error('Scoring must remain disabled until audio benchmarks pass');
for (const path of ['worker.ts', 'server.ts', 'src/services/evaluationEngine.ts']) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  if (!source.includes("if (!USTADZ_AI_SCORING_ENABLED)") || !source.includes('AI_SCORING_COMING_SOON')) {
    throw new Error(`Missing scoring release gate: ${path}`);
  }
}

for (const mime of ['audio/webm', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']) {
  if (audioBase64Payload(`data:${mime};base64,AQID`) !== 'AQID') {
    throw new Error(`Audio MIME parameter rejected: ${mime}`);
  }
}
if (audioBase64Payload('data:text/html;base64,AQID') !== null) throw new Error('Non-audio must be rejected');

const ayah: AyahData = {
  surahNumber: 114,
  ayahNumber: 1,
  arabicText: 'قُلْ اَعُوْذُ بِرَبِّ النَّاسِۙ',
  translationId: '',
  juz: 30,
  page: 604,
  words: [
    { index: 0, arabic: 'قُلْ', transliteration: '', translation: '', startMs: 0, endMs: 600 },
    { index: 1, arabic: 'اَعُوْذُ', transliteration: '', translation: '', startMs: 600, endMs: 1200 },
    { index: 2, arabic: 'بِرَبِّ', transliteration: '', translation: '', startMs: 1200, endMs: 1800 },
    { index: 3, arabic: 'النَّاسِۙ', transliteration: '', translation: '', startMs: 1800, endMs: 2400 },
  ],
};

const correctTranscript = 'قل أعوذ برب الناس';
const validWithoutMeter = analyzeAyahRecitation(5, ayah, [], { spokenTranscript: correctTranscript });
if (validWithoutMeter.scoreStatus !== 'observed' || validWithoutMeter.wordCoverageScore < 90 || validWithoutMeter.overallScore <= 20) {
  throw new Error(`Bacaan benar tanpa meter tidak boleh jatuh ke skor hening: ${JSON.stringify(validWithoutMeter)}`);
}

const silent = analyzeAyahRecitation(5, ayah, [], { peakVolume: 0, spokenTranscript: correctTranscript });
if (silent.scoreStatus !== 'audio_not_observable' || silent.overallScore !== 0 || silent.wordCoverageScore !== 0) {
  throw new Error(`Audio hening harus berstatus not_scored: ${JSON.stringify(silent)}`);
}

const noTranscript = analyzeAyahRecitation(5, ayah, [], { peakVolume: 60 });
if (noTranscript.scoreStatus !== 'not_scored' || noTranscript.overallScore !== 0) {
  throw new Error(`Tanpa transkrip tidak boleh diberi skor pelafalan: ${JSON.stringify(noTranscript)}`);
}

const offlineWithoutTranscript = evaluateOfflineUstadzRubric({
  surahNumber: 114,
  surahName: 'An-Nas',
  ayahNumber: 1,
  targetArabicText: ayah.arabicText,
  targetTranslation: '',
  durationSeconds: 5,
  audioLevel: { peak: 60, avg: 45 },
});
if (offlineWithoutTranscript.scoreStatus !== 'not_scored' || offlineWithoutTranscript.overallScore !== 0) {
  throw new Error(`Fallback offline tanpa transkrip tidak boleh membuat skor: ${JSON.stringify(offlineWithoutTranscript)}`);
}

for (const [duration, transcript] of [[5, 'hello world'], [1, ''], [1, correctTranscript]] as const) {
  const result = analyzeAyahRecitation(duration, ayah, [], { peakVolume: 60, spokenTranscript: transcript });
  if (result.scoreStatus !== 'not_scored' || result.overallScore !== 0) {
    throw new Error(`Insufficient evidence must not become a low score: ${JSON.stringify(result)}`);
  }
}

console.log('Recitation scoring regression OK: audio MIME codecs accepted; silence, missing/non-Arabic transcripts and short recordings remain unscored.');
