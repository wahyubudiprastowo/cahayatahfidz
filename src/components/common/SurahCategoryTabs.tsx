import React from 'react';
import type { SurahCategory } from '../../services/surahSearch';

const tabs: Array<{ value: SurahCategory; label: string }> = [
  { value: 'juz30', label: "Juz ‘Amma" },
  { value: 'favorites', label: 'Surah pendek' },
  { value: 'all', label: 'Semua surah (114)' },
];

export const SurahCategoryTabs: React.FC<{ value: SurahCategory; onChange: (value: SurahCategory) => void }> = ({ value, onChange }) => (
  <div role="group" aria-label="Kategori surah" className="flex flex-wrap gap-2 pb-1">
    {tabs.map((tab) => <button key={tab.value} type="button" onClick={() => onChange(tab.value)} aria-pressed={value === tab.value} className={`min-h-11 shrink-0 rounded-xl border px-3 py-2 text-sm font-bold transition-colors ${value === tab.value ? 'border-cyan-500 bg-[#08B9EF] text-white' : 'border-[#C9E1ED] bg-white text-[#164C68] hover:bg-cyan-50'}`}>{tab.label}</button>)}
  </div>
);
