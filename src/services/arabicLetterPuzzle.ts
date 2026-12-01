/** Keep Arabic combining marks attached to their base letter when making tiles. */
export function splitArabicLetterTiles(text: string): string[] {
  const tiles: string[] = [];
  for (const character of Array.from(text.replace(/\s+/gu, ''))) {
    if (/\p{Mark}/u.test(character) && tiles.length) tiles[tiles.length - 1] += character;
    else tiles.push(character);
  }
  return tiles;
}

export function hasDistinctLetterOrder(text: string): boolean {
  const tiles = splitArabicLetterTiles(text);
  return tiles.length >= 2 && new Set(tiles).size >= 2;
}

export function shuffledLetterTiles(text: string): string[] {
  const original = splitArabicLetterTiles(text);
  const tiles = [...original];
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  // Never serve an already-solved order when the word has at least two distinct letters.
  if (new Set(original).size >= 2 && tiles.join('') === original.join('')) {
    const swapIndex = tiles.findIndex((tile) => tile !== tiles[0]);
    if (swapIndex > 0) [tiles[0], tiles[swapIndex]] = [tiles[swapIndex], tiles[0]];
  }
  return tiles;
}
