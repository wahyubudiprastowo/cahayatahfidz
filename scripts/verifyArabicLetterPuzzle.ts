import assert from 'node:assert/strict';
import { splitArabicLetterTiles, shuffledLetterTiles, hasDistinctLetterOrder } from '../src/services/arabicLetterPuzzle';
import { IQRA_1_PAGES } from '../src/data/iqraBook1Data';
assert.deepEqual(splitArabicLetterTiles('أَ بَ أَ'), ['أَ','بَ','أَ']);
assert.deepEqual(splitArabicLetterTiles('السَّمَكُ'), ['ا','ل','سَّ','مَ','كُ']);
assert.equal(hasDistinctLetterOrder('بَ بَ بَ'), false);
assert.equal(hasDistinctLetterOrder('قُلْ'), true);
let cases=0;
for (const page of IQRA_1_PAGES) for(const row of page.rows) for(const item of row.items){
 const tiles=splitArabicLetterTiles(item.arabic);assert.equal(tiles.join(''),item.arabic.replace(/\s+/gu,''));
 const shuffled=shuffledLetterTiles(item.arabic);assert.deepEqual([...shuffled].sort(),[...tiles].sort());
 if (hasDistinctLetterOrder(item.arabic)) assert.notEqual(shuffled.join(''), tiles.join(''));
 cases++;
}
console.log(`PASS Arabic marks stay attached, repeated letters remain distinct by position, ${cases} source sequences round-trip/shuffle`);
