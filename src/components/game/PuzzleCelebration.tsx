import React, { useEffect } from 'react';

export interface PuzzleRewardMoment { id: number; xp: number; petXp: number; badge: string; petName: string }
/** Brief CSS-only acknowledgement, independent of the scroll position of the tray. */
export function PuzzleCelebration({ moment, companion, onDone }: { moment: PuzzleRewardMoment; companion?: { src: string; name: string }; onDone: () => void }) {
  useEffect(() => { const timer = setTimeout(onDone, 2600); return () => clearTimeout(timer); }, [moment.id, onDone]);
  return <div key={moment.id} data-puzzle-celebration className="pointer-events-none absolute left-1/2 top-24 z-10 w-[calc(100%_-_2rem)] max-w-xs -translate-x-1/2" role="status" aria-live="polite">
    <div className="puzzle-reward-enter relative rounded-2xl border-2 border-amber-200 bg-white/95 p-3 text-center text-[#234e53] shadow-lg">
      <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-amber-50 to-emerald-100">
        {companion ? <img src={companion.src} alt="" className="puzzle-pet-cheer h-14 w-14 object-contain" /> : <span aria-hidden="true" className="text-3xl">🌟</span>}
        <span aria-hidden="true" className="absolute -right-2 -top-1 text-2xl">{moment.badge ? '🏅' : '✦'}</span>
      </div>
      <p className="mt-1 text-sm font-bold">{moment.badge || 'MasyaAllah, susunanmu tepat!'}</p>
      <p className="mt-1 text-base font-black text-amber-700">{moment.xp > 0 ? `+${moment.xp} XP santri` : 'Latihan tercatat ✓'}</p>
      {companion && <p className="text-[11px] text-emerald-800">{companion.name} ikut bangga!</p>}
      {moment.petXp > 0 && <p className="text-xs font-bold text-emerald-700">+{moment.petXp} XP {moment.petName}</p>}
      {Array.from({length:8},(_,i)=><span key={i} aria-hidden="true" className="puzzle-reward-spark absolute left-1/2 top-1/2 text-sm" style={{'--spark-x':`${Math.cos(i*Math.PI/4)*110}px`,'--spark-y':`${Math.sin(i*Math.PI/4)*70}px`,color:['#f59e0b','#10b981','#38bdf8'][i%3]} as React.CSSProperties}>✦</span>)}
    </div>
  </div>;
}
