import assert from 'node:assert/strict';
import { StorageService } from '../src/services/storageService';
import { AdaptiveEloService } from '../src/services/adaptiveEloService';
import { calculateLeitnerNextReview, isBlockDueForReview } from '../src/services/murojaahHiding';
import { MEMORIZATION_BLOCKS } from '../src/data/blocksData';

const memory = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => memory.set(key, value),
  removeItem: (key: string) => memory.delete(key),
} });
const child = StorageService.getActiveChild();
const before = StorageService.getChildren().find(c => c.id === child.id)!;
StorageService.setBlockState(child.id, 1, 1, 'MEMORIZED');
const first = StorageService.checkAndUnlockAchievements(child.id);
assert(first.some(b => b.title === 'Hafalan Pertama'));
assert(!first.some(b => b.title === 'Surah Pertama'), 'One cached block is not an entire surah');
assert.equal(StorageService.checkAndUnlockAchievements(child.id).length, 0, 'Achievement checks are idempotent');
assert.equal(StorageService.checkAndUnlockAchievements('unknown-child').length, 0);
for (const block of MEMORIZATION_BLOCKS[1]) StorageService.setBlockState(child.id, 1, block.blockNumber, 'MEMORIZED');
assert(StorageService.checkAndUnlockAchievements(child.id).some(b => b.title === 'Surah Pertama'));
const after = StorageService.getChildren().find(c => c.id === child.id)!;
assert.equal(after.totalXp, before.totalXp, 'Local achievement recognition cannot mint XP');
assert.equal(after.totalStars, before.totalStars, 'Local achievement recognition cannot mint currency');
assert.equal(StorageService.getLedger(child.id).length, 0);

StorageService.setIqraMilestonePassed(child.id, '1', 5, 60);
assert.deepEqual(StorageService.isIqraPageLockedByMilestone(child.id, '1', 11), { locked: true, requiredMilestone: 5 });
StorageService.setIqraMilestonePassed(child.id, '1', 5, 80);
StorageService.setIqraMilestonePassed(child.id, '1', 5, 20);
assert(StorageService.isIqraMilestonePassed(child.id, '1', 5), 'Failed retries cannot revoke a passed checkpoint');
assert.equal(StorageService.isIqraPageLockedByMilestone(child.id, '1', 6).locked, false);
assert.equal(StorageService.isIqraPageLockedByMilestone(child.id, '1', 11).requiredMilestone, 10);
StorageService.setIqraMilestonePassed(child.id, '1', 10, NaN);
assert.equal(StorageService.isIqraMilestonePassed(child.id, '1', 10), false);
assert.equal(StorageService.isIqraMilestonePassed('other-child', '1', 5), false);
memory.set(`cahaya_tahfiz_iqra_milestones_${child.id}`, 'broken-json');
assert.equal(StorageService.isIqraMilestonePassed(child.id, '1', 5), false);

assert.equal(AdaptiveEloService.getExpectedSuccessRate(1000, 1000), 0.5);
const correct = AdaptiveEloService.recordAnswerResult(child.id, { itemId: 'a', isCorrect: true });
assert.equal(correct.newRating, 1016);
assert.equal(AdaptiveEloService.getItemDifficulty('a'), 984);
assert.equal(AdaptiveEloService.getChildElo('other-child').rating, 1000);
const wrong = AdaptiveEloService.recordAnswerResult(child.id, { itemId: 'a', isCorrect: false });
assert(wrong.newRating < correct.newRating);
for (let i = 0; i < 30; i++) {
  const q = AdaptiveEloService.shuffleOptions({ options: ['wrong', 'correct', 'other'], correctIndex: 1 });
  assert.equal(q.options[q.correctIndex], 'correct');
}
assert.deepEqual(AdaptiveEloService.seededShuffle([1,2,3,4], 7), AdaptiveEloService.seededShuffle([1,2,3,4], 7));
assert.equal(StorageService.recordBlockReview(child.id, 1, 1, true).block.state, 'MEMORIZED', 'Successful SR review preserves established memorization');
assert.equal(calculateLeitnerNextReview(1, true).newBox, 2);
assert.equal(calculateLeitnerNextReview(5, true).newBox, 5);
assert.equal(calculateLeitnerNextReview(3, false).newBox, 2);
assert.equal(isBlockDueForReview(undefined, 'NOT_STARTED'), false);
assert.equal(isBlockDueForReview(undefined, 'LEARNING'), true);
console.log('Integration: achievement dedup/full-surah/currency boundary, milestone gates/retries/child isolation, adaptive Elo/shuffling, Leitner scheduling passed.');
