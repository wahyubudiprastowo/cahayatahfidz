/** Use canonical positions, never a text lookup (words may repeat within an ayah). */
export function resolveTilawahMarker(alignment: any): { ayah: number; wordIndex: number } | null {
  if (!alignment || alignment.eventType === 'low_confidence') return null;
  // The last token in a window can be a substitution or a clipped word.
  // Keep the last positively matched canonical position instead of clearing
  // the marker or advancing it on unconfirmed text.
  let word: any;
  if (Array.isArray(alignment.wordDiagnostics)) {
    const reversed = [...alignment.wordDiagnostics].reverse();
    if (Number.isInteger(alignment.end)) {
      word = reversed.find((item: any) => item.status === 'matched'
        && Number.isInteger(item.expectedGlobalIndex) && item.expectedGlobalIndex <= alignment.end
        && alignment.end - item.expectedGlobalIndex <= 2);
    } else {
      word = reversed.find((item: any) => item.status === 'matched'
        && Number.isInteger(item.ayah) && Number.isInteger(item.ayahWordIndex));
    }
  }
  if (!word || !Number.isInteger(word.ayah) || word.ayah < 1 || !Number.isInteger(word.ayahWordIndex) || word.ayahWordIndex < 0) {
    if (Number.isInteger(alignment.matchedAyah) && alignment.matchedAyah > 0 && !Number.isInteger(alignment.end)) {
      return { ayah: alignment.matchedAyah, wordIndex: 0 };
    }
    return null;
  }
  return { ayah: word.ayah, wordIndex: word.ayahWordIndex };
}
