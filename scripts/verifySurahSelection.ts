import assert from 'node:assert/strict';
import { SURAHS_METADATA } from '../src/data/surahsMetadata';
import { filterSurahs, matchesSurahSearch } from '../src/services/surahSearch';
import { scopeTilawahWords } from '../src/services/tilawahWordScope';

const alKahf = SURAHS_METADATA.find((surah) => surah.number === 18);
assert.ok(alKahf);
assert.ok(matchesSurahSearch(alKahf, '18'));
assert.ok(matchesSurahSearch(alKahf, 'Al-Kahf'));
assert.ok(matchesSurahSearch(alKahf, alKahf.nameArabic));
assert.deepEqual(filterSurahs(SURAHS_METADATA, '18', 'juz30').map((surah) => surah.number), [18]);
assert.equal(filterSurahs(SURAHS_METADATA, '', 'all').length, 114);
assert.ok(filterSurahs(SURAHS_METADATA, '', 'juz30').every((surah) => surah.juzNumber === 30));

const words = [
  { ayah: 1, globalIndex: 100 }, { ayah: 1, globalIndex: 101 },
  { ayah: 2, globalIndex: 102 }, { ayah: 3, globalIndex: 103 },
];
assert.deepEqual(scopeTilawahWords(words, 2, 2).map((word) => word.globalIndex), [102]);
assert.deepEqual(scopeTilawahWords(words, 1, 3), words);
assert.deepEqual(scopeTilawahWords(words, 2, null), words);
console.log('Surah search and Tilawah ayah/full-surah scope passed.');
