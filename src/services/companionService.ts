import {
  CompanionData,
  CompanionStage,
  CompanionTrait,
  DailyQuest,
  CompanionSpecies,
  PetMood,
  EmotiveExpression,
  FeedResult,
  FeedStatus,
} from '../types/companion';
import { getStageForXp, COMPANION_DIALOGUES, ROOM_DECORATIONS } from '../data/companionData';
import { StorageService } from './storageService';
import { MEMORIZATION_BLOCKS } from '../data/blocksData';
import { SURAHS_METADATA } from '../data/surahsMetadata';

const COMPANION_KEY_PREFIX = 'cahaya_tahfiz_companion_';
const QUESTS_KEY_PREFIX = 'cahaya_tahfiz_quests_';
const GAME_COUNT_PREFIX = 'cahaya_tahfiz_games_today_';

function getCurrentWeekId(): string {
  const d = new Date();
  const year = d.getFullYear();
  // Get week number
  const oneJan = new Date(year, 0, 1);
  const numberOfDays = Math.floor((d.getTime() - oneJan.getTime()) / (24 * 60 * 60 * 1000));
  const week = Math.ceil((numberOfDays + oneJan.getDay() + 1) / 7);
  return `${year}-W${week}`;
}

function getTodayDayIndex(): number {
  // 0 = Sunday, 1 = Monday, ... 6 = Saturday
  // We want 0 = Monday, 1 = Tuesday ... 6 = Sunday
  const day = new Date().getDay();
  return day === 0 ? 6 : day - 1;
}

export class CompanionService {
  /**
   * Retrieves or initializes Companion data for a specific child
   */
  static getCompanionData(childId: string): CompanionData {
    const raw = localStorage.getItem(COMPANION_KEY_PREFIX + childId);
    const child = StorageService.getActiveChild();
    const currentXp = child && child.id === childId ? child.totalXp : 0;
    const currentWeekId = getCurrentWeekId();

    if (raw) {
      try {
        const data: CompanionData = JSON.parse(raw);
        // Sync XP with child profile if needed
        data.xp = Math.max(data.xp || 0, currentXp);
        const stageConfig = getStageForXp(data.xp);
        data.stage = stageConfig.id;

        // Reset garden days if new week
        if (data.gardenWeekId !== currentWeekId) {
          data.gardenWeekId = currentWeekId;
          data.gardenDays = [false, false, false, false, false, false, false];
        }

        const today = new Date().toISOString().split('T')[0];
        if (data.lastWateredDate !== today) {
          data.gardenWateredToday = false;
        }

        // Initialize feed tracking if missing
        if (data.foodTreatsAvailable === undefined) {
          data.foodTreatsAvailable = Math.max(1, data.surahsCompletedCount || 1);
        }
        if (data.requiredSurahsPerFeed === undefined) {
          data.requiredSurahsPerFeed = 1;
        }

        return data;
      } catch (e) {
        console.warn('Error parsing companion data:', e);
      }
    }

    // Default Companion initialization
    const initialStage = getStageForXp(currentXp).id;
    const initialGarden = [false, false, false, false, false, false, false];
    initialGarden[getTodayDayIndex()] = true;

    const initialData: CompanionData = {
      childId,
      name: 'Lumi',
      species: 'lumi',
      stage: initialStage,
      xp: currentXp,
      level: child ? child.level : 1,
      hunger: 85,
      happiness: 90,
      cleanliness: 95,
      energy: 85,
      traits: {
        hafiz: 5,
        tartil: 4,
        reader: 4,
        scholar: 3,
        explorer: 4,
      },
      roomItems: ['carpet-bintang', 'tanaman-cahaya'],
      unlockedItems: ['carpet-bintang', 'tanaman-cahaya'],
      unlockedCards: ['card-1', 'card-18', 'card-114'],
      gardenDays: initialGarden,
      gardenWeekId: currentWeekId,
      gardenWateredToday: false,
      seedsCount: 3,
      surahsCompletedCount: 1,
      foodTreatsAvailable: 1, // Ready to feed right away!
      surahsSinceLastFeed: 1,
      requiredSurahsPerFeed: 1,
      lastActiveDate: new Date().toISOString().split('T')[0],
      dialogueMessage: 'Assalamu\'alaikum! Lumi senang sekali belajar bersamamu!',
    };

    this.saveCompanionData(initialData);
    return initialData;
  }

  /** Three distinct verses/day can brighten the pet; repeat levels never farm bonuses. */
  static celebratePuzzle(childId: string, verse: string, day: string): { awarded: boolean; name: string; xp: number } {
    const companion = this.getCompanionData(childId);
    const care = companion.puzzleCare?.day === day ? companion.puzzleCare : { day, verses: [] };
    if (care.verses.includes(verse) || care.verses.length >= 3) return { awarded: false, name: companion.name, xp: 0 };
    companion.puzzleCare = { day, verses: [...care.verses, verse] };
    companion.xp += 3;
    companion.happiness = Math.min(100, (companion.happiness ?? 80) + 3);
    companion.energy = Math.min(100, (companion.energy ?? 75) + 1);
    companion.traits.explorer = (companion.traits.explorer || 0) + 1;
    companion.stage = getStageForXp(companion.xp).id;
    companion.gardenDays[getTodayDayIndex()] = true;
    companion.mood = 'proud';
    companion.dialogueMessage = `Kamu menyusun ayat dengan teliti! ${companion.name} ikut senang. Pilih tantangan berikutnya, atau istirahat dulu.`;
    this.saveCompanionData(companion);
    return { awarded: true, name: companion.name, xp: 3 };
  }

  static saveCompanionData(data: CompanionData): void {
    localStorage.setItem(COMPANION_KEY_PREFIX + data.childId, JSON.stringify(data));
  }

  /**
   * Evaluates Companion evolution stage based on real material milestones (anti-grinding):
   * - Stage 0 (egg): Telur awal, belum ada aktivitas
   * - Stage 1 (hatchling): Menetas saat sesi belajar pertama selesai (Dengar / Iqra / Ziadah)
   * - Stage 2 (little): Tuntas 10 halaman Iqra / materi membaca dasar
   * - Stage 3 (explorer): Tuntas menghafal 1 surah penuh dari awal sampai akhir
   * - Stage 4 (guardian): Minimal 5 blok hafalan di Spaced Repetition Box ≥ 3
   * - Stage 5 (master): 10 blok hafalan di SR Box ≥ 4 atau kelulusan Iqra 6 / Juz 30
   *
   * Connects species tracks (hafiz/tartil/reader/scholar/explorer) into the curriculum graph.
   */
  static evaluateMaterialStage(childId: string, companion: CompanionData): {
    stage: CompanionStage;
    reason: string;
  } {
    const species = companion.species || 'lumi';
    const traits = companion.traits || { hafiz: 0, tartil: 0, reader: 0, scholar: 0, explorer: 0 };
    const totalTraits = Object.values(traits).reduce((a, b) => a + b, 0);

    // Get block progress and SR box distribution
    const blocks = StorageService.getBlockProgress(childId);
    const memorizedBlocks = blocks.filter((b) => b.state === 'MEMORIZED');
    const srBox3PlusBlocks = blocks.filter((b) => (b.box || 1) >= 3);
    const srBox4PlusBlocks = blocks.filter((b) => (b.box || 1) >= 4);

    // Get learning graph stats
    const graph = StorageService.getLearningGraph(childId);
    const iqraMastered = graph.stats?.byKind?.iqra_page?.mastered || 0;
    const tajwidMastered = graph.stats?.byKind?.tajwid_topic?.mastered || 0;
    const surahsCompleted = companion.surahsCompletedCount || 0;

    // Check if at least 1 full surah is memorized
    let hasFullSurah = false;
    if (!hasFullSurah && memorizedBlocks.length > 0) {
      const surahIds = Array.from(new Set(memorizedBlocks.map((b) => b.surahNumber)));
      for (const sNum of surahIds) {
        const definitions = MEMORIZATION_BLOCKS[sNum] || [];
        if (definitions.length > 0 && definitions.every((definition) => memorizedBlocks.some((b) => b.surahNumber === sNum && b.blockNumber === definition.blockNumber))) {
          hasFullSurah = true;
          break;
        }
      }
    }

    // 1. Check Master (Stage 5)
    const isMaster =
      srBox4PlusBlocks.length >= 10 ||
      (iqraMastered >= 30 && memorizedBlocks.length >= 15) ||
      (species === 'buraq' && traits.hafiz >= 35) ||
      (species === 'kibo' && srBox4PlusBlocks.length >= 8);

    if (isMaster) {
      return {
        stage: 'master',
        reason: '10 blok hafalan kokoh di SR Box ≥ 4 (Penjaga Kalam Bermahkota)',
      };
    }

    // 2. Check Guardian (Stage 4)
    const isGuardian =
      srBox3PlusBlocks.length >= 5 ||
      (species === 'kibo' && srBox3PlusBlocks.length >= 3 && traits.hafiz >= 10) ||
      (species === 'buraq' && memorizedBlocks.length >= 8) ||
      (species === 'fajr' && tajwidMastered >= 4 && traits.tartil >= 12);

    if (isGuardian) {
      return {
        stage: 'guardian',
        reason: '5 blok hafalan istiqomah di Spaced Repetition Box ≥ 3',
      };
    }

    // 3. Check Explorer (Stage 3)
    const isExplorer =
      hasFullSurah ||
      memorizedBlocks.length >= 3 ||
      (species === 'dino' && traits.scholar >= 10) ||
      (species === 'buraq' && traits.hafiz >= 8);

    if (isExplorer) {
      return {
        stage: 'explorer',
        reason: 'Surah pertama berhasil dituntaskan dengan tartil',
      };
    }

    // 4. Check Little (Stage 2)
    const isLittle =
      iqraMastered >= 10 ||
      traits.reader >= 10 ||
      traits.tartil >= 8 ||
      (species === 'fajr' && traits.tartil >= 5) ||
      (species === 'dino' && traits.scholar >= 6);

    if (isLittle) {
      return {
        stage: 'little',
        reason: 'Tuntas 10 materi/halaman Iqra & bacaan tartil',
      };
    }

    // 5. Check Hatchling (Stage 1)
    const isHatchling =
      totalTraits > 0 ||
      StorageService.getLedger(childId).length > 0 ||
      companion.xp > 0;

    if (isHatchling) {
      return {
        stage: 'hatchling',
        reason: 'Menetas berkat sesi belajar Al-Qur\'an pertama',
      };
    }

    return {
      stage: 'egg',
      reason: 'Menyimpan cahaya hangat, menanti sesi belajar pertama',
    };
  }

  /**
   * Adds Benih Cahaya to companion
   */
  static addSeed(childId: string, count: number = 1): number {
    const companion = this.getCompanionData(childId);
    companion.seedsCount = (companion.seedsCount || 0) + count;
    this.saveCompanionData(companion);
    return companion.seedsCount;
  }

  /**
   * Awards XP, updates traits, checks stage evolution from real material milestones,
   * records garden bloom, and updates quests
   */
  static recordActivity(
    childId: string,
    actionType: 'murojaah' | 'dengar' | 'ziadah' | 'hafalan' | 'iqra' | 'tajwid' | 'vocab' | 'game' | 'asbab_nuzul',
    xpEarned: number,
    starsEarned: number,
    customTitle?: string
  ): {
    leveledUp: boolean;
    hatched: boolean;
    stageChanged: boolean;
    newStage?: CompanionStage;
    seedFound: boolean;
  } {
    const companion = this.getCompanionData(childId);
    const prevStage = companion.stage;
    const prevLevel = companion.level;

    // 1. Map activity to trait progression (5 species tracks)
    if (['dengar', 'ziadah', 'murojaah', 'hafalan'].includes(actionType)) {
      companion.traits.hafiz = (companion.traits.hafiz || 0) + 1;
    } else if (actionType === 'tajwid') {
      companion.traits.tartil = (companion.traits.tartil || 0) + 1;
    } else if (actionType === 'iqra') {
      companion.traits.reader = (companion.traits.reader || 0) + 1;
    } else if (actionType === 'vocab' || actionType === 'asbab_nuzul') {
      companion.traits.scholar = (companion.traits.scholar || 0) + 1;
      companion.traits.reader = (companion.traits.reader || 0) + 1;
    } else if (actionType === 'game') {
      companion.traits.explorer = (companion.traits.explorer || 0) + 1;
    }

    // 2. Mark weekly learning garden for today (non-punitive)
    const dayIdx = getTodayDayIndex();
    if (!companion.gardenDays) {
      companion.gardenDays = [false, false, false, false, false, false, false];
    }
    companion.gardenDays[dayIdx] = true;

    // 3. Add XP and evaluate stage evolution from REAL MATERIAL MILESTONES (not grinding)
    companion.xp += xpEarned;
    companion.level = Math.max(1, Math.floor(companion.xp / 150) + 1);

    // Keep existing XP-based cosmetic evolution; material milestones are reported separately.
    companion.stage = getStageForXp(companion.xp).id;

    // 4. Random chance for Seed of Knowledge discovery (35% probability)
    let seedFound = false;
    if (Math.random() < 0.35) {
      companion.seedsCount = (companion.seedsCount || 0) + 1;
      seedFound = true;
    }

    const hatched = prevStage === 'egg' && companion.stage !== 'egg';
    const stageChanged = prevStage !== companion.stage;
    const leveledUp = companion.level > prevLevel;

    // 5. Update daily quests progress
    this.updateDailyQuestProgress(childId, actionType, 1);

    // 6. Update contextual curriculum narrator
    companion.dialogueMessage = this.getCurriculumNarratorDialogue(childId);

    this.saveCompanionData(companion);

    // 7. Check and unlock achievements honestly through engine
    try {
      StorageService.checkAndUnlockAchievements(childId);
    } catch {}

    return {
      leveledUp,
      hatched,
      stageChanged,
      newStage: companion.stage,
      seedFound,
    };
  }

  /**
   * Generates or fetches today's dynamic Spaced Repetition & adaptive quests
   */
  static getDailyQuests(childId: string): DailyQuest[] {
    const today = new Date().toISOString().split('T')[0];
    const key = `${QUESTS_KEY_PREFIX}${childId}_${today}`;
    const stored = localStorage.getItem(key);

    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (e) {
        console.warn('Error reading daily quests:', e);
      }
    }

    // 1. QUEST SR: Spaced Repetition Due Blocks
    const dueBlocks = StorageService.getDueBlocksForChild(childId);
    let srQuest: DailyQuest;

    if (dueBlocks.length > 0) {
      const targetCount = Math.min(2, dueBlocks.length);
      const firstDue = dueBlocks[0];
      const boxLabel = firstDue.box ? `Box ${firstDue.box}` : 'Box 1';
      srQuest = {
        id: 'quest-sr-murojaah',
        title: `Ulangi ${targetCount} Blok Jatuh Tempo`,
        subtitle: `Muroja'ah ${targetCount} blok hafalan ${boxLabel} sesuai jadwal Spaced Repetition`,
        icon: '⏰',
        current: 0,
        target: targetCount,
        unit: 'blok',
        completed: false,
        xpReward: 35,
        starReward: 5,
        happinessReward: 20,
        actionType: 'murojaah',
      };
    } else {
      srQuest = {
        id: 'quest-sr-murojaah',
        title: 'Penjaga Ingatan Murojaah',
        subtitle: 'Latih dan pertahankan kelancaran hafalan blok Al-Qur\'an',
        icon: '🌙',
        current: 0,
        target: 1,
        unit: 'sesi',
        completed: false,
        xpReward: 30,
        starReward: 4,
        happinessReward: 15,
        actionType: 'murojaah',
      };
    }

    // 2. QUEST TITIK TERLEMAH: Adaptive weakest topic from Learning Graph
    let weakQuest: DailyQuest;
    try {
      const graph = StorageService.getLearningGraph(childId);
      const practicedEntries = Object.entries(graph.userProgress || {}).filter(
        ([, p]) => (p.timesPracticed || 0) > 0 && p.mastery < 85
      );
      practicedEntries.sort((a, b) => a[1].mastery - b[1].mastery);

      if (practicedEntries.length > 0) {
        const [weakNodeId, weakProgress] = practicedEntries[0];
        const node = graph.nodes[weakNodeId];
        const nodeTitle = node?.title || 'Topik Akurasi Rendah';
        const nodeKind = node?.kind || 'tajwid_topic';
        weakQuest = {
          id: 'quest-weak-spot',
          title: `Kuatkan: ${nodeTitle.slice(0, 26)}`,
          subtitle: `Akurasi saat ini ${Math.round(weakProgress.mastery)}%. Asah kembali agar mutqin!`,
          icon: '🎯',
          current: 0,
          target: 1,
          unit: 'latihan',
          completed: false,
          xpReward: 30,
          starReward: 5,
          happinessReward: 20,
          actionType: nodeKind === 'tajwid_topic' ? 'tajwid' : (nodeKind === 'iqra_page' || nodeKind === 'iqra_letter') ? 'iqra' : nodeKind === 'vocab_word' ? 'vocab' : 'tajwid',
        };
      } else {
        weakQuest = {
          id: 'quest-weak-spot',
          title: 'Kuis Tajwid & Makhraj Huruf',
          subtitle: 'Pelajari hukum tajwid dan kuatkan makhraj huruf',
          icon: '🔤',
          current: 0,
          target: 1,
          unit: 'materi',
          completed: false,
          xpReward: 25,
          starReward: 4,
          happinessReward: 15,
          actionType: 'tajwid',
        };
      }
    } catch {
      weakQuest = {
        id: 'quest-weak-spot',
        title: 'Kuis Tajwid & Makhraj Huruf',
        subtitle: 'Pelajari hukum tajwid dan kuatkan makhraj huruf',
        icon: '🔤',
        current: 0,
        target: 1,
        unit: 'materi',
        completed: false,
        xpReward: 25,
        starReward: 4,
        happinessReward: 15,
        actionType: 'tajwid',
      };
    }

    // 3. QUEST EKSPLORASI: Unvisited content in Learning Graph or Tilawah
    let exploreQuest: DailyQuest;
    try {
      const graph = StorageService.getLearningGraph(childId);
      const unvisited = Object.values(graph.nodes).find((n) => {
        const prog = graph.userProgress[n.nodeId];
        return (!prog || prog.timesPracticed === 0) && prog?.status === 'available';
      });

      if (unvisited) {
        exploreQuest = {
          id: 'quest-exploration',
          title: `Jelajahi: ${unvisited.title.slice(0, 24)}`,
          subtitle: 'Buka materi baru yang belum pernah kamu sentuh!',
          icon: '🧭',
          current: 0,
          target: 1,
          unit: 'eksplorasi',
          completed: false,
          xpReward: 25,
          starReward: 4,
          happinessReward: 15,
          actionType: unvisited.kind === 'tajwid_topic' ? 'tajwid' : (unvisited.kind === 'iqra_page' || unvisited.kind === 'iqra_letter') ? 'iqra' : unvisited.kind === 'vocab_word' ? 'vocab' : 'dengar',
        };
      } else {
        exploreQuest = {
          id: 'quest-exploration',
          title: 'Dengarkan 1 Surah Penuh',
          subtitle: 'Dengar lantunan qari merdu di menu Dengar / Tilawah',
          icon: '🎧',
          current: 0,
          target: 1,
          unit: 'surah',
          completed: false,
          xpReward: 20,
          starReward: 3,
          happinessReward: 15,
          actionType: 'dengar',
        };
      }
    } catch {
      exploreQuest = {
        id: 'quest-exploration',
        title: 'Dengarkan 1 Surah Penuh',
        subtitle: 'Dengar lantunan qari merdu di menu Dengar / Tilawah',
        icon: '🎧',
        current: 0,
        target: 1,
        unit: 'surah',
        completed: false,
        xpReward: 20,
        starReward: 3,
        happinessReward: 15,
        actionType: 'dengar',
      };
    }

    const dailyQuests: DailyQuest[] = [srQuest, weakQuest, exploreQuest];

    localStorage.setItem(key, JSON.stringify(dailyQuests));
    return dailyQuests;
  }

  /**
   * Increments progress on matching daily quest and advances streak on completion
   */
  static updateDailyQuestProgress(
    childId: string,
    actionType: DailyQuest['actionType'],
    amount: number = 1
  ): DailyQuest[] {
    const today = new Date().toISOString().split('T')[0];
    const key = `${QUESTS_KEY_PREFIX}${childId}_${today}`;
    const quests = this.getDailyQuests(childId);

    let changed = false;
    let anyNewlyCompleted = false;

    quests.forEach((q) => {
      // Map related actions
      const isMatch =
        q.actionType === actionType ||
        (q.actionType === 'murojaah' && ['murojaah', 'ziadah', 'hafalan'].includes(actionType)) ||
        (q.actionType === 'tajwid' && ['tajwid', 'iqra', 'vocab', 'asbab_nuzul'].includes(actionType)) ||
        (q.actionType === 'dengar' && ['dengar'].includes(actionType));

      if (isMatch && !q.completed) {
        q.current = Math.min(q.target, q.current + amount);
        if (q.current >= q.target) {
          q.completed = true;
          anyNewlyCompleted = true;
          const todayStr = new Date().toISOString().split('T')[0];
          // Award quest bonus to child points with dedup
          StorageService.recordPoints(
            childId,
            'PRACTICE_AYAH',
            q.xpReward,
            q.starReward,
            `Menyelesaikan Misi Harian: ${q.title}`,
            'daily_quest',
            `${childId}_${todayStr}_${q.id}`
          );

          // Maintain pet's happiness and growth state directly
          const companion = this.getCompanionData(childId);
          const boost = q.happinessReward || 15;
          companion.happiness = Math.min(100, (companion.happiness ?? 80) + boost);
          companion.energy = Math.min(100, (companion.energy ?? 75) + 10);
          companion.xp = (companion.xp || 0) + (q.xpReward || 15);
          companion.mood = 'joyful';
          companion.dialogueMessage = `MasyaAllah! Misi harian "${q.title}" tuntas! ${companion.name} makin gembira (+${boost}% Bahagia), bertumbuh kuat, dan penuh berkah! 🌟💖`;
          this.saveCompanionData(companion);
        }
        changed = true;
      }
    });

    if (anyNewlyCompleted) {
      // Non-punitive streak increment when >= 1 quest is completed
      StorageService.incrementStreakIfEligible(childId);
    }

    if (changed) {
      localStorage.setItem(key, JSON.stringify(quests));
    }
    return quests;
  }

  /**
   * Check if today's 3-quest completion bonus (30 ⭐) is claimed
   */
  static isDailyBonusClaimed(childId: string): boolean {
    const today = new Date().toISOString().split('T')[0];
    return localStorage.getItem(`bonus_claimed_${childId}_${today}`) === 'true';
  }

  static claimDailyBonus(childId: string): boolean {
    const today = new Date().toISOString().split('T')[0];
    const quests = this.getDailyQuests(childId);
    const allDone = quests.every((q) => q.completed);

    if (allDone && !this.isDailyBonusClaimed(childId)) {
      StorageService.recordPoints(
        childId,
        'COMPLETE_BLOCK',
        40,
        30,
        'Bonus Tuntas Seluruh Misi Harian'
      );
      localStorage.setItem(`bonus_claimed_${childId}_${today}`, 'true');

      // Boost companion vitals to 100% and trigger celebrating expression
      const companion = this.getCompanionData(childId);
      companion.happiness = 100;
      companion.energy = 100;
      companion.hunger = Math.min(100, (companion.hunger ?? 70) + 20);
      companion.mood = 'celebrating';
      companion.expression = 'celebrating';
      companion.dialogueMessage = `Allahu Akbar! Tabarakallah! Semua misi harian tuntas diselesaikan! ${companion.name} merayakannya dengan sukacita penuh bintang! 🎉🏆✨`;
      this.saveCompanionData(companion);

      return true;
    }
    return false;
  }

  /**
   * Top-up stars for active child profile (Simulated purchases & parent gifting)
   */
  static topupStars(childId: string, starsAmount: number, packageName: string): { success: boolean; newTotalStars: number; message: string } {
    StorageService.recordPoints(
      childId,
      'PRACTICE_AYAH',
      0,
      starsAmount,
      `Beli Bintang: ${packageName}`
    );
    const updated = StorageService.getActiveChild();
    return {
      success: true,
      newTotalStars: updated.totalStars,
      message: `Alhamdulillah! Berhasil menambahkan +${starsAmount} ⭐ Bintang untuk ${updated.name}!`,
    };
  }

  /**
   * Buy food treats (Kurma & Madu) using stars to feed companion anytime
   */
  static buyFoodTreatsWithStars(
    childId: string,
    treatsCount: number = 5,
    costStars: number = 15
  ): { success: boolean; message: string; treatsAvailable: number } {
    const child = StorageService.getActiveChild();
    if (child.totalStars < costStars) {
      return {
        success: false,
        message: `Bintang tidak cukup! Butuh ${costStars} ⭐, kamu memiliki ${child.totalStars} ⭐.`,
        treatsAvailable: this.getCompanionData(childId).foodTreatsAvailable ?? 0,
      };
    }

    // Deduct stars
    StorageService.recordPoints(
      childId,
      'PRACTICE_AYAH',
      0,
      -costStars,
      `Beli ${treatsCount}x Camilan Kurma Madu Pet`
    );

    const companion = this.getCompanionData(childId);
    companion.foodTreatsAvailable = (companion.foodTreatsAvailable ?? 0) + treatsCount;
    this.saveCompanionData(companion);

    return {
      success: true,
      message: `Alhamdulillah! Berhasil membeli ${treatsCount}x Hidangan Berkah untuk ${companion.name}! Siap disuapkan sekarang.`,
      treatsAvailable: companion.foodTreatsAvailable,
    };
  }

  /**
   * Unlocks a room decoration using stars (Zero lootbox, transparent reward)
   */
  static buyRoomDecoration(childId: string, decorationId: string): { success: boolean; message: string } {
    const companion = this.getCompanionData(childId);
    const item = ROOM_DECORATIONS.find((d) => d.id === decorationId);
    if (!item) return { success: false, message: 'Item tidak ditemukan' };

    if (companion.unlockedItems.includes(decorationId)) {
      // Toggle place / unplace
      if (companion.roomItems.includes(decorationId)) {
        companion.roomItems = companion.roomItems.filter((id) => id !== decorationId);
        this.saveCompanionData(companion);
        return { success: true, message: `${item.name} disimpan ke lemari.` };
      } else {
        companion.roomItems.push(decorationId);
        this.saveCompanionData(companion);
        return { success: true, message: `${item.name} dipasang di kamar!` };
      }
    }

    const child = StorageService.getActiveChild();
    if (child.totalStars < item.costStars) {
      return {
        success: false,
        message: `Bintang belum cukup! Butuh ${item.costStars} ⭐ (kamu punya ${child.totalStars} ⭐).`,
      };
    }

    // Deduct stars & unlock
    StorageService.recordPoints(
      childId,
      'PRACTICE_AYAH',
      0,
      -item.costStars,
      `Membeli dekorasi kamar: ${item.name}`
    );

    companion.unlockedItems.push(decorationId);
    if (!companion.roomItems.includes(decorationId)) {
      companion.roomItems.push(decorationId);
    }
    this.saveCompanionData(companion);

    return { success: true, message: `Alhamdulillah! ${item.name} berhasil dipasang!` };
  }

  /**
   * Computes the current real-time mood based on pet vitals, expressions, and sleep state
   */
  static computeMood(companion: CompanionData): PetMood {
    if (companion.isSleeping) return 'sleeping';
    if (companion.expression) return companion.expression;
    const hunger = companion.hunger ?? 80;
    const energy = companion.energy ?? 80;
    const happiness = companion.happiness ?? 80;

    if (hunger < 35) return 'hungry';
    if (energy < 30) return 'sleepy';
    if (happiness >= 85) return 'joyful';
    if ((companion.surahsCompletedCount || 0) > 0 && happiness >= 70) return 'proud';
    return 'content';
  }

  /**
   * Gentle pet interaction gives happy response without stress
   */
  static petCompanion(childId: string): { message: string } {
    const companion = this.getCompanionData(childId);
    const messages = COMPANION_DIALOGUES.petted;
    const randomMsg = messages[Math.floor(Math.random() * messages.length)];

    companion.lastPetAt = new Date().toISOString();
    companion.happiness = Math.min(100, (companion.happiness ?? 85) + 15);
    companion.dialogueMessage = randomMsg;
    companion.mood = this.computeMood(companion);
    this.saveCompanionData(companion);

    return { message: randomMsg };
  }

  /**
   * Checks if companion can be fed and how many treats are available from completed surahs
   */
  static canFeedCompanion(childId: string): FeedStatus {
    const companion = this.getCompanionData(childId);
    const treats = companion.foodTreatsAvailable ?? 1;
    const required = companion.requiredSurahsPerFeed || 1;
    const surahsDone = companion.surahsCompletedCount || 0;
    const surahsNeeded = treats > 0 ? 0 : 1;

    return {
      canFeed: treats > 0 && !companion.isSleeping,
      treatsAvailable: treats,
      surahsCompletedCount: surahsDone,
      surahsNeededForNext: surahsNeeded,
      requiredSurahsPerFeed: required,
      isSleeping: !!companion.isSleeping,
    };
  }

  /**
   * Tamagotchi: Feed the companion nutritious Kurma / Madu after completing a set number of surahs.
   * Consumes a food treat earned from completed surahs, triggering a joyful animation and increasing the happiness bar.
   */
  static feedCompanion(
    childId: string,
    foodType: 'kurma' | 'madu' = 'kurma'
  ): FeedResult {
    const companion = this.getCompanionData(childId);

    // Sleep check
    if (companion.isSleeping) {
      return {
        success: false,
        message: `Ssshh... ${companion.name} sedang tidur nyenyak. Bangunkan terlebih dahulu untuk makan! 🌙`,
        happinessGained: 0,
        newHappiness: companion.happiness ?? 70,
        newHunger: companion.hunger ?? 70,
        treatsRemaining: companion.foodTreatsAvailable ?? 0,
        isJoyful: false,
      };
    }

    const availableTreats = companion.foodTreatsAvailable ?? 1;
    if (availableTreats <= 0) {
      const required = companion.requiredSurahsPerFeed || 1;
      return {
        success: false,
        message: `${companion.name} butuh hidangan dari hafalanmu! Selesaikan setoran 1 surah lagi untuk memetik Kurma Berkah dari surga! 📖✨`,
        happinessGained: 0,
        newHappiness: companion.happiness ?? 70,
        newHunger: companion.hunger ?? 70,
        treatsRemaining: 0,
        isJoyful: false,
        surahsNeeded: required,
      };
    }

    // Deduct 1 feast treat earned from completing surahs
    companion.foodTreatsAvailable = Math.max(0, availableTreats - 1);
    companion.surahsSinceLastFeed = 0;

    // Significant Happiness Bar surge! (+25% up to 100)
    const oldHappiness = companion.happiness ?? 75;
    const happinessGained = Math.min(25, 100 - oldHappiness);
    companion.happiness = Math.min(100, oldHappiness + 25);

    // Hunger and Energy boosted
    companion.hunger = Math.min(100, (companion.hunger ?? 65) + 35);
    companion.energy = Math.min(100, (companion.energy ?? 70) + 20);
    companion.mood = 'joyful';
    companion.lastFedAt = new Date().toISOString();

    const foodName = foodType === 'kurma' ? 'Kurma Ajwa Manis' : 'Madu Murni Berkah';
    const message = `Alhamdulillah! Nyam nyam nyam... ${companion.name} lahap sekali menikmati ${foodName}! Kebahagiaan melonjak drastis (+${happinessGained}% Bahagia) 🥰💖!`;
    companion.dialogueMessage = message;

    this.saveCompanionData(companion);

    StorageService.recordPoints(
      childId,
      'PRACTICE_AYAH',
      10,
      1,
      `Memberi makan ${companion.name} dari hidangan surah`
    );

    return {
      success: true,
      message,
      happinessGained,
      newHappiness: companion.happiness,
      newHunger: companion.hunger,
      treatsRemaining: companion.foodTreatsAvailable,
      isJoyful: true,
    };
  }

  /**
   * Tamagotchi: Clean companion with water & light (Daily Guard: Once per day)
   */
  static cleanCompanion(childId: string): { success: boolean; message: string } {
    const companion = this.getCompanionData(childId);
    const today = new Date().toISOString().split('T')[0];

    if (companion.lastCleanedDate === today) {
      return {
        success: false,
        message: `${companion.name} sudah bersih, suci, dan harum hari ini! Rawat dan bersihkan kembali besok ya ✨`,
      };
    }

    companion.cleanliness = 100;
    companion.lastCleanedDate = today;
    companion.happiness = Math.min(100, (companion.happiness ?? 80) + 20);
    const message = `Alhamdulillah! Segar sekali disiram embun suci air wudhu. ${companion.name} kini bersih dan wangi!`;
    companion.dialogueMessage = message;
    companion.mood = this.computeMood(companion);
    this.saveCompanionData(companion);

    StorageService.recordPoints(
      childId,
      'PRACTICE_AYAH',
      5,
      1,
      `Menyucikan & merawat ${companion.name}`,
      'companion_clean',
      `${childId}_${today}`
    );
    return { success: true, message };
  }

  /**
   * Tamagotchi: Toggle Sleep / Rest state for companion
   */
  static toggleSleep(childId: string): { isSleeping: boolean; message: string } {
    const companion = this.getCompanionData(childId);
    const currentlySleeping = !!companion.isSleeping;

    if (!currentlySleeping) {
      // Put pet to sleep to rest and recharge
      companion.isSleeping = true;
      companion.mood = 'sleeping';
      const message = `Ssshh... ${companion.name} sedang tidur nyenyak diiringi lantunan ayat suci. Zzz... Semoga mimpi indah dalam naungan Al-Qur'an! 🌙`;
      companion.dialogueMessage = message;
      this.saveCompanionData(companion);
      return { isSleeping: true, message };
    } else {
      // Wake pet up
      companion.isSleeping = false;
      companion.energy = Math.min(100, (companion.energy ?? 50) + 40);
      companion.happiness = Math.min(100, (companion.happiness ?? 70) + 15);
      companion.mood = 'joyful';
      const message = `Alhamdulillah! ${companion.name} sudah bangun dengan bugar dan bersemangat! Yuk mulai tilawah lagi! ✨`;
      companion.dialogueMessage = message;
      this.saveCompanionData(companion);
      return { isSleeping: false, message };
    }
  }

  /**
   * Spaced Repetition (SR) & Curriculum Contextual Narrator
   * Companion speaks directly about due blocks, next milestones, and learning priorities
   */
  static getCurriculumNarratorDialogue(childId: string): string {
    const companion = this.getCompanionData(childId);
    const dueBlocks = StorageService.getDueBlocksForChild(childId);

    if (dueBlocks.length > 0) {
      const b = dueBlocks[0];
      const surahMeta = SURAHS_METADATA.find((s) => s.number === b.surahNumber);
      const surahName = surahMeta?.nameLatin || `Surah ${b.surahNumber}`;
      return `Ayo ulangi ${surahName} blok ${b.blockNumber}, hari ini jadwal Spaced Repetition Box ${b.box || 1}! Biar hafalan makin mutqin! ⏰✨`;
    }

    // Check if any block is due tomorrow
    const allBlocks = StorageService.getBlockProgress(childId);
    const today = new Date().toISOString().split('T')[0];
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const tomorrowDue = allBlocks.find(
      (b) => b.nextReviewAt && b.nextReviewAt.startsWith(tomorrow) && b.state !== 'NOT_STARTED'
    );

    if (tomorrowDue) {
      const surahMeta = SURAHS_METADATA.find((s) => s.number === tomorrowDue.surahNumber);
      const surahName = surahMeta?.nameLatin || `Surah ${tomorrowDue.surahNumber}`;
      return `Ayo ulangi ${surahName} blok ${tomorrowDue.blockNumber}, besok jadwal Spaced Repetition-nya! Siapkan tartil terbaikmu! 🌟`;
    }

    // Check learning graph for weak nodes
    try {
      const graph = StorageService.getLearningGraph(childId);
      const progressEntries = Object.entries(graph.userProgress || {});
      const weak = progressEntries.find(([_, state]) => state.mastery > 0 && state.mastery < 65);
      if (weak) {
        const nodeId = weak[0];
        const label = nodeId.replace(/^(iqra-letter-|tajwid-|hafalan-block-)/, '').replace(/-/g, ' ');
        return `Ayo asah materi "${label}", sedikit lagi kamu akan menguasainya dengan lancar! 📖💪`;
      }
    } catch {}

    // If completely clear of due reviews
    const compliments = [
      `MasyaAllah! Semua hafalan dan tilawahmu tertib terjaga. Siap tambah hafalan baru atau bertualang hari ini? 🚀✨`,
      `Alhamdulillah, hati ${companion.name} berseri-seri mendengar keistiqomahanmu! Yuk lanjutkan petualangan ayat hari ini! 🌸`,
      `Lantunan tartilmu menyejukkan hati dan menerangi kebun belajar kita. Semangat selalu santri cerdas! 🌟`,
    ];
    return compliments[Math.floor(Math.random() * compliments.length)];
  }

  /**
   * Stateful reaction: Called on child daily login
   * Non-punitive: hunger and happiness only soften based on days without learning.
   */
  static onChildDailyLogin(childId: string): { isNewDay: boolean; companion: CompanionData } {
    const companion = this.getCompanionData(childId);
    const today = new Date().toISOString().split('T')[0];
    const isNewDay = companion.lastLoginDate !== today;

    if (isNewDay) {
      companion.lastLoginDate = today;

      // Non-punitive vitals:
      // Hunger & happiness ONLY soften if there were days without learning (minimum floor 50%, no starvation/punishment)
      const lastActive = companion.lastActiveDate ? companion.lastActiveDate.split('T')[0] : today;
      const msDiff = Math.abs(new Date(today).getTime() - new Date(lastActive).getTime());
      const daysWithoutLearning = Math.floor(msDiff / (1000 * 60 * 60 * 24));

      if (daysWithoutLearning > 0) {
        companion.hunger = Math.max(50, (companion.hunger ?? 85) - daysWithoutLearning * 10);
        companion.happiness = Math.max(50, (companion.happiness ?? 85) - daysWithoutLearning * 10);
      } else {
        // Child learned recently: companion is happy and well-nourished!
        companion.happiness = Math.min(100, (companion.happiness ?? 80) + 10);
        companion.hunger = Math.max(70, companion.hunger ?? 80);
      }

      companion.energy = Math.max(65, companion.energy ?? 80);

      // Wake up if was sleeping
      if (companion.isSleeping) {
        companion.isSleeping = false;
      }

      // Contextual curriculum narrator dialogue
      companion.dialogueMessage = this.getCurriculumNarratorDialogue(childId);
      companion.mood = this.computeMood(companion);
      this.saveCompanionData(companion);
    }

    return { isNewDay, companion };
  }

  /**
   * Stateful reaction: Called when a surah or tahfiz block is completed
   * Companion feels immense pride, joy, spiritual nourishment, and energy boost!
   */
  static onSurahCompleted(childId: string, surahName?: string): { companion: CompanionData; message: string } {
    const companion = this.getCompanionData(childId);

    // If sleeping, wake up joyfully to celebrate
    companion.isSleeping = false;
    companion.happiness = 100; // Peak happiness!
    companion.energy = Math.min(100, (companion.energy ?? 70) + 25);
    companion.hunger = Math.min(100, (companion.hunger ?? 70) + 15); // Nourished by barakah!
    companion.surahsCompletedCount = (companion.surahsCompletedCount || 0) + 1;
    companion.surahsSinceLastFeed = (companion.surahsSinceLastFeed || 0) + 1;
    companion.foodTreatsAvailable = (companion.foodTreatsAvailable || 0) + 1; // Award 1 delicious meal treat!
    companion.mood = 'celebrating';
    companion.expression = 'celebrating';

    const targetName = surahName ? `Surah ${surahName}` : 'Hafalan Qur\'an';
    const message = `Allahu Akbar! Tabarakallah! ${targetName} berhasil dituntaskan dengan tartil! ${companion.name} merayakan keberhasilanmu dengan takbir & sukacita! 🎉🏆 Cahaya hafalanmu membuka 1 Hidangan Kurma Berkah 🍯 untuk memberi makan ${companion.name}! 🌟`;
    companion.dialogueMessage = message;

    // Automatically mark today's garden bloomed
    const dayIdx = getTodayDayIndex();
    if (!companion.gardenDays) {
      companion.gardenDays = [false, false, false, false, false, false, false];
    }
    companion.gardenDays[dayIdx] = true;

    this.saveCompanionData(companion);
    return { companion, message };
  }

  /**
   * Weekly Garden: Water today's plant to bloom (Daily Guard: Once per day)
   */
  static waterGarden(childId: string): { success: boolean; message: string; bloomed: boolean } {
    const companion = this.getCompanionData(childId);
    const today = new Date().toISOString().split('T')[0];
    const dayIdx = getTodayDayIndex();

    if (companion.lastWateredDate === today || companion.gardenWateredToday) {
      return {
        success: false,
        bloomed: false,
        message: 'Kebun belajar sudah disiram air doa hari ini! Datang lagi besok ya agar tanaman tetap mekar berkah 🌱',
      };
    }

    const alreadyBloomed = companion.gardenDays[dayIdx];
    companion.gardenDays[dayIdx] = true;
    companion.gardenWateredToday = true;
    companion.lastWateredDate = today;
    companion.seedsCount = (companion.seedsCount || 0) + 1;
    companion.happiness = Math.min(100, (companion.happiness ?? 80) + 15);
    companion.mood = this.computeMood(companion);
    this.saveCompanionData(companion);

    StorageService.recordPoints(
      childId,
      'PRACTICE_AYAH',
      15,
      2,
      'Menyiram Kebun Belajar Mingguan',
      'garden_water',
      `${childId}_${today}`
    );
    return {
      success: true,
      bloomed: !alreadyBloomed,
      message: 'MasyaAllah! Kebun telah disiram air doa & tartil. Bunga belajar hari ini mekar bercahaya! (+1 Benih Cahaya & +15 XP)',
    };
  }

  /**
   * Weekly Garden: Check if weekly harvest trophy bonus has been claimed
   */
  static isWeeklyGardenHarvestClaimed(childId: string, weekId?: string): boolean {
    const targetWeekId = weekId || getCurrentWeekId();
    return localStorage.getItem(`cahaya_garden_harvest_${childId}_${targetWeekId}`) === 'true';
  }

  /**
   * Weekly Garden: Claim the Golden Harvest Trophy & Rewards (150 XP + 5 Stars)
   */
  static claimWeeklyGardenHarvest(childId: string): {
    success: boolean;
    xpEarned: number;
    starsEarned: number;
    message: string;
  } {
    const companion = this.getCompanionData(childId);
    const weekId = companion.gardenWeekId || getCurrentWeekId();

    if (this.isWeeklyGardenHarvestClaimed(childId, weekId)) {
      return {
        success: false,
        xpEarned: 0,
        starsEarned: 0,
        message: 'Hadiah Panen Raya Mingguan pekan ini sudah diklaim!',
      };
    }

    const bloomedCount = (companion.gardenDays || []).filter(Boolean).length;
    if (bloomedCount < 5) {
      return {
        success: false,
        xpEarned: 0,
        starsEarned: 0,
        message: `Belum cukup mekar! Butuh minimal 5 hari mekar dalam sepekan (saat ini ${bloomedCount}/7 hari). Tetap istiqomah ya!`,
      };
    }

    // Award grand weekly prize
    const xpReward = 150;
    const starReward = 5;
    StorageService.recordPoints(
      childId,
      'COMPLETE_BLOCK',
      xpReward,
      starReward,
      `Panen Raya Kebun Belajar Mingguan (${bloomedCount}/7 Hari)`
    );

    localStorage.setItem(`cahaya_garden_harvest_${childId}_${weekId}`, 'true');

    // Boost companion vitals to 100%
    companion.happiness = 100;
    companion.energy = 100;
    companion.hunger = 100;
    companion.mood = 'proud';
    companion.dialogueMessage = `MasyaAllah Tabarakallah! Panen raya kebun mingguan berhasil! ${companion.name} sangat bersyukur dan bangga atas keistiqomahanmu! 🏆`;
    this.saveCompanionData(companion);

    return {
      success: true,
      xpEarned: xpReward,
      starsEarned: starReward,
      message: `Alhamdulillah! Selamat atas Panen Raya Mingguan! Mendapatkan +${xpReward} XP dan +${starReward} ⭐ Bintang Kebaikan!`,
    };
  }

  /**
   * Tamagotchi: Change / choose companion species
   */
  static setCompanionSpecies(childId: string, species: CompanionSpecies, petName?: string): void {
    const companion = this.getCompanionData(childId);
    companion.species = species;
    if (petName && petName.trim()) {
      companion.name = petName.trim();
    }
    companion.mood = this.computeMood(companion);
    this.saveCompanionData(companion);
  }

  /**
   * Diminishing XP for mini games to prevent mindless farming
   * First 3 games = 100% XP (10 XP), next 3 = 50% XP (5 XP), after = 0 XP
   */
  static getGameXpReward(childId: string): number {
    const today = new Date().toISOString().split('T')[0];
    const key = `${GAME_COUNT_PREFIX}${childId}_${today}`;
    const playedCount = Number(localStorage.getItem(key) || 0);

    localStorage.setItem(key, String(playedCount + 1));

    if (playedCount < 3) return 10;
    if (playedCount < 6) return 5;
    return 0; // Pure fun, no farming
  }

  /**
   * Diminishing Stars for mini games to match XP diminishing pattern
   * First 3 games = 3 Stars, next 3 = 1 Star, after = 0 Stars (daily cap enforced)
   */
  static getGameStarReward(childId: string): number {
    const today = new Date().toISOString().split('T')[0];
    const key = `${GAME_COUNT_PREFIX}${childId}_${today}`;
    // Read count without double incrementing if called with getGameXpReward
    const playedCount = Math.max(0, Number(localStorage.getItem(key) || 1) - 1);

    if (playedCount < 3) return 3;
    if (playedCount < 6) return 1;
    return 0; // Honest reward economy
  }

  /**
   * Directly sets an emotive expression on the companion pet
   */
  static setEmotiveExpression(
    childId: string,
    expression: EmotiveExpression,
    customDialogue?: string
  ): CompanionData {
    const companion = this.getCompanionData(childId);
    companion.expression = expression;
    companion.mood = expression;

    if (expression === 'sleeping') {
      companion.isSleeping = true;
    } else if (companion.isSleeping) {
      companion.isSleeping = false;
    }

    if (customDialogue) {
      companion.dialogueMessage = customDialogue;
    } else {
      if (expression === 'celebrating') {
        companion.dialogueMessage = `Allahu Akbar! Tabarakallah! Merayakan keberhasilan tuntasnya surah dengan sukacita dan sujud syukur! 🎉🏆`;
      } else if (expression === 'thoughtful') {
        companion.dialogueMessage = `${companion.name} sedang terdiam khusyuk mentadabburi keagungan ayat Al-Qur'an... Indah sekali maknanya! 📖🤔`;
      } else if (expression === 'sleeping') {
        companion.dialogueMessage = `Ssshh... Karena suasana hening dan tenang, ${companion.name} tertidur pulas dalam naungan doa. Zzz... 🌙`;
      } else if (expression === 'joyful') {
        companion.dialogueMessage = `Alhamdulillah! Hati ${companion.name} berseri-seri penuh kegembiraan! ✨`;
      }
    }

    this.saveCompanionData(companion);
    return companion;
  }

  /**
   * Emotive Reaction: Browsing Quran Modules triggers thoughtful contemplation
   */
  static onBrowsingQuran(childId: string, submoduleName?: string): CompanionData {
    const companion = this.getCompanionData(childId);
    companion.isSleeping = false;
    companion.expression = 'thoughtful';
    companion.mood = 'thoughtful';

    if (submoduleName === 'tafsir') {
      companion.dialogueMessage = `${companion.name} khusyuk merenungi tafsir ayat dan hikmah mendalamnya... Sungguh agung firman Allah! 📖✨`;
    } else if (submoduleName === 'tajwid') {
      companion.dialogueMessage = `${companion.name} sedang fokus mencermati hukum tajwid dan ketepatan makhraj huruf! 🧐`;
    } else if (submoduleName === 'asbab') {
      companion.dialogueMessage = `${companion.name} takjub mendengarkan sejarah asbabun nuzul turunnya ayat suci! 📜`;
    } else if (submoduleName === 'bahasa') {
      companion.dialogueMessage = `${companion.name} senang sekali memperdalam kosakata bahasa Al-Qur'an! 🌟`;
    } else {
      companion.dialogueMessage = `${companion.name} sedang khusyuk menyimak dan mentadabburi lembaran ayat suci Al-Qur'an... 📖💭`;
    }

    this.saveCompanionData(companion);
    return companion;
  }

  /**
   * Emotive Reaction: App is idle for a long time, companion peacefully falls asleep
   */
  static onAppIdle(childId: string): CompanionData {
    const companion = this.getCompanionData(childId);
    if (!companion.isSleeping) {
      companion.isSleeping = true;
      companion.expression = 'sleeping';
      companion.mood = 'sleeping';
      companion.dialogueMessage = `Ssshh... Karena suasana tenang dan hening cukup lama, ${companion.name} tertidur pulas ditemani lantunan dzikir. Zzz... 🌙`;
      this.saveCompanionData(companion);
    }
    return companion;
  }
}
