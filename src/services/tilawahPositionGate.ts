type PositionEvidence = {
  eventType: string;
  confidence: number;
  threshold: number;
  matchedCount: number;
  previousGlobalWord: number | null;
  endGlobalWord: number | null;
};

/** Only committed positions guide the next ASR window. A single common word
 * cannot establish an initial position or justify a jump across the mushaf. */
export function shouldAdvanceTilawahPosition(evidence: PositionEvidence): boolean {
  const { eventType, confidence, threshold, matchedCount, previousGlobalWord, endGlobalWord } = evidence;
  if (endGlobalWord === null || !Number.isInteger(endGlobalWord) || matchedCount < 1 || confidence < threshold) return false;
  if (!['in_order', 'word_mismatch', 'skip_ayah'].includes(eventType)) return false;
  if (previousGlobalWord === null) return matchedCount >= 2;
  if (endGlobalWord <= previousGlobalWord) return false;
  if (eventType === 'in_order' && endGlobalWord === previousGlobalWord + 1) return true;
  return matchedCount >= 2;
}
