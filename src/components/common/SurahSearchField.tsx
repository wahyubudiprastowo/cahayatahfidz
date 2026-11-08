import React from 'react';
import { Search, X } from 'lucide-react';

interface SurahSearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  id?: string;
}

export const SurahSearchField: React.FC<SurahSearchFieldProps> = ({ value, onChange, autoFocus, id }) => (
  <div className="relative w-full">
    <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C9BA7]" />
    <input
      id={id}
      type="search"
      autoFocus={autoFocus}
      aria-label="Cari surah berdasarkan nama Arab, Latin, arti, atau nomor"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder="Cari nama Arab, Latin, arti, atau nomor surah…"
      className="w-full rounded-2xl border border-[#C9E1ED] bg-white py-3 pl-11 pr-11 text-base font-semibold text-[#164C68] shadow-xs outline-none placeholder:text-[#8C9BA7] focus:border-[#08B9EF] focus:ring-2 focus:ring-cyan-100"
    />
    {value && <button type="button" onClick={() => onChange('')} aria-label="Hapus pencarian surah" className="absolute right-1 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"><X size={16} /></button>}
  </div>
);
