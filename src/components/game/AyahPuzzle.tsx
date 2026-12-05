import { readPuzzleBookmark, savePuzzleBookmark, clearPuzzleBookmark } from '../../services/puzzleBookmark';
import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { usePuzzleDrag } from './usePuzzleDrag';
import { createPortal } from 'react-dom';
import { AyahData } from '../../types';
import { getSurahAyahs, sanitizeWords, toArabicNumeral } from '../../data/quranData';
import { SURAHS_METADATA } from '../../data/surahsMetadata';
import { StorageService } from '../../services/storageService';
import { PuzzleAchievements, loadPuzzleJourney } from './PuzzleAchievements';
import { CompanionService } from '../../services/companionService';
import { getCompanionAssetSrc } from '../companion/assetCatalog';
import { puzzleNextChallenge, puzzleDay, recordPuzzleCompletion, PUZZLE_BADGES, PUZZLE_DAILY_TARGET } from '../../services/puzzleJourney';
import { PuzzleCelebration, type PuzzleRewardMoment } from './PuzzleCelebration';
import { useAppAuth } from '../auth/ClerkAuthContext';
import { getVerifiedAccountTier } from '../../services/accountAccess';
import { hasWordHint, practicePages, puzzleRewardId, PuzzleLevel, wordChoices, readPuzzleHearts, savePuzzleHearts, PUZZLE_HEARTS, RECOVERY_TARGET, RECOVERY_HEARTS } from '../../services/ayahPuzzle';
import { getAgeTierConfig, getStoredGradeYear } from '../../services/ageCurriculumService';

const stripHarakat = (text: string) => text.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');

export function AyahPuzzle({ childId, onClose }: { childId: string; onClose: () => void }) {
  const { isLoaded, isSignedIn, userId } = useAppAuth();
  const tier = getVerifiedAccountTier(isLoaded && isSignedIn, userId, StorageService.getUserAccount());
  const allowed = useMemo(() => SURAHS_METADATA.filter(s => StorageService.isSurahUnlockedForTahfiz(s.number, tier)), [tier]);
  const [bookmark] = useState(() => readPuzzleBookmark(childId));
  const [journey, setJourney] = useState(() => loadPuzzleJourney(childId));
  const [surah, setSurah] = useState(() => bookmark && allowed.some(s => s.number === bookmark.surah) ? bookmark.surah : journey.last && allowed.some(s => s.number === journey.last?.surah) ? journey.last.surah : allowed.some(s => s.number === 78) ? 78 : 114);
  const [level, setLevel] = useState<PuzzleLevel>(() => bookmark?.level || journey.last?.level || 1);
  const [petPraise, setPetPraise] = useState<{ name: string; awarded: boolean; xp: number } | null>(null);
  const [celebration, setCelebration] = useState<PuzzleRewardMoment | null>(null);
  const rewardSequence = useRef(0);
  const clearCelebration = useCallback(() => setCelebration(null), []);
  const [newBadge, setNewBadge] = useState('');
  const [rounds, setRounds] = useState<AyahData[]>([]);
  const [round, setRound] = useState(0);
  const [placed, setPlaced] = useState<number[]>([]);
  const [choices, setChoices] = useState<number[]>([]);
  const [fetching, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [reward, setReward] = useState<number | null>(null);
  const [solved, setSolved] = useState<Record<number, boolean>>({});
  const [profile, setProfile] = useState(() => StorageService.getActiveChild());
  const ageTier = getAgeTierConfig(getStoredGradeYear(childId, profile?.age, profile?.learningLevel));
  const [sansHarakat, setSansHarakat] = useState<boolean>(() => ageTier.difficulty.sansHarakatOption);
  const [settings, setSettings] = useState(false);
  const [mission, setMission] = useState(false);
  const [missionStep, setMissionStep] = useState(0);
  const [missionFeedback, setMissionFeedback] = useState('');
  const [hearts, setHearts] = useState(() => readPuzzleHearts(childId));
  const [wrongIds, setWrongIds] = useState<number[]>([]);
  const [bismillah, setBismillah] = useState('');
  const heartsRef = useRef(hearts);
  const wrongRef = useRef(new Set<number>());
  const missionRef = useRef({ active: false, step: 0 });
  const progress = useRef<{ placed: number[]; locked: boolean }>({ placed: [], locked: false });
  const gameRoot = useRef<HTMLElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const choiceTray = useRef<HTMLDivElement>(null);
  const [choiceColumns, setChoiceColumns] = useState(2);
  const ayah = rounds[round];
  const tokenized = useMemo(() => new Map(rounds.map(a => [a.ayahNumber, sanitizeWords(a.words, a.arabicText).map(w => w.arabic)])), [rounds]);
  const words = tokenized.get(ayah?.ayahNumber) || [];
  const pages = useMemo(() => practicePages(rounds, a => tokenized.get(a.ayahNumber)?.length || 0), [rounds, tokenized]);
  const pageIndex = Math.max(0, pages.findIndex(page => page.some(a => a.ayahNumber === ayah?.ayahNumber)));
  const boardAyahs = pages[pageIndex] || [];
  const meta = SURAHS_METADATA.find(s => s.number === surah);
  const [loadedFor, setLoadedFor] = useState('');
  const contextKey = `${childId}:${surah}:${level}:${tier}`;
  const loading = !error && (fetching || loadedFor !== contextKey);
  const recoveryChoices = useMemo(() => wordChoices(words, Array.from({ length: missionStep % Math.max(1, words.length) }, (_, i) => i)), [words, missionStep]);
  const missionTarget = words[missionStep % Math.max(1, words.length)];
  const drag = usePuzzleDrag({ root: gameRoot, enabled: !loading && !error && !settings && !mission && hearts > 0 && reward === null,
    context: `${contextKey}:${ayah?.ayahNumber}:${placed.length}:${settings}:${mission}:${hearts === 0}`,
    onDrop: choose, onReturn: () => setFeedback('Kartumu kembali. Seret ke kotak emas, atau ketuk kartunya. Tidak ada hati yang berkurang.') });

  function commitHearts(value: number) {
    let persisted = true;
    try { heartsRef.current = savePuzzleHearts(childId, value); }
    catch { heartsRef.current = Math.max(0, Math.min(PUZZLE_HEARTS, value)); persisted = false; }
    setHearts(heartsRef.current);
    return persisted;
  }
  function reset(verse: AyahData) {
    progress.current = { placed: [], locked: false };
    wrongRef.current.clear();
    setWrongIds([]); setPlaced([]); setReward(null); setPetPraise(null); setCelebration(null); setFeedback(''); setNewBadge('');
    setChoices(wordChoices(sanitizeWords(verse.words, verse.arabicText).map(w => w.arabic), []));
  }
  useEffect(() => {
    heartsRef.current = readPuzzleHearts(childId);
    setHearts(heartsRef.current);
    setProfile(StorageService.getActiveChild());
  }, [childId]);
  useEffect(() => {
    if (!allowed.some(item => item.number === surah)) { setSurah(114); return; }
    let cancelled = false;
    setLoading(true); setError(''); setRounds([]); setSolved({});
    progress.current.locked = true;
    Promise.all([getSurahAyahs(surah), getSurahAyahs(1)]).then(([ayahs, opening]) => {
      if (cancelled) return;
      const valid = ayahs.filter(a => sanitizeWords(a.words, a.arabicText).length > 0);
      const items = [...valid].sort((a, b) => a.ayahNumber - b.ayahNumber);
      if (!items.length) throw new Error('Materi belum tersedia');
      setBismillah(opening.find(a => a.ayahNumber === 1)?.arabicText || '');
      const saved = loadPuzzleJourney(childId);
      const partial = readPuzzleBookmark(childId);
      const resumeIndex = partial?.surah === surah && partial.level === level ? items.findIndex(a => a.ayahNumber === partial.ayah && JSON.stringify(sanitizeWords(a.words, a.arabicText).map(w => w.arabic)) === JSON.stringify(partial.words)) : -1;
      const next = resumeIndex >= 0 ? resumeIndex : Math.max(0, items.findIndex(a => !saved.completed[`${surah}:${a.ayahNumber}:${level}`]));
      setJourney(saved);
      setSolved(Object.fromEntries(items.filter(a => saved.completed[`${surah}:${a.ayahNumber}:${level}`]).map(a => [a.ayahNumber, true])));
      setRounds(items); setRound(next); reset(items[next]); setLoadedFor(contextKey);
      if (resumeIndex >= 0 && partial) {
        progress.current = { placed: partial.placed, locked: false }; setPlaced(partial.placed);
        setChoices(wordChoices(partial.words, partial.placed)); setFeedback('Selamat kembali! Lanjutkan dari kata terakhirmu.');
      }
    }).catch(() => { if (!cancelled) setError('Ayat belum dapat dimuat. Periksa koneksi dan coba lagi.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [surah, level, childId, retry, allowed]);
  useEffect(() => {
    const back = (event: Event) => {
      event.preventDefault();
      if (mission) { missionRef.current.active = false; setMission(false); }
      else if (settings) setSettings(false);
      else onClose();
    };
    window.addEventListener('cahaya:android-back', back);
    return () => window.removeEventListener('cahaya:android-back', back);
  }, [onClose, mission, settings]);
  useEffect(() => {
    const container = paper.current;
    const target = container?.querySelector('[data-puzzle-active="true"] [data-filled="false"]');
    if (!container || !target) return;
    const p = container.getBoundingClientRect(), t = target.getBoundingClientRect();
    if (t.bottom > p.bottom - 12) container.scrollTop += t.bottom - p.bottom + 12;
    else if (t.top < p.top + 12) container.scrollTop -= p.top - t.top + 12;
  }, [ayah?.ayahNumber, loading, placed.length]);
  useEffect(() => {
    const tray = choiceTray.current;
    if (!tray) return;
    let cancelled = false;
    const context = document.createElement('canvas').getContext('2d');
    const fit = () => {
      const button = tray.querySelector('button');
      if (cancelled || !context || !button) return;
      const style = getComputedStyle(button);
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const widest = Math.max(...choices.map(id => context.measureText(words[id] || '').width));
      const capacity = Math.max(1, Math.floor((tray.clientWidth + 8) / (widest + 24)));
      // Keep four options balanced when long Quranic words need a second row.
      setChoiceColumns(capacity >= choices.length ? choices.length : Math.min(2, capacity));
    };
    fit();
    document.fonts?.ready.then(fit);
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', fit);
      return () => { cancelled = true; window.removeEventListener('resize', fit); };
    }
    const observer = new ResizeObserver(fit);
    observer.observe(tray);
    return () => { cancelled = true; observer.disconnect(); };
  }, [choices, words, hearts, loading, reward]);

  function choose(id: number) {
    if (!ayah || loading || !allowed.some(s => s.number === surah) || mission || heartsRef.current === 0 || progress.current.locked || wrongRef.current.has(id) || StorageService.getActiveChild().id !== childId) return;
    const current = progress.current.placed;
    if (current.includes(id)) return;
    if (words[id] !== words[current.length]) {
      wrongRef.current.add(id); setWrongIds([...wrongRef.current]);
      const savedHearts = commitHearts(heartsRef.current - 1);
      setFeedback((savedHearts ? '' : 'Penyimpanan hati gagal; periksa ruang perangkat sebelum keluar. ') + (heartsRef.current ? 'Belum tepat. Tarik napas, coba kata lain. Susunanmu tetap tersimpan.' : 'Hati habis. Ayo latihan pemulihan; susunanmu tidak hilang.'));
      return;
    }
    const next = [...current, id];
    progress.current = { placed: next, locked: next.length === words.length };
    wrongRef.current.clear(); setWrongIds([]);
    setPlaced(next); setFeedback(next.length % 3 === 0 ? 'Hebat, tiga kata sudah tersusun tepat!' : 'Tepat! Lanjutkan pelan-pelan.');
    setChoices(wordChoices(words, next));
    const persisted = savePuzzleBookmark(childId, { surah, level, ayah: ayah.ayahNumber, placed: next, words, random: false });
    if (!persisted) setFeedback('Kata tepat. Progres sementara belum dapat disimpan; periksa ruang perangkat.');
    if (next.length === words.length) {
      clearPuzzleBookmark(childId);
      setSolved(previous => ({ ...previous, [ayah.ayahNumber]: true }));
      let recordedPoints = 0;
      let storageFailed = false;
      let petBonus = { awarded: false, name: '', xp: 0 };
      let earnedBadges = '';
      try {
      const receipt = StorageService.recordPoints(childId, 'GAME', level * 5, 0,
        'Susun Ayat · ' + meta?.nameLatin + ' ' + ayah.ayahNumber + ' · Level ' + level,
        'ayah-puzzle', puzzleRewardId(childId, surah, ayah.ayahNumber, level));
      recordedPoints = receipt.points;
      } catch { storageFailed = true; }
      try {
        const result = recordPuzzleCompletion(childId, surah, ayah.ayahNumber, level);
        setJourney(result.data);
        petBonus = CompanionService.celebratePuzzle(childId, `${surah}:${ayah.ayahNumber}`, puzzleDay());
        setPetPraise(petBonus);
        earnedBadges = result.newlyUnlocked.map(id => PUZZLE_BADGES.find(b => b.id === id)?.title).join(' · ');
        setNewBadge(earnedBadges);
        window.dispatchEvent(new Event('cahaya:puzzle-progress'));
      } catch { storageFailed = true; }
      const updated = StorageService.getActiveChild();
      setReward(recordedPoints); setProfile(updated);
      setCelebration({ id: ++rewardSequence.current, xp: recordedPoints, petXp: petBonus.xp, petName: petBonus.name, badge: earnedBadges });
      setFeedback(updated.level > profile.level ? 'Mumtaz! Kamu naik ke level santri ' + updated.level + '.' :
        storageFailed ? 'Urutannya tepat! Penyimpanan belum berhasil. Periksa ruang perangkat sebelum keluar.' :
        recordedPoints ? 'Mumtaz! Urutan ayat tepat. +' + recordedPoints + ' XP' : 'Mumtaz, urutannya tepat! Latihanmu tetap berarti; XP sudah tercatat atau mencapai batas harian.');
      window.dispatchEvent(new Event('cahaya:points-updated'));
    }
  }
  function nextAyah() {
    const next = round + 1;
    if (next < rounds.length) { setRound(next); reset(rounds[next]); }
    else {
      const items = [...rounds].sort((a, b) => a.ayahNumber - b.ayahNumber);
      setSolved({}); setRounds(items); setRound(0); reset(items[0]);
    }
  }
  function openMission() {
    missionRef.current = { active: true, step: 0 };
    setMissionStep(0); setMissionFeedback(''); setMission(true);
  }
  function recover(id: number, renderedStep: number) {
    if (!missionRef.current.active || missionRef.current.step !== renderedStep || !words.length || StorageService.getActiveChild().id !== childId) return;
    if (words[id] !== words[renderedStep % words.length]) {
      setMissionFeedback('Belum sama. Lihat contohnya lagi; hati tidak berkurang di latihan ini.');
      return;
    }
    const next = renderedStep + 1;
    missionRef.current.step = next;
    setMissionStep(next); setMissionFeedback('Tepat, bagus!');
    if (next === RECOVERY_TARGET) {
      missionRef.current.active = false;
      const savedHearts = commitHearts(heartsRef.current + RECOVERY_HEARTS);
      setMission(false);
      wrongRef.current.clear(); setWrongIds([]);
      setFeedback(savedHearts ? 'Latihan pemulihan selesai! +2 hati. Lanjutkan dari kata yang tadi.' : 'Latihan selesai. Hati belum tersimpan; periksa ruang perangkat sebelum keluar.');
    }
  }
  const done = reward !== null;
  const challenge = puzzleNextChallenge(journey, surah, level);
  const pet = done ? CompanionService.getCompanionData(childId) : null;
  const fullSurah = rounds.length > 0 && rounds.every(a => solved[a.ayahNumber]);
  return createPortal(
    <section ref={gameRoot} role="dialog" aria-modal="true" aria-label="Susun Ayat Al-Qur’an" className="puzzle-playground fixed inset-0 z-[90] flex flex-col bg-[#cfe9f5] text-[#234e53] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="relative mx-auto flex h-full min-h-0 w-full max-w-4xl flex-col">
      <header className="flex shrink-0 items-center gap-2 px-2 pt-1">
        <button aria-label="Tutup Susun Ayat" onClick={onClose} className="h-11 w-11 shrink-0 rounded-xl bg-white/90 text-lg">×</button>
        <div className="min-w-0 flex-1 text-center">
          <h2 className="truncate text-sm font-bold">{meta?.nameLatin || 'Susun Ayat'} <span className="text-[11px] font-normal">· L{level}</span></h2>
          <p lang="ar" className="font-ayah-puzzle text-base leading-5">{meta?.nameArabic}</p>
        </div>
        <button aria-label="Pilihan permainan" onClick={() => setSettings(true)} className="h-11 w-11 shrink-0 rounded-xl bg-white/90 text-xl">⋯</button>
      </header>
      <div className="flex shrink-0 items-center gap-3 px-3">
        <button aria-label={'Kesempatan: ' + hearts + ' dari 5 hati. Buka misi pemulihan'} onClick={openMission} className="flex min-h-11 shrink-0 items-center gap-0.5">
          {Array.from({ length: PUZZLE_HEARTS }, (_, i) => <span aria-hidden="true" key={i} className={'text-xl leading-none ' + (i < hearts ? 'text-[#f36772]' : 'text-[#a9c8d1]')}>♥</span>)}
        </button>
        <div role="progressbar" aria-label="Progres ayat aktif" aria-valuemin={0} aria-valuemax={words.length || 1} aria-valuenow={placed.length} className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/70">
          <div className="h-full rounded-full bg-[#91bc35] transition-[width]" style={{ width: (words.length ? placed.length / words.length * 100 : 0) + '%' }} />
        </div>
        <span key={profile.totalXp} className="puzzle-xp-pulse shrink-0 rounded-full bg-white px-2 py-1 text-xs font-bold text-amber-700">★ {profile.totalXp} XP</span>
      </div>
      {celebration && <PuzzleCelebration moment={celebration} companion={pet ? {src: getCompanionAssetSrc(pet.species || 'lumi', pet.stage, 'proud'), name: pet.name} : undefined} onDone={clearCelebration} />}
      <div className="flex min-h-0 flex-1 flex-col [@media(max-height:500px)]:flex-row">
        <div className="mx-2 mb-1 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-t-[26px] rounded-b-xl border border-white/90 bg-[#fffef3] p-2 shadow-sm">
          <div className="shrink-0 rounded-2xl bg-[#91bb36] px-3 py-1 text-center text-white">
            <h3 lang="ar" className="font-ayah-puzzle text-xl leading-8">{meta?.nameArabic}</h3>
          </div>
          <div ref={paper} data-puzzle-paper className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3 pt-2">
            {loading ? <p role="status" className="py-6 text-center text-sm">ن · Memuat ayat…</p> : error ?
              <div role="alert" className="py-4 text-sm"><p>{error}</p><button className="mt-3 min-h-11 rounded-xl bg-sky-100 px-4" onClick={() => setRetry(v => v + 1)}>Coba lagi</button></div> :
              <div>
                {surah !== 1 && surah !== 9 && pageIndex === 0 && bismillah && <p dir="rtl" lang="ar" className="mb-2 text-center font-ayah-puzzle text-lg leading-9 text-emerald-800">{bismillah}</p>}
                <div dir="rtl" lang="ar" aria-label="Papan susun ayat" className="font-ayah-puzzle text-[clamp(18px,5vw,22px)] leading-[2.2] text-justify">
                  {boardAyahs.map(verse => {
                    const active = verse.ayahNumber === ayah?.ayahNumber;
                    const tokens = tokenized.get(verse.ayahNumber) || [];
                    return <span key={verse.ayahNumber} data-ayah-number={verse.ayahNumber} data-puzzle-active={active}>
                      {tokens.map((word, index) => {
                        const filled = active ? index < placed.length : !!solved[verse.ayahNumber];
                        const hint = hasWordHint(level, index);
                        const cursor = active && index === placed.length && !done;
                        return <React.Fragment key={index}>
                          <span data-puzzle-drop-target={cursor && !loading && hearts > 0 ? true : undefined} data-filled={active ? filled : undefined} data-hint={active ? !filled && hint : undefined} aria-label={filled || hint ? word : 'Kata ' + (index + 1) + ' belum diisi'}
                            className={'inline-block min-w-[1.4em] rounded border-b border-dashed px-0.5 align-baseline ' + (filled ? 'border-transparent text-emerald-900 ' + (active && index === placed.length - 1 ? 'puzzle-word-placed ' : '') : 'border-[#c5d3b5] ') + (cursor ? 'puzzle-drop-slot bg-[#ffe893] ring-1 ring-[#ead36c]' : '')}>
                            {filled ? (sansHarakat ? stripHarakat(word) : word) : hint ? <span className="text-[#536856] opacity-25">{sansHarakat ? stripHarakat(word) : word}</span> : <span className="inline-block w-[1.5em]" aria-hidden="true">&nbsp;</span>}
                          </span>{' '}
                        </React.Fragment>;
                      })}
                      <span className="mx-0.5 inline-block align-baseline text-sm text-[#77a83d]">﴿{toArabicNumeral(verse.ayahNumber)}﴾</span>{' '}
                    </span>;
                  })}
                </div>
              </div>}
          </div>
          <p className="shrink-0 text-center text-[10px] text-[#738273]">Halaman latihan {pageIndex + 1}/{pages.length || 1}{ayah ? ' · Ayat ' + ayah.ayahNumber : ''}</p>
        </div>
        <footer className="puzzle-choice-dock max-h-[45%] shrink-0 overflow-y-auto rounded-t-2xl bg-white/95 px-3 pb-2 pt-2 [@media(max-height:500px)]:w-[40%] [@media(max-height:500px)]:max-h-full [@media(max-height:500px)]:overflow-y-auto">
          <p role="status" aria-live="polite" className={'mb-2 text-xs leading-4 ' + (hearts === 0 ? 'text-rose-700' : 'text-[#3e655e]')}>
            {feedback || 'Seret kartu ke kotak emas, atau ketuk. Kamu pasti bisa!'}
          </p>
          {!loading && !error && (hearts === 0 ?
            <div className="space-y-1"><button onClick={openMission} className="min-h-12 w-full rounded-xl bg-[#83aa31] px-3 text-sm font-bold text-white">Misi pemulihan · +2 hati</button><button onClick={onClose} className="min-h-11 w-full text-xs">Istirahat dulu</button></div> :
            done ? <div className="space-y-2" data-puzzle-success>
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-amber-50 p-3">
                {pet && <img src={getCompanionAssetSrc(pet.species || 'lumi', pet.stage, 'proud')} alt={pet.name} className="h-12 w-12 shrink-0 object-contain" />}
                <div className="min-w-0"><h3 className="text-sm font-bold">{newBadge ? 'Koleksi baru terbuka!' : 'MasyaAllah, ayat tersusun!'}</h3><p className="mt-1 text-xs leading-5">{reward ? `+${reward} XP santri` : 'Latihan tercatat'}{petPraise?.awarded ? ` · +${petPraise.xp} XP ${petPraise.name}` : ''}</p><p className="text-[11px] leading-4">{petPraise?.name || 'Sahabatmu'} ikut bangga dengan ketelitianmu.</p></div>
              </div>
              <button onClick={nextAyah} className="min-h-12 w-full rounded-xl bg-[#83aa31] px-3 text-sm font-bold text-white">{round + 1 === rounds.length ? 'Latih kembali' : 'Ayat berikutnya →'}</button>
              <div className="rounded-xl bg-emerald-50 p-2 text-xs"><div className="flex justify-between gap-2 font-bold"><span>{challenge.title}</span><span>{challenge.completed}/{challenge.total}</span></div><div className="my-1 h-1.5 rounded-full bg-emerald-100"><div className="h-full rounded-full bg-emerald-500" style={{width: `${challenge.completed / challenge.total * 100}%`}} /></div><p>{challenge.description}</p></div>
              <p className="text-center text-xs font-bold text-emerald-800">✓ {rounds.every(a => solved[a.ayahNumber]) ? 'Susunan surah tuntas!' : 'Urutan ayat sudah tepat'}</p>
              {newBadge && <p role="status" className="text-center text-xs text-amber-800">🌱 Koleksi baru: {newBadge}</p>}
              <p className="text-center text-[11px]">{journey.today.ayahs.length >= PUZZLE_DAILY_TARGET ? 'Target hari ini selesai. Kamu boleh istirahat!' : `Misi hari ini: ${journey.today.ayahs.length}/${PUZZLE_DAILY_TARGET} ayat berbeda`}</p>
              {fullSurah && level < 3 && <button onClick={() => setLevel((level + 1) as PuzzleLevel)} className="min-h-11 w-full rounded-xl border border-emerald-300 px-3 text-xs font-bold">Tantangan L{level + 1} · petunjuk lebih sedikit</button>}
              {fullSurah && <button onClick={() => { const index = allowed.findIndex(s => s.number === surah); setSurah(allowed[(index + 1) % allowed.length].number); }} className="min-h-11 w-full rounded-xl border border-sky-200 px-3 text-xs font-bold">Jelajahi surah berikutnya →</button>}
              {journey.today.ayahs.length >= PUZZLE_DAILY_TARGET && <button onClick={onClose} className="min-h-11 w-full text-xs">Selesai untuk sekarang</button>}
            </div> :
              <div ref={choiceTray} dir="rtl" lang="ar" aria-label="Pilihan kata" className="grid gap-2" style={{ gridTemplateColumns: 'repeat(' + Math.max(1, choiceColumns) + ', minmax(0, 1fr))' }}>
                {choices.map((id, index) => <button key={id} {...drag.bind(id)} data-puzzle-choice={id} data-card-tone={index % 4} data-wrong={wrongIds.includes(id) || undefined} disabled={wrongIds.includes(id)}
                  className="puzzle-word-card relative min-h-14 rounded-2xl border-2 border-b-4 px-3 py-2 font-ayah-puzzle text-[clamp(16px,4.5vw,21px)] leading-relaxed text-[#315b50] disabled:opacity-35">
                  <svg aria-hidden="true" className="puzzle-card-grip" viewBox="0 0 12 12" width="10" height="10"><path d="M3 2v.1M8 2v.1M3 6v.1M8 6v.1M3 10v.1M8 10v.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                  {sansHarakat ? stripHarakat(words[id]) : words[id]}
                </button>)}
              </div>)}
        </footer>
      </div>
      {settings && <div role="dialog" aria-modal="true" aria-label="Pilihan Susun Ayat" className="absolute inset-0 z-20 flex items-end justify-center bg-slate-900/40 p-3 sm:items-center">
        <div className="max-h-[90%] w-full max-w-sm space-y-3 overflow-y-auto rounded-2xl bg-white p-4 text-sm">
          <div className="flex items-center justify-between"><h3 className="font-bold">Pilihan latihan</h3><button aria-label="Tutup pilihan" onClick={() => setSettings(false)} className="min-h-11 min-w-11 text-xl">×</button></div>
          <p className="text-xs font-semibold text-emerald-800">{tier === 'pro' ? 'PRO · 114 surah / 30 juz terbuka' : `${allowed.length} surah tersedia untuk ${tier === 'guest' ? 'Mode Tamu' : 'paket Free'}`}</p><label className="block">Surah<select aria-label="Surah permainan" value={surah} onChange={e => setSurah(Number(e.target.value))} className="mt-1 min-h-12 w-full rounded-xl border border-sky-200 px-2">{allowed.map(s => <option key={s.number} value={s.number}>{s.number}. {s.nameLatin}</option>)}</select></label>
          <label className="block">Tingkat petunjuk<select aria-label="Level petunjuk" value={level} onChange={e => setLevel(Number(e.target.value) as PuzzleLevel)} className="mt-1 min-h-12 w-full rounded-xl border border-sky-200 px-2"><option value={1}>1 · Semua samar</option><option value={2}>2 · Sebagian samar</option><option value={3}>3 · Tanpa petunjuk</option></select></label>
          <label className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 cursor-pointer">
            <span className="text-xs font-bold text-emerald-950">Mode Rasm Utsmani (Minim Harakat) · Tahun {ageTier.year}</span>
            <input type="checkbox" checked={sansHarakat} onChange={e => setSansHarakat(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
          </label>
          <p className="text-xs leading-5 text-emerald-800">Kartu pilihan kata selalu diacak. Urutan ayat tetap mengikuti surah.</p>
          <p className="text-xs leading-relaxed">Salah satu kata mengurangi satu hati. Misi mencocokkan 3 kata memulihkan 2 hati tanpa menghapus susunan. Hati berlaku untuk profil ini, termasuk setelah keluar atau mengganti tingkat.</p>
          <p className="text-xs leading-relaxed">Dapatkan hingga {level * 5} XP per ayat. XP sekali per ayat, tingkat, dan hari; mengikuti batas harian. Menyusun kata bukan penilaian bacaan atau bukti hafal.</p>
          <button onClick={() => setSettings(false)} className="min-h-12 w-full rounded-xl bg-[#83aa31] font-bold text-white">Lanjut belajar</button>
          <PuzzleAchievements childId={childId} />
        </div>
      </div>}
      {mission && <div role="dialog" aria-modal="true" aria-label="Misi pemulihan hati" className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/45 p-3">
        <div className="max-h-[95%] w-full max-w-sm space-y-3 overflow-y-auto rounded-2xl bg-[#fffef3] p-4 text-center">
          <h3 className="text-base font-bold">♥ Misi pemulihan</h3>
          {hearts >= PUZZLE_HEARTS ? <p className="text-sm">Hatimu masih lengkap. Selamat melanjutkan belajar!</p> : !words.length ? <p className="text-sm">Tunggu ayat selesai dimuat, lalu buka misi lagi.</p> : <>
            <p className="text-sm">Kenali 3 kata, dapatkan +2 hati. Tidak ada pengurangan hati di latihan ini.</p>
            <p className="text-xs">Langkah {missionStep + 1}/{RECOVERY_TARGET} · Pilih kata yang sama dengan contoh</p>
            <p aria-label="Contoh kata pemulihan" lang="ar" dir="rtl" className="rounded-xl bg-emerald-50 py-3 font-ayah-puzzle text-3xl leading-relaxed">{missionTarget}</p>
            <div dir="rtl" lang="ar" aria-label="Pilihan misi pemulihan" className="grid grid-cols-2 gap-2">{recoveryChoices.map(id => <button key={id} onClick={() => recover(id, missionStep)} className="min-h-14 rounded-xl border border-emerald-200 bg-white px-2 py-2 font-ayah-puzzle text-xl leading-relaxed">{words[id]}</button>)}</div>
            <p role="status" className="min-h-5 text-xs">{missionFeedback || 'Baca pelan, perhatikan bentuk katanya.'}</p>
          </>}
          <button onClick={() => { missionRef.current.active = false; setMission(false); }} className="min-h-11 w-full rounded-xl border border-[#c4d5cb] text-sm">Kembali ke halaman</button>
          <button onClick={onClose} className="min-h-11 w-full text-xs">Istirahat dulu</button>
        </div>
      </div>}
      </div>
    </section>, document.body);
}
