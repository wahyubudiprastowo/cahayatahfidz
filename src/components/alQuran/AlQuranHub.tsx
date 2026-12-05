import React from 'react';
import { BookOpen, BookMarked, Lightbulb, ChevronRight, Languages, Headphones, ScrollText } from 'lucide-react';

export type AlQuranSubmodule = 'iqra' | 'tajwid' | 'tilawah' | 'bahasa' | 'tafsir' | 'asbab' | null;

interface AlQuranHubProps {
  onSelectSubmodule: (mod: AlQuranSubmodule) => void;
  iqraProgressCount: number;
  tajwidProgressCount: number;
  vocabCount: number;
  storiesCount: number;
}

export const AlQuranHub: React.FC<AlQuranHubProps> = ({
  onSelectSubmodule,
  iqraProgressCount,
  tajwidProgressCount,
  vocabCount,
  storiesCount,
}) => {
  const cards = [
    { key: 'iqra' as const, title: "Iqra'", subtitle: 'belajar baca', level: 'Pemula', icon: <BookOpen size={54} />, stat: `${iqraProgressCount} halaman`, panel: 'from-[#eff9ff] to-[#e3f3ff]', iconBg: 'bg-[#d8edff]', iconColor: 'text-[#1976c9]', border: 'border-[#c6e7ff]', accent: 'text-[#1976c9]' },
    { key: 'tajwid' as const, title: 'Tajwid Dasar', subtitle: 'hukum bacaan', level: 'Pemula', icon: <BookOpen size={54} />, stat: `${tajwidProgressCount} materi`, panel: 'from-[#fff5f2] to-[#fff0ed]', iconBg: 'bg-[#ffe2d9]', iconColor: 'text-[#d85b37]', border: 'border-[#ffd9ce]', accent: 'text-[#d85b37]' },
    { key: 'tilawah' as const, title: 'Tilawah', subtitle: 'baca mushaf', level: 'Berkembang', icon: <BookMarked size={54} />, stat: 'Audio & mushaf', panel: 'from-[#effdfd] to-[#e4f8f7]', iconBg: 'bg-[#d1f3f0]', iconColor: 'text-[#198f8e]', border: 'border-[#c5efeb]', accent: 'text-[#198f8e]' },
    { key: 'bahasa' as const, title: "Bahasa Qur'an", subtitle: 'arti kata', level: 'Berkembang', icon: <Languages size={54} />, stat: `${vocabCount} kosakata`, panel: 'from-[#f7f2ff] to-[#f0eaff]', iconBg: 'bg-[#e5d8ff]', iconColor: 'text-[#7045d6]', border: 'border-[#dfd2ff]', accent: 'text-[#7045d6]' },
    { key: 'tafsir' as const, title: 'Tafsir', subtitle: 'makna ayat', level: 'Lanjutan', icon: <Lightbulb size={54} />, stat: 'Kisah & hikmah', panel: 'from-[#fffdf0] to-[#fff8d9]', iconBg: 'bg-[#fff0b3]', iconColor: 'text-[#c78916]', border: 'border-[#ffedac]', accent: 'text-[#b47a11]' },
    { key: 'asbab' as const, title: 'Asbab Nuzul', subtitle: 'waktu kejadian', level: 'Lanjutan', icon: <ScrollText size={54} />, stat: `${storiesCount} kisah`, panel: 'from-[#effdf9] to-[#e2f8f2]', iconBg: 'bg-[#ccefe4]', iconColor: 'text-[#2d9b8b]', border: 'border-[#c9eee4]', accent: 'text-[#2d9b8b]' },
  ];
  return (
    <div className="space-y-4 pb-[calc(6rem+env(safe-area-inset-bottom))] animate-in fade-in duration-200 sm:space-y-5">
      <div className="relative overflow-hidden rounded-3xl border border-cyan-100 bg-gradient-to-br from-[#e9fbff] via-white to-[#eef5ff] p-3.5 sm:rounded-[2rem] sm:p-5">
        <div className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-cyan-200/30 blur-2xl" />
        <div className="relative flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/icons/cahaya-tahfidz-logo.png"
              alt="Logo Cahaya Tahfidz"
              className="h-10 w-10 sm:h-12 sm:w-12 shrink-0 rounded-2xl bg-white p-1 object-contain shadow-md border border-cyan-100"
            />
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.16em] text-cyan-600 sm:text-[10px]">Ruang belajar Al-Qur'an</p>
              <h2 className="mt-1 text-[13px] font-extrabold text-[#164C68] font-heading sm:text-base">Mau belajar apa hari ini?</h2>
              <p className="mt-0.5 text-[10px] font-medium text-[#8C9BA7] sm:text-xs">Lanjutkan langkah kecilmu, satu kartu setiap hari.</p>
            </div>
          </div>
          <div className="hidden rounded-2xl border border-white/80 bg-white/70 px-3 py-2 text-right text-[10px] font-bold text-slate-500 shadow-sm sm:block">
            <span className="block text-lg font-black text-cyan-600">{iqraProgressCount + tajwidProgressCount}</span>
            progres tersimpan
          </div>
        </div>
      </div>

      {(['BELAJAR', 'BACA', 'PAHAMI'] as const).map((category, categoryIndex) => {
        const groups = categoryIndex === 0 ? cards.slice(0, 2) : categoryIndex === 1 ? cards.slice(2, 4) : cards.slice(4);
        return <section key={category} aria-label={category} className="space-y-2.5">
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 md:gap-4">
            {groups.map((card) => <button key={card.key} onClick={() => onSelectSubmodule(card.key)} className={`group relative min-h-[104px] overflow-hidden rounded-3xl border ${card.border} bg-gradient-to-br ${card.panel} p-2 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:saturate-110 active:scale-[0.99] sm:min-h-[148px] sm:rounded-[2rem] sm:p-4 md:min-h-[148px]`}>
              <div className="absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/55 blur-xl transition-transform duration-500 group-hover:scale-125" />
              <div className="absolute bottom-0 right-14 h-20 w-20 rounded-t-full bg-white/35 blur-md" />
              <div className="absolute bottom-0 right-2 h-28 w-24 rounded-t-[3rem] bg-white/25 blur-lg" />
              <div className="relative flex h-full items-center gap-3 sm:gap-3 lg:gap-4">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${card.iconBg} ${card.iconColor} shadow-inner transition-transform duration-500 group-hover:scale-105 group-hover:-rotate-2 sm:h-12 sm:w-12 lg:h-16 lg:w-16`}>
                  {React.cloneElement(card.icon, { size: 28, strokeWidth: 1.8 })}
                </div>
                <div className="min-w-0 flex-1 self-stretch py-1">
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-[9px] font-black sm:px-3 sm:py-1 sm:text-xs ${card.iconBg} ${card.accent}`}>{card.level}</span>
                  <h3 className="mt-0.5 font-heading text-[13px] font-black tracking-tight text-[#123c69] sm:mt-2 sm:text-base lg:text-lg">{card.title}</h3>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-600 sm:text-sm">{card.subtitle}</p>
                  <span className={`mt-1 inline-flex items-center gap-1 text-[9px] font-bold ${card.accent} sm:mt-3 sm:text-[11px]`}>{card.stat}</span>
                </div>
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-white/80 bg-white/50 ${card.accent} shadow-sm transition-all duration-300 group-hover:translate-x-1 group-hover:bg-white sm:h-8 sm:w-8`}><ChevronRight size={16} strokeWidth={2.5} /></span>
              </div>
            </button>)}
          </div>
        </section>;
      })}
    </div>
  );
};
