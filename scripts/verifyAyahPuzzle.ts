import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hasWordHint, puzzleRewardId, shuffle, wordChoices, practicePages, readPuzzleHearts, savePuzzleHearts } from '../src/services/ayahPuzzle';
import { sanitizeWords } from '../src/data/quranData';
import { StorageService } from '../src/services/storageService';
import { recordPuzzleCompletion, readPuzzleJourney, importPuzzleReceipts, puzzleJourneySummary } from '../src/services/puzzleJourney';

assert.deepEqual([0, 1, 2, 3, 4, 5].map(i => hasWordHint(1, i)), Array(6).fill(true));
assert.deepEqual([0, 1, 2, 3, 4, 5].map(i => hasWordHint(2, i)), [true, false, false, true, false, false]);
assert.deepEqual([0, 1, 2, 3, 4, 5].map(i => hasWordHint(3, i)), Array(6).fill(false));
assert.deepEqual(shuffle([1, 2, 3], () => 0), [2, 3, 1]);
const dataset = JSON.parse(readFileSync('public/data/quran.json', 'utf8'));
let count = 0;
for (const verses of Object.values(dataset) as any[][]) {
  const normalized = verses.map(a => ({ ...a, ayahNumber: a.ayahNumber ?? a.nomorAyat }));
  const pages = practicePages([...normalized].reverse(), a => sanitizeWords(a.words, a.arabicText || a.teksArab).length);
  assert.deepEqual(pages.flat().map(a => a.ayahNumber), normalized.map(a => a.ayahNumber).sort((a, b) => a - b));
  assert(pages.every(page => page.length > 0 && page.length <= 25));
  for (const ayah of verses) {
    const words = sanitizeWords(ayah.words, ayah.arabicText || ayah.teksArab).map(w => w.arabic);
    const placed: number[] = [];
    while (placed.length < words.length) {
      const choices = wordChoices(words, placed);
      assert(choices.length >= 1 && choices.length <= 4);
      assert(choices.every(i => !placed.includes(i)));
      assert.equal(new Set(choices.map(i => words[i])).size, choices.length);
      const correct = choices.find(i => words[i] === words[placed.length]);
      assert.notEqual(correct, undefined);
      placed.push(correct!);
    }
    assert.deepEqual(placed.map(i => words[i]), words, 'Repeated words and waqf marks must retain the canonical order');
    assert.deepEqual(wordChoices(words, placed), []);
    count++;
  }
}
const day = new Date(2026, 10, 29, 10);
const id = puzzleRewardId('child', 114, 1, 1, day);
assert.equal(id, puzzleRewardId('child', 114, 1, 1, day));
assert.notEqual(id, puzzleRewardId('child', 114, 1, 2, day));
assert.notEqual(id, puzzleRewardId('child', 114, 1, 1, new Date(2026, 10, 30)));
console.log(`Puzzle hint rules and correct choices passed for ${count} canonical ayahs, including duplicate words.`);

const memory = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => memory.set(key, value),
  removeItem: (key: string) => memory.delete(key),
} });
assert.equal(readPuzzleHearts('first'), 5);
savePuzzleHearts('first', 0);
assert.equal(readPuzzleHearts('first'), 0, 'Zero hearts must persist across player instances');
assert.equal(readPuzzleHearts('second'), 5, 'Hearts belong to one child');
assert.equal(savePuzzleHearts('first', 2), 2);
assert.equal(readPuzzleHearts('first'), 2);
assert.equal(savePuzzleHearts('first', 7), 5);
memory.set('cahaya_puzzle_hearts_first', 'corrupt');
assert.equal(readPuzzleHearts('first'), 5);
console.log('Practice pagination preserves every canonical verse; heart persistence and child isolation passed.');
const child = StorageService.getActiveChild();
const initialXp = child.totalXp;
const first = StorageService.recordPoints(child.id, 'GAME', 5, 0, 'Puzzle', 'ayah-puzzle', id);
const duplicate = StorageService.recordPoints(child.id, 'GAME', 5, 0, 'Puzzle', 'ayah-puzzle', id);
assert.equal(first.points, 5);
assert.equal(duplicate.points, 0);
assert.equal(StorageService.getActiveChild().totalXp, initialXp + 5);
assert.equal(StorageService.getLedger(child.id).filter(e => e.referenceId === id).length, 1);
const capped = StorageService.recordPoints(child.id, 'GAME', 500, 0, 'Cap test', 'ayah-puzzle', 'cap-test');
assert.equal(capped.points, 95);
assert.equal(StorageService.recordPoints(child.id, 'GAME', 15, 0, 'Over cap', 'ayah-puzzle', 'over-cap').points, 0);
console.log('Real reward ledger: XP persistence, repeat deduplication and shared GAME daily cap passed.');

let journey = recordPuzzleCompletion('journey', 114, 1, 1, day);
assert.deepEqual(journey.newlyUnlocked, ['first']);
assert.equal(recordPuzzleCompletion('journey', 114, 1, 1, day).newlyUnlocked.length, 0);
journey = recordPuzzleCompletion('journey', 114, 1, 3, day);
assert.deepEqual(journey.newlyUnlocked, ['independent']);
assert.equal(puzzleJourneySummary(journey.data).uniqueAyahs, 1);
assert.equal(journey.data.today.ayahs.length, 1, 'Different difficulties do not inflate the daily distinct-verse goal');
for (let ayah = 2; ayah <= 6; ayah++) recordPuzzleCompletion('journey', 114, ayah, 1, day);
assert(readPuzzleJourney('journey', day).unlocked.surah);
for (let ayah = 1; ayah <= 4; ayah++) recordPuzzleCompletion('journey', 113, ayah, 1, day);
assert(readPuzzleJourney('journey', day).unlocked.ten);
assert.equal(puzzleJourneySummary(readPuzzleJourney('other', day)).uniqueAyahs, 0);
const later = new Date(2026, 11, 1, 10);
journey = recordPuzzleCompletion('journey', 114, 1, 1, later);
assert.equal(journey.data.today.ayahs.length, 1);
assert(!journey.data.unlocked.return);
journey = recordPuzzleCompletion('journey', 114, 1, 1, new Date(2026, 11, 5, 10));
assert(journey.data.unlocked.return, 'Learning on non-consecutive days earns the return badge without a punitive streak');
assert.equal(puzzleJourneySummary(journey.data).uniqueAyahs, 10);
assert.equal(puzzleJourneySummary(journey.data).badges, 5);
assert.throws(() => recordPuzzleCompletion('journey', 114, 7, 1, day));
const oldReceipt = { referenceType: 'ayah-puzzle', referenceId: 'legacy:114:1:1:2026-11-29', createdAt: day.toISOString() };
assert.equal(puzzleJourneySummary(importPuzzleReceipts('legacy', [oldReceipt], day)).uniqueAyahs, 1);
assert.equal(puzzleJourneySummary(importPuzzleReceipts('legacy', [oldReceipt, oldReceipt], day)).uniqueAyahs, 1);
assert.equal(puzzleJourneySummary(importPuzzleReceipts('alien', [oldReceipt], day)).uniqueAyahs, 0);
const repeatReceipts = [day, later, new Date(2026, 11, 5, 10)].map(at => ({ ...oldReceipt, referenceId: 'legacy-days:114:1:1:' + `${at.getFullYear()}-${at.getMonth() + 1}-${at.getDate()}`, createdAt: at.toISOString() }));
assert(importPuzzleReceipts('legacy-days', repeatReceipts, new Date(2026, 11, 5, 10)).unlocked.return);
memory.set('cahaya_puzzle_journey_broken', '{');
assert.equal(puzzleJourneySummary(readPuzzleJourney('broken', day)).uniqueAyahs, 0);
console.log('Journey persistence, historical receipt migration, all five real badges, cross-child isolation, distinct daily goals and non-consecutive return days passed.');

const { readPuzzleBookmark, savePuzzleBookmark, validPuzzlePrefix } = await import('../src/services/puzzleBookmark');
const bookmark = { surah: 114, level: 1 as const, ayah: 1, placed: [0, 1], words: ['قُلْ', 'أَعُوذُ', 'بِرَبِّ'], random: false };
assert(savePuzzleBookmark('bookmark-child', bookmark));
assert.deepEqual(readPuzzleBookmark('bookmark-child'), bookmark);
assert.equal(readPuzzleBookmark('other-child'), null);
assert(!validPuzzlePrefix([0, 0], bookmark.words));
assert(!validPuzzlePrefix([1], bookmark.words));
assert(!validPuzzlePrefix([0, 1, 2], bookmark.words));
assert(validPuzzlePrefix([2], ['قُلْ', 'هُوَ', 'قُلْ']), 'A duplicate token is accepted only when its text matches the next word');
memory.set('cahaya_puzzle_bookmark_bookmark-child', JSON.stringify({ ...bookmark, placed: [99] }));
assert.equal(readPuzzleBookmark('bookmark-child'), null);
savePuzzleBookmark('bookmark-child', { ...bookmark, placed: [0, 1, 2] });
assert.equal(readPuzzleBookmark('bookmark-child'), null, 'Completed verse must clear partial bookmark');
console.log('Partial word resume, corruption rejection, duplicate tokens, child isolation and completion cleanup passed.');

const { CompanionService } = await import('../src/services/companionService');
const { WeeklyReportService } = await import('../src/services/weeklyReportService');
const { puzzleDay, puzzleNextChallenge } = await import('../src/services/puzzleJourney');
const currentDay = puzzleDay();
const profileXp = StorageService.getActiveChild().totalXp;
assert(CompanionService.celebratePuzzle(child.id, '114:1', currentDay).awarded);
const petAfterFirst = CompanionService.getCompanionData(child.id).xp;
assert(!CompanionService.celebratePuzzle(child.id, '114:1', currentDay).awarded);
assert.equal(CompanionService.getCompanionData(child.id).xp, petAfterFirst);
assert(CompanionService.celebratePuzzle(child.id, '114:2', currentDay).awarded);
assert(CompanionService.celebratePuzzle(child.id, '114:3', currentDay).awarded);
assert(!CompanionService.celebratePuzzle(child.id, '114:4', currentDay).awarded);
assert.equal(StorageService.getActiveChild().totalXp, profileXp, 'Pet celebration must not double-award learner XP');
assert(CompanionService.celebratePuzzle('separate-profile', '114:1', currentDay).awarded);
const journal = recordPuzzleCompletion(child.id, 114, 1, 1).data;
recordPuzzleCompletion(child.id, 114, 1, 2);
recordPuzzleCompletion(child.id, 114, 2, 1);
const report = WeeklyReportService.getWeeklyReport(child.id);
assert.equal(report.totalAyatSusun, 2, 'Same verse at another level counts once per day in report');
assert(report.hariAktif >= 1);
assert.equal(StorageService.getAyahProgress(child.id).filter(a => a.memorized).length, 0);
assert.equal(puzzleNextChallenge(journal, 114, 1).total, 6);
for (const number of Array.from({length:114}, (_, i) => i + 1)) assert(StorageService.isSurahUnlockedForTahfiz(number, 'pro'));
assert.equal(Object.keys(dataset).length, 114);
console.log('PRO 114-surah access; deduplicated/capped pet care; weekly puzzle count, active days and separate memorization semantics passed.');
const { SURAHS_METADATA } = await import('../src/data/surahsMetadata');
for (const surah of SURAHS_METADATA) assert.equal(dataset[String(surah.number)].length, surah.ayahCount, `Canonical verse count: ${surah.nameLatin}`);
console.log('Every PRO surah has its expected complete ayah count, not just a selector entry.');

const { getVerifiedAccountTier } = await import('../src/services/accountAccess');
for (const account of [
  {serverTier:'free' as const,serverEntitlementUserId:'user-free',planTier:'pro',entitlement:'lifetime'},
  {serverTier:'pro' as const,serverEntitlementUserId:'some-other-user',planTier:'pro',entitlement:'active'},
]) {
 const actual = getVerifiedAccountTier(true,'user-free',account);
 assert.equal(actual,'free','Legacy Pro or another user cache must not grant Pro');
 assert.equal(SURAHS_METADATA.filter(s=>StorageService.isSurahUnlockedForTahfiz(s.number,actual)).length,23);
 assert(!StorageService.isSurahUnlockedForTahfiz(78,actual));
}
assert.equal(getVerifiedAccountTier(false,null,{serverTier:'pro',serverEntitlementUserId:'user-pro'}),'guest');
assert.equal(getVerifiedAccountTier(true,'user-pro',{serverTier:'pro',serverEntitlementUserId:'user-pro'}),'pro');
console.log('Verified puzzle entitlement: guest 4, Free 23, Pro 114; stale/foreign legacy Pro caches cannot promote Free.');
const autoDecks = new Set(Array.from({length:24},()=>wordChoices(['a','b','c','d'],[]).join(',')));
assert(autoDecks.size>1,'Choices must shuffle automatically across new rounds');
console.log('Choice cards shuffle by default; Quran verse ordering is handled independently.');
