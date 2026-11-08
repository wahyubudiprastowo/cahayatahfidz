/** Legacy sessions without endAyah retain their original full-surah search area. */
export function scopeTilawahWords<T extends { ayah: number }>(words: T[], startAyah: number, endAyah: number | null): T[] {
  return endAyah == null ? words : words.filter((word) => word.ayah >= startAyah && word.ayah <= endAyah);
}
