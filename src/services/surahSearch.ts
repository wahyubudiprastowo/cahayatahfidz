import type { SurahMetadata } from '../types';

export type SurahCategory = 'juz30' | 'favorites' | 'all';

export const SHORT_FAVORITE_SURAHS = [
  1, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105, 104, 103, 102,
  101, 100, 99, 98, 97, 96, 95, 94, 93,
];

const normalizeSearch = (value: string) => value.toLocaleLowerCase('id-ID')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

export function matchesSurahSearch(surah: SurahMetadata, query: string): boolean {
  const term = normalizeSearch(query);
  if (!term) return true;
  if (/^\d+$/.test(term)) return surah.number === Number(term);
  return [surah.nameLatin, surah.nameArabic, surah.translation]
    .some((value) => normalizeSearch(value).includes(term));
}

export function filterSurahs(surahs: SurahMetadata[], query: string, category: SurahCategory = 'all'): SurahMetadata[] {
  const searching = query.trim().length > 0;
  return surahs.filter((surah) =>
    (searching || category === 'all' || (category === 'juz30' && surah.juzNumber === 30)
      || (category === 'favorites' && SHORT_FAVORITE_SURAHS.includes(surah.number)))
    && matchesSurahSearch(surah, query)
  );
}
