import { alignRecitation, arabicTokens } from './recitationAlignment';

export interface CanonicalWord {
  text: string;
  ayah: number;
  globalIndex: number;
  page?: number;
}

/** The UI sends the starting ayah with every window. Once reading moves on,
 * the next canonical word is the expected ayah/page, not that stale hint. */
export function expectedPositionFromCursor(
  words: CanonicalWord[], previousGlobalWord: number | null,
  startAyah: number, startPage: number | null,
): { ayah: number; page: number | null } {
  const anchor = previousGlobalWord == null
    ? words.find((word) => word.ayah === startAyah)
    : words.find((word) => word.globalIndex > previousGlobalWord)
      || words.find((word) => word.globalIndex === previousGlobalWord);
  const page = Number(anchor?.page || startPage || 0);
  return { ayah: anchor?.ayah || startAyah, page: Number.isInteger(page) && page > 0 ? page : null };
}

type AlignmentMode = 'tracking' | 'search';

export interface TilawahAlignmentOptions {
  /** Explicit practice mode; omitted keeps automatic recovery behavior. */
  mode?: 'tracking' | 'search';
  consecutiveLowConfidence?: number;
  expectedPage?: number | null;
  trackingWindowSize?: number;
  backwardMargin?: number;
  searchAfterLowConfidence?: number;
}

export type WordDiagnosticStatus = 'matched' | 'missing' | 'extra' | 'repeated' | 'substitution';

export type WordDiagnostic = {
  status: WordDiagnosticStatus;
  operation: 'match' | 'missing' | 'extra' | 'substitution';
  expectedWord: string | null;
  heardWord: string | null;
  expectedGlobalIndex: number | null;
  ayah: number | null;
  ayahWordIndex: number | null;
  similarity: number;
};

export type SearchStrategy = 'tracking_local' | 'quran_indexed' | 'page_fallback';

type Candidate = {
  words: CanonicalWord[];
  result: ReturnType<typeof alignRecitation>;
  score: number;
};

const DEFAULT_TRACKING_WINDOW = 50;
const DEFAULT_BACKWARD_MARGIN = 15;
const DEFAULT_SEARCH_AFTER_LOW_CONFIDENCE = 3;
const SEGMENT_THRESHOLD = 0.45;

function candidateStarts(words: CanonicalWord[], anchorIndex: number, mode: AlignmentMode, expectedPage: number | null, windowSize: number, backwardMargin: number, heard: string[]): { starts: number[]; strategy: SearchStrategy } {
  if (mode === 'tracking') {
    const start = Math.max(0, anchorIndex - backwardMargin);
    const end = Math.min(words.length, anchorIndex + windowSize);
    return { starts: Array.from({ length: Math.max(0, end - start) }, (_, index) => start + index), strategy: 'tracking_local' };
  }

  // Search mode first uses a Quran-token inverted index. This is still a
  // deterministic text retrieval layer, not a neural Quran ASR model, but it
  // avoids treating every ayah start as equally likely during recovery.
  const postings = new Map<string, number[]>();
  words.forEach((word, index) => {
    const token = arabicTokens(word.text)[0];
    if (!token) return;
    const bucket = postings.get(token) || [];
    bucket.push(index);
    postings.set(token, bucket);
  });
  const indexedStarts = new Set<number>();
  heard.slice(0, 6).forEach((token, tokenIndex) => {
    (postings.get(token) || []).forEach((position) => {
      const start = position - tokenIndex;
      if (start < 0 || start >= words.length) return;
      const startWord = words[start];
      if (expectedPage != null && startWord.page != null && Math.abs(Number(startWord.page || 0) - expectedPage) > 1) return;
      indexedStarts.add(start);
    });
  });
  if (indexedStarts.size > 0) {
    return { starts: [...indexedStarts].sort((left, right) => left - right).slice(0, 240), strategy: 'quran_indexed' };
  }

  // Fallback keeps recovery safe when ASR contains no exact canonical token.
  // It is intentionally bounded to ayah starts and the requested page.
  const starts = new Set<number>();
  for (let index = 0; index < words.length; index += 1) {
    const isAyahStart = index === 0 || words[index].ayah !== words[index - 1].ayah;
    const isPageCandidate = expectedPage != null && Math.abs(Number(words[index].page || 0) - expectedPage) <= 1;
    if (isAyahStart || (isPageCandidate && index % 3 === 0)) starts.add(index);
  }
  return { starts: [...starts].sort((left, right) => left - right), strategy: 'page_fallback' };
}

function scoreCandidate(reference: CanonicalWord[], transcript: string): Candidate {
  const result = alignRecitation(reference.map((word) => word.text).join(' '), transcript);
  const heardLength = result.heard.length;
  const referenceLength = result.expected.length;
  const maxLength = Math.max(1, heardLength, referenceLength);
  const lengthScore = 1 - Math.abs(referenceLength - heardLength) / maxLength;
  const wordCoverage = result.wordCoverageScore / 100;
  return { words: reference, result, score: Math.max(0, 0.75 * wordCoverage + 0.25 * lengthScore) };
}

function getSkippedAyahs(words: CanonicalWord[], previous: number | null, firstMatch: number | null) {
  if (previous == null || firstMatch == null || firstMatch <= previous) return [] as number[];
  const previousAyah = words.find((word) => word.globalIndex === previous)?.ayah;
  const matchedAyah = words.find((word) => word.globalIndex === firstMatch)?.ayah;
  // Remaining words in the current ayah are a possible word gap, not an
  // entire skipped ayah. Likewise the ayah we recover in was not skipped.
  return [...new Set(words.filter((word) => word.globalIndex > previous && word.globalIndex < firstMatch
    && word.ayah !== previousAyah && word.ayah !== matchedAyah).map((word) => word.ayah))]
    .sort((left, right) => left - right);
}

function wordSimilarity(expected: string | null, heard: string | null) {
  if (!expected || !heard) return 0;
  const left = arabicTokens(expected)[0] || '';
  const right = arabicTokens(heard)[0] || '';
  if (!left || !right) return 0;
  if (left === right) return 1;
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const above = previous[j];
      previous[j] = left[i - 1] === right[j - 1]
        ? diagonal
        : 1 + Math.min(diagonal, previous[j], previous[j - 1]);
      diagonal = above;
    }
  }
  return Math.max(0, 1 - previous[right.length] / Math.max(left.length, right.length));
}

function buildWordDiagnostics(words: CanonicalWord[], candidate: Candidate): WordDiagnostic[] {
  let lastMatchedWord: string | null = null;
  const diagnostics: WordDiagnostic[] = [];
  candidate.result.operations.forEach((operation, operationIndex) => {
    const expected = operation.expectedIndex == null ? null : candidate.words[operation.expectedIndex] || null;
    const expectedWord = operation.expectedIndex == null ? null : candidate.result.expected[operation.expectedIndex] || null;
    const heardWord = operation.heardIndex == null ? null : candidate.result.heard[operation.heardIndex] || null;
    const nextMatch = candidate.result.operations.slice(operationIndex + 1).find((next) => next.kind === 'match');
    const nextExpectedWord = nextMatch?.expectedIndex == null ? null : candidate.result.expected[nextMatch.expectedIndex] || null;
    const isRepeated = operation.kind === 'extra' && heardWord != null && (
      heardWord === lastMatchedWord || heardWord === nextExpectedWord
    );
    // If ASR jumped over an exact canonical word, represent that as a missing
    // word plus a recovered match instead of a misleading substitution.
    if (operation.kind === 'substitution' && expected && heardWord) {
      const recovered = words.find((word) => word.globalIndex > expected.globalIndex && word.globalIndex <= expected.globalIndex + 4 && arabicTokens(word.text)[0] === heardWord);
      if (recovered) {
        words.filter((word) => word.globalIndex >= expected.globalIndex && word.globalIndex < recovered.globalIndex).forEach((missingWord) => {
          diagnostics.push({
            status: 'missing', operation: 'missing', expectedWord: arabicTokens(missingWord.text)[0] || missingWord.text,
            heardWord: null, expectedGlobalIndex: missingWord.globalIndex, ayah: missingWord.ayah,
            ayahWordIndex: words.slice(0, words.findIndex((word) => word.globalIndex === missingWord.globalIndex)).filter((word) => word.ayah === missingWord.ayah).length,
            similarity: 0,
          });
        });
        diagnostics.push({
          status: 'matched', operation: 'match', expectedWord: arabicTokens(recovered.text)[0] || recovered.text,
          heardWord, expectedGlobalIndex: recovered.globalIndex, ayah: recovered.ayah,
          ayahWordIndex: words.slice(0, words.findIndex((word) => word.globalIndex === recovered.globalIndex)).filter((word) => word.ayah === recovered.ayah).length,
          similarity: 1,
        });
        lastMatchedWord = heardWord;
        return;
      }
    }
    const status: WordDiagnosticStatus = operation.kind === 'match'
      ? 'matched'
      : operation.kind === 'missing'
        ? 'missing'
        : operation.kind === 'substitution'
          ? 'substitution'
          : isRepeated ? 'repeated' : 'extra';
    if (operation.kind === 'match' || operation.kind === 'substitution') lastMatchedWord = heardWord;
    diagnostics.push({
      status,
      operation: operation.kind,
      expectedWord,
      heardWord,
      expectedGlobalIndex: expected?.globalIndex ?? null,
      ayah: expected?.ayah ?? null,
      ayahWordIndex: expected == null ? null : words.filter((word) => word.ayah === expected.ayah && word.globalIndex < expected.globalIndex).length,
      similarity: operation.kind === 'match' ? 1 : wordSimilarity(expectedWord, heardWord),
    });
  });
  return diagnostics;
}

/**
 * Align a short ASR transcript using local tracking, then recover with a
 * broader search after repeated uncertainty. This is text-position evidence;
 * it is never a tajwid, makhraj, or official memorization score.
 */
export function alignTilawah(
  words: CanonicalWord[],
  transcript: string,
  previous: number | null,
  expectedAyah: number | null,
  options: TilawahAlignmentOptions = {},
) {
  const empty = {
    matchedAyah: null as number | null,
    start: null as number | null,
    end: null as number | null,
    matchedWords: [] as string[],
    unmatchedWords: [] as string[],
    confidence: 0,
    calibratedConfidence: 0,
    confidenceThreshold: 0.8,
    skippedAyahCount: 0,
    skippedAyahs: [] as number[],
    wrongAyahs: [] as number[],
    eventType: 'low_confidence',
    tajwidScore: null,
    makhrajScore: null,
    scoringStatus: 'not_scored' as const,
    mode: 'tracking' as AlignmentMode,
    segmentScore: 0,
    searchStrategy: 'tracking_local' as SearchStrategy,
    textAlignment: null as ReturnType<typeof alignRecitation> | null,
    wordDiagnostics: [] as WordDiagnostic[],
  };
  const heard = arabicTokens(transcript);
  if (!heard.length || heard.length > 512 || !words.length) return empty;

  const consecutiveLowConfidence = Number(options.consecutiveLowConfidence || 0);
  const searchAfter = Number(options.searchAfterLowConfidence || DEFAULT_SEARCH_AFTER_LOW_CONFIDENCE);
  const mode: AlignmentMode = options.mode || (consecutiveLowConfidence >= searchAfter ? 'search' : 'tracking');
  const expectedPage = options.expectedPage == null ? null : Number(options.expectedPage);
  const windowSize = Math.max(10, Number(options.trackingWindowSize || DEFAULT_TRACKING_WINDOW));
  const backwardMargin = Math.max(0, Number(options.backwardMargin || DEFAULT_BACKWARD_MARGIN));
  const anchorIndexRaw = previous == null
    ? words.findIndex((word) => word.ayah === expectedAyah)
    : words.findIndex((word) => word.globalIndex > previous);
  if (anchorIndexRaw < 0) return { ...empty, mode };
  const anchorIndex = anchorIndexRaw;

  const candidateSearch = candidateStarts(words, anchorIndex, mode, expectedPage, windowSize, backwardMargin, heard);
  const starts = candidateSearch.starts;
  const minLength = Math.max(1, heard.length - 3);
  const maxLength = Math.min(25, heard.length + 5);
  let best: Candidate | null = null;
  for (const start of starts) {
    for (let length = minLength; length <= maxLength && start + length <= words.length; length += 1) {
      const reference = words.slice(start, start + length);
      if (reference.some((word) => arabicTokens(word.text).length !== 1)) continue;
      const candidate = scoreCandidate(reference, transcript);
      if (!best || candidate.score > best.score) best = candidate;
    }
  }
  if (!best) return { ...empty, mode };

  const matches = best.result.operations
    .filter((operation) => operation.kind === 'match' && operation.expectedIndex != null)
    .map((operation) => best!.words[operation.expectedIndex!]);
  const confidence = best.result.wordCoverageScore / 100;
  // A single exact word is useful while tracking the expected position, but
  // is too ambiguous to jump the cursor during recovery search.
  const accepted = best.score >= SEGMENT_THRESHOLD && matches.length > 0 && (mode === 'tracking' || heard.length >= 2);
  if (!accepted) return { ...empty, mode, segmentScore: best.score, textAlignment: best.result, confidence, searchStrategy: candidateSearch.strategy };

  const firstMatch = matches[0]?.globalIndex ?? null;
  const lastMatch = matches.at(-1)?.globalIndex ?? null;
  const matchedAyah = matches.at(-1)?.ayah ?? null;
  const skippedAyahs = getSkippedAyahs(words, previous, firstMatch);
  const hasEdit = best.result.operations.some((operation) => operation.kind !== 'match');
  let eventType = 'in_order';
  if (previous != null && lastMatch != null && lastMatch < previous) eventType = 'backward_reading';
  else if (skippedAyahs.length > 0 && confidence >= 0.5) eventType = 'skip_ayah';
  // A window can begin in one ayah and end in the next. Compare its first
  // confirmed word to the cursor; the last word may legitimately cross over.
  else if (expectedAyah != null && matches[0]?.ayah != null && matches[0].ayah !== expectedAyah
    && !(previous != null && (firstMatch === previous + 1 || (firstMatch === previous && lastMatch != null && lastMatch > previous)))
    && confidence >= 0.6) eventType = 'wrong_ayah';
  else if (hasEdit && confidence >= 0.6) eventType = 'word_mismatch';
  else if (confidence < 0.8) eventType = 'low_confidence';
  const wrongAyahs = eventType === 'wrong_ayah' && matchedAyah != null ? [matchedAyah] : [];

  return {
    ...empty,
    matchedAyah,
    start: firstMatch,
    end: lastMatch,
    matchedWords: matches.map((word) => word.text),
    unmatchedWords: best.result.operations.flatMap((operation) => {
      if (operation.kind === 'missing' && operation.expectedIndex != null) return [best!.result.expected[operation.expectedIndex]];
      if ((operation.kind === 'extra' || operation.kind === 'substitution') && operation.heardIndex != null) return [best!.result.heard[operation.heardIndex]];
      return [];
    }),
    confidence,
    calibratedConfidence: confidence,
    skippedAyahCount: skippedAyahs.length,
    skippedAyahs,
    wrongAyahs,
    eventType,
    mode,
    segmentScore: best.score,
    searchStrategy: candidateSearch.strategy,
    textAlignment: best.result,
    wordDiagnostics: buildWordDiagnostics(words, best),
  };
}
