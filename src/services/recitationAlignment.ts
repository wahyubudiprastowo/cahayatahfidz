/** Text evidence only: never a pronunciation, fluency or tajwid grade. */
export function arabicTokens(text: string): string[] {
  return text.normalize('NFKC')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي')
    .replace(/[^\u0621-\u063A\u0641-\u064A\s]/g, ' ')
    .trim().split(/\s+/).filter(Boolean);
}

export function alignRecitation(reference: string, transcript: string) {
  const expected = arabicTokens(reference);
  const heard = arabicTokens(transcript);
  // Bound memory for untrusted input; never silently truncate a scored result.
  if (expected.length > 512 || heard.length > 1024) throw new Error('ALIGNMENT_INPUT_TOO_LONG');
  const costs = Array.from({ length: expected.length + 1 }, (_, i) =>
    Array.from({ length: heard.length + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0));
  for (let i = 1; i <= expected.length; i++) {
    for (let j = 1; j <= heard.length; j++) {
      costs[i][j] = Math.min(costs[i - 1][j] + 1, costs[i][j - 1] + 1,
        costs[i - 1][j - 1] + (expected[i - 1] === heard[j - 1] ? 0 : 1));
    }
  }
  const operations: Array<{ kind: 'match' | 'substitution' | 'missing' | 'extra'; expectedIndex: number | null; heardIndex: number | null }> = [];
  let i = expected.length, j = heard.length;
  while (i || j) {
    if (i && j && costs[i][j] === costs[i - 1][j - 1] + (expected[i - 1] === heard[j - 1] ? 0 : 1)) {
      operations.push({ kind: expected[i - 1] === heard[j - 1] ? 'match' : 'substitution', expectedIndex: --i, heardIndex: --j });
    } else if (i && costs[i][j] === costs[i - 1][j] + 1) {
      operations.push({ kind: 'missing', expectedIndex: --i, heardIndex: null });
    } else operations.push({ kind: 'extra', expectedIndex: null, heardIndex: --j });
  }
  operations.reverse();
  const available = expected.length > 0 && heard.length > 0;
  const errors = costs[expected.length][heard.length];
  const score = available ? Math.round(100 * Math.max(0, 1 - errors / expected.length)) : 0;
  return {
    overallScore: score, accuracyScore: score, wordCoverageScore: score,
    wordErrorRate: expected.length ? errors / expected.length : null,
    operations, expected, heard,
    missingWords: operations.filter(o => o.kind === 'missing').map(o => expected[o.expectedIndex!]),
    extraWords: operations.filter(o => o.kind === 'extra').map(o => heard[o.heardIndex!]),
    substitutions: operations.filter(o => o.kind === 'substitution').map(o => ({ expected: expected[o.expectedIndex!], heard: heard[o.heardIndex!] })),
    // Legacy numeric fields retained for compatibility; status prevents interpretation.
    timingScore: 0, fluencyScore: 0, fluencyStatus: 'not_scored', referenceDurationSeconds: 0,
    tajwidScore: null, makhrajScore: null,
    scoringStatus: available ? 'text_alignment_only' : 'not_scored',
    scoreStatus: available ? 'observed' : 'not_scored',
    isPassed: false, grade: 'perlu_ulang', requiresHumanReview: true,
  };
}
