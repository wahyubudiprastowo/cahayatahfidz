import React, { useEffect } from 'react';
import { Sparkles, Star, Award, CheckCircle2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import { StageConfig } from '../../types/companion';
import { Button } from '../common/Button';
import { CompanionSprite } from './CompanionSprite';

interface MilestoneCelebrationModalProps {
  isOpen: boolean;
  type: 'hatch' | 'stage_up' | 'level_up' | 'achievement' | 'duel_victory';
  stage?: StageConfig;
  level?: number;
  bonusStars?: number;
  bonusXp?: number;
  achievementTitle?: string;
  achievementDescription?: string;
  achievementIcon?: string;
  customBadgeText?: string;
  customQuote?: string;
  unlockedAbility?: string;
  actionButtonText?: string;
  onClose: () => void;
}

export const MilestoneCelebrationModal: React.FC<MilestoneCelebrationModalProps> = ({
  isOpen,
  type,
  stage,
  level = 1,
  bonusStars = 100,
  bonusXp = 50,
  achievementTitle,
  achievementDescription,
  achievementIcon = '🏆',
  customBadgeText,
  customQuote,
  unlockedAbility,
  actionButtonText,
  onClose,
}) => {
  // Fire synchronized festive confetti animation when modal opens
  useEffect(() => {
    if (isOpen) {
      try {
        confetti({
          particleCount: 80,
          spread: 85,
          origin: { y: 0.6 },
          colors: ['#08B9EF', '#FFD83E', '#81E850', '#FF7A50', '#A855F7'],
        });

        const timer1 = setTimeout(() => {
          confetti({
            particleCount: 45,
            angle: 60,
            spread: 60,
            origin: { x: 0.05, y: 0.65 },
            colors: ['#FFD83E', '#81E850', '#08B9EF'],
          });
        }, 200);

        const timer2 = setTimeout(() => {
          confetti({
            particleCount: 45,
            angle: 120,
            spread: 60,
            origin: { x: 0.95, y: 0.65 },
            colors: ['#FFD83E', '#81E850', '#08B9EF'],
          });
        }, 400);

        return () => {
          clearTimeout(timer1);
          clearTimeout(timer2);
        };
      } catch (e) {
        // Safe fallback in environments without canvas
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const title =
    customBadgeText ||
    (type === 'hatch'
      ? '🎉 TELUR TELAH MENETAS!'
      : type === 'stage_up'
      ? '🌟 EVOLUSI SAHABAT CAHAYA!'
      : type === 'achievement'
      ? '🏆 PENCAPAIAN BARU TERBUKA!'
      : type === 'duel_victory'
      ? '🏆 KEMENANGAN DUEL SANTRI!'
      : '✨ LEVEL UP! MAKIN MAHIR!');

  const isCustomGraphic = type === 'achievement' || type === 'duel_victory';
  const effectiveQuote =
    customQuote ||
    (type === 'duel_victory'
      ? '“Barakallahu fiik! Kemenangan sejati adalah bertambahnya ilmu, adab, dan ukhuwah persaudaraan.”'
      : type === 'achievement'
      ? '“Barakallahu fiik! Setiap ayat yang kamu pelajari dan amalkan menjadi lentera keberkahan di dunia dan akhirat.”'
      : `"${stage?.storyQuote || 'Alhamdulillah atas kemajuan belajarmu!'}"`);

  const effectiveAbility = unlockedAbility || stage?.unlockedAbility;
  const buttonLabel =
    actionButtonText ||
    (type === 'duel_victory'
      ? 'Alhamdulillah! Lihat Hasil Tanding'
      : 'Alhamdulillah! Lanjut Belajar');

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-gradient-to-b from-white via-cyan-50/50 to-white rounded-3xl p-5 sm:p-6 shadow-2xl border-4 border-[#FFD83E] text-center space-y-4 max-h-[90dvh] overflow-y-auto my-4 animate-in zoom-in-95 duration-200 relative">
        {/* Decorative rays */}
        <div className="absolute -top-12 -left-12 w-32 h-32 bg-amber-300/20 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 -right-12 w-32 h-32 bg-cyan-300/20 rounded-full blur-2xl pointer-events-none" />

        {/* Header Badge */}
        <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-black border border-amber-300/60 shadow-xs">
          <Sparkles size={14} className="fill-current text-amber-500 animate-pulse" />
          <span>{title}</span>
        </div>

        {/* Animated Avatar Icon or Achievement / Victory Icon */}
        <div className="py-2 flex flex-col items-center justify-center">
          {isCustomGraphic ? (
            <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500 flex items-center justify-center text-5xl shadow-xl shadow-amber-500/30 animate-bounce border-3 border-white">
              <span>{achievementIcon}</span>
            </div>
          ) : stage ? (
            <div className="animate-bounce filter drop-shadow-xl inline-block">
              <CompanionSprite stage={stage.id} mood="celebrating" size={135} />
            </div>
          ) : (
            <div className="text-6xl animate-bounce">✨</div>
          )}

          <h2 className="text-xl font-black text-[#164C68] font-heading mt-3">
            {isCustomGraphic ? achievementTitle : `${stage?.name || 'Sahabat'} (Tingkat ${level})`}
          </h2>
          <p className="text-xs text-[#08B9EF] font-bold mt-0.5">
            {isCustomGraphic ? achievementDescription : stage?.subtitle}
          </p>
        </div>

        {/* Story Quote / Lore / Sportsmanship Wisdom */}
        <div className="bg-white border border-[#C9E1ED] rounded-2xl p-3 shadow-xs text-xs text-[#164C68] font-semibold italic leading-relaxed">
          {effectiveQuote}
        </div>

        {/* Unlocked Reward Box */}
        <div className="bg-gradient-to-r from-amber-50 to-cyan-50 border border-amber-200 rounded-2xl p-3.5 space-y-1.5 text-xs text-left">
          <div className="flex items-center gap-1.5 font-bold text-amber-900">
            <Award size={16} className="text-amber-500" />
            <span>{type === 'achievement' ? 'PENCAPAIAN BELAJAR:' : 'HADIAH & BONUS TERCATAT:'}</span>
          </div>
          {effectiveAbility && (
            <p className="text-[11px] text-[#164C68] font-medium">
              {effectiveAbility}
            </p>
          )}
          {(bonusStars > 0 || bonusXp > 0) && <div className="flex items-center justify-between text-[11px] font-black text-amber-800 pt-1 border-t border-amber-200/50">
            <span className="flex items-center gap-1">
              <Star size={14} className="fill-amber-400 text-amber-500" />
              <span>+{bonusStars} ⭐ Bintang</span>
            </span>
            <span className="text-cyan-700 font-bold">+{bonusXp} XP</span>
          </div>}
        </div>

        <Button
          variant="primary"
          size="lg"
          fullWidth
          onClick={onClose}
          icon={<CheckCircle2 size={18} />}
        >
          {buttonLabel}
        </Button>
      </div>
    </div>
  );
};
