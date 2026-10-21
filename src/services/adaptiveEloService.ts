/**
 * Adaptive Elo Rating & Zone of Proximal Development (ZPD) Engine
 * Implements dual-rating Elo:
 * - childRating (starts at 1000, K=32 per answer)
 * - itemDifficulty (starts at prior base, updated dynamically across attempts)
 * Target success rate: ~75% (Zone of Proximal Development)
 */

import { StorageService } from './storageService';

export interface ChildEloProfile {
  childId: string;
  rating: number; // Base 1000
  tier: 1 | 2 | 3; // 1 = Dasar (⭐), 2 = Menengah (⭐⭐), 3 = Mahir (⭐⭐⭐)
  answersCount: number;
  correctCount: number;
  lastRatingDelta: number;
  leveledUpFrom?: number;
  updatedAt: string;
}

export interface ItemDifficultyStats {
  itemId: string;
  category?: string;
  nodeId?: string;
  difficultyRating: number;
  attempts: number;
  correct: number;
  empiricalAccuracy: number;
}

const ELO_CHILD_PREFIX = 'cahaya_elo_child_';
const ELO_ITEMS_KEY = 'cahaya_elo_items_global';
const GAME_REPLAY_PREFIX = 'cahaya_game_replay_';

export const K_FACTOR = 32;
export const DEFAULT_CHILD_RATING = 1000;

// Elo Tiers for smooth child UX (no harsh judgment, just level ⭐1 to ⭐3)
export function getEloTier(rating: number): 1 | 2 | 3 {
  if (rating < 950) return 1;
  if (rating < 1150) return 2;
  return 3;
}

export function getEloTierLabel(tier: 1 | 2 | 3): string {
  switch (tier) {
    case 1:
      return 'Tingkat Dasar ⭐';
    case 2:
      return 'Tingkat Menengah ⭐⭐';
    case 3:
      return 'Tingkat Mahir ⭐⭐⭐';
  }
}

export class AdaptiveEloService {
  /**
   * Retrieves or initializes child's Elo profile
   */
  static getChildElo(childId: string): ChildEloProfile {
    const raw = localStorage.getItem(`${ELO_CHILD_PREFIX}${childId}`);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch (e) {
        console.warn('Failed parsing Elo profile:', e);
      }
    }

    const initial: ChildEloProfile = {
      childId,
      rating: DEFAULT_CHILD_RATING,
      tier: getEloTier(DEFAULT_CHILD_RATING),
      answersCount: 0,
      correctCount: 0,
      lastRatingDelta: 0,
      updatedAt: new Date().toISOString(),
    };
    this.saveChildElo(initial);
    return initial;
  }

  static saveChildElo(profile: ChildEloProfile): void {
    localStorage.setItem(`${ELO_CHILD_PREFIX}${profile.childId}`, JSON.stringify(profile));
  }

  /**
   * Retrieves global item difficulty records on this device
   */
  static getAllItemStats(): Record<string, ItemDifficultyStats> {
    const raw = localStorage.getItem(ELO_ITEMS_KEY);
    if (!raw) return {};
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }

  static getItemDifficulty(itemId: string, priorTier: 1 | 2 | 3 = 2): number {
    const all = this.getAllItemStats();
    if (all[itemId]) {
      return all[itemId].difficultyRating;
    }
    // Prior manual base: Tier 1 = 850, Tier 2 = 1000, Tier 3 = 1150
    switch (priorTier) {
      case 1:
        return 850;
      case 3:
        return 1150;
      case 2:
      default:
        return 1000;
    }
  }

  /**
   * Probability that child with rating R_child answers correctly against item with difficulty R_item
   */
  static getExpectedSuccessRate(childRating: number, itemDifficulty: number): number {
    return 1 / (1 + Math.pow(10, (itemDifficulty - childRating) / 400));
  }

  /**
   * Process a question answer event:
   * Updates child rating and item difficulty via standard Elo equation.
   * Feeds the result back to Learning Graph node if nodeId is provided.
   */
  static recordAnswerResult(
    childId: string,
    params: {
      itemId: string;
      isCorrect: boolean;
      nodeId?: string;
      priorTier?: 1 | 2 | 3;
      category?: string;
    }
  ): {
    newRating: number;
    ratingDelta: number;
    newTier: 1 | 2 | 3;
    leveledUp: boolean;
    levelUpMessage?: string;
  } {
    const profile = this.getChildElo(childId);
    const itemDifficulty = this.getItemDifficulty(params.itemId, params.priorTier);

    // Expected outcome for child
    const expectedChild = this.getExpectedSuccessRate(profile.rating, itemDifficulty);
    const actualChild = params.isCorrect ? 1 : 0;

    // Calculate delta with K = 32
    const ratingDelta = Math.round(K_FACTOR * (actualChild - expectedChild));
    const oldTier = profile.tier;
    const newRating = Math.max(500, Math.min(2000, profile.rating + ratingDelta));
    const newTier = getEloTier(newRating);

    const leveledUp = newTier > oldTier;

    profile.rating = newRating;
    profile.tier = newTier;
    profile.answersCount += 1;
    if (params.isCorrect) profile.correctCount += 1;
    profile.lastRatingDelta = ratingDelta;
    profile.updatedAt = new Date().toISOString();
    if (leveledUp) {
      profile.leveledUpFrom = oldTier;
    }
    this.saveChildElo(profile);

    // Update Item Difficulty across attempts
    const allStats = this.getAllItemStats();
    const existingItem = allStats[params.itemId] || {
      itemId: params.itemId,
      category: params.category,
      nodeId: params.nodeId,
      difficultyRating: itemDifficulty,
      attempts: 0,
      correct: 0,
      empiricalAccuracy: 1,
    };

    const expectedItem = 1 - expectedChild;
    const actualItem = params.isCorrect ? 0 : 1; // item "wins" if student answered wrong
    const itemDelta = Math.round(K_FACTOR * (actualItem - expectedItem));
    existingItem.difficultyRating = Math.max(500, Math.min(2000, existingItem.difficultyRating + itemDelta));
    existingItem.attempts += 1;
    if (params.isCorrect) existingItem.correct += 1;
    existingItem.empiricalAccuracy = existingItem.correct / existingItem.attempts;
    allStats[params.itemId] = existingItem;
    localStorage.setItem(ELO_ITEMS_KEY, JSON.stringify(allStats));

    // Two-way feedback loop: update Learning Curriculum Graph node mastery
    if (params.nodeId) {
      try {
        const score = params.isCorrect ? 100 : 30;
        StorageService.updateNodeMastery(childId, params.nodeId, { score });
      } catch (e) {
        console.warn('Failed feeding answer back to learning graph:', e);
      }
    }

    const levelUpMessage = leveledUp
      ? `Masya Allah! Ananda naik ke ${getEloTierLabel(newTier)}! Soal akan menyesuaikan dengan kepintaranmu 🚀`
      : undefined;

    return {
      newRating,
      ratingDelta,
      newTier,
      leveledUp,
      levelUpMessage,
    };
  }

  /**
   * Filters and sorts an array of items to best match child's current Elo rating
   * aiming for Zone of Proximal Development (~75% success expectation).
   * For ~75% expectation: itemDifficulty ≈ childRating - 190.
   */
  static selectAdaptiveItems<T extends { id: string; tier?: 1 | 2 | 3 }>(
    items: T[],
    childRating: number,
    count: number
  ): T[] {
    if (items.length <= count) {
      return [...items].sort(() => Math.random() - 0.5);
    }

    const allStats = this.getAllItemStats();
    const targetDifficulty = childRating - 190; // yields ~75% expected success

    // Score items by proximity to target difficulty + slight stochastic jitter
    const scored = items.map((item) => {
      const diff = allStats[item.id]?.difficultyRating ?? this.getItemDifficulty(item.id, item.tier || 2);
      const distance = Math.abs(diff - targetDifficulty);
      const jitter = (Math.random() - 0.5) * 80; // subtle randomness for variety
      return { item, score: distance + jitter };
    });

    scored.sort((a, b) => a.score - b.score);
    return scored.slice(0, count).map((s) => s.item);
  }

  /**
   * Shuffles question options and updates correctIndex dynamically
   * to eliminate any positional bias (e.g. index-0 bias in duel).
   */
  static shuffleOptions<T extends { options: string[]; correctIndex: number }>(question: T): T {
    if (!question.options || question.options.length <= 1) return question;

    const correctText = question.options[question.correctIndex];
    const paired = question.options.map((opt) => ({ opt, sort: Math.random() }));
    paired.sort((a, b) => a.sort - b.sort);

    const newOptions = paired.map((p) => p.opt);
    const newCorrectIndex = newOptions.indexOf(correctText);

    return {
      ...question,
      options: newOptions,
      correctIndex: newCorrectIndex >= 0 ? newCorrectIndex : 0,
    };
  }

  /**
   * Calculates adaptive game rewards:
   * - Stars & XP = f(accuracy, difficultyTier, isFirstTry)
   * - Diminishing curve for repeat plays of the same game on the same day:
   *   1st & 2nd play: 100%
   *   3rd & 4th play: 50% XP, 1 ⭐
   *   5th+ play: 25% XP, 0 ⭐
   */
  static calculateGameReward(
    childId: string,
    gameType: string,
    options: {
      accuracy: number; // 0 to 1
      difficultyTier?: 1 | 2 | 3;
    }
  ): {
    xp: number;
    stars: number;
    replayCountToday: number;
    diminishingLabel?: string;
  } {
    const today = new Date().toISOString().split('T')[0];
    const key = `${GAME_REPLAY_PREFIX}${childId}_${gameType}_${today}`;
    const replayCount = Number(localStorage.getItem(key) || 0) + 1;
    localStorage.setItem(key, String(replayCount));

    const tier = options.difficultyTier || 2;
    const tierMultiplier = tier === 1 ? 1.0 : tier === 2 ? 1.25 : 1.5;

    // Base XP & Stars by accuracy
    let baseXp = 10;
    let baseStars = 1;
    if (options.accuracy >= 0.9) {
      baseXp = 20;
      baseStars = 3;
    } else if (options.accuracy >= 0.7) {
      baseXp = 15;
      baseStars = 2;
    } else if (options.accuracy >= 0.5) {
      baseXp = 10;
      baseStars = 1;
    } else {
      baseXp = 5;
      baseStars = 0;
    }

    let calculatedXp = Math.round(baseXp * tierMultiplier);
    let calculatedStars = baseStars;

    // First try bonus
    if (replayCount === 1) {
      calculatedXp += 5;
    }

    let diminishingLabel: string | undefined = undefined;

    // Diminishing returns curve
    if (replayCount >= 5) {
      calculatedXp = Math.max(3, Math.round(calculatedXp * 0.25));
      calculatedStars = 0; // Pure training mode, no stars inflation
      diminishingLabel = 'Mode Latihan Santai (Batas Bintang Harian)';
    } else if (replayCount >= 3) {
      calculatedXp = Math.max(5, Math.round(calculatedXp * 0.5));
      calculatedStars = Math.min(1, calculatedStars);
      diminishingLabel = 'Replay Harian: Reward Redup (50%)';
    }

    return {
      xp: calculatedXp,
      stars: calculatedStars,
      replayCountToday: replayCount,
      diminishingLabel,
    };
  }

  /**
   * Deterministic daily seed generator (YYYY-MM-DD + childId)
   * used for anti-hafal-urutan bank rotating.
   */
  static getDailySeed(childId: string = 'default'): number {
    const today = new Date().toISOString().split('T')[0];
    const str = `${today}-${childId}`;
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }

  /**
   * Pseudo-random generator with seed
   */
  static seededRandom(seed: number): () => number {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  /**
   * Shuffles an array deterministically using daily seed
   */
  static seededShuffle<T>(array: T[], seed: number): T[] {
    const rng = this.seededRandom(seed);
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const temp = result[i];
      result[i] = result[j];
      result[j] = temp;
    }
    return result;
  }
}
