import { CompanionSpecies, CompanionStage, PetMood } from '../../types/companion';

const companionStems: Record<Exclude<CompanionSpecies, 'lumi'>, string> = {
  buraq: 'kuda_bintang',
  fajr: 'burung_bulbul_subuh',
  kibo: 'panda_kaligrafi',
  dino: 'dino_nur_penjelajah',
};

export function getCompanionAssetSrc(
  species: CompanionSpecies = 'lumi',
  stage: CompanionStage = 'explorer',
  mood: PetMood | 'curious' | 'proud_quran' | 'calm' = 'content',
  isFeeding = false,
): string {
  let pose = '03_explorer_companion';
  // Evolution is the source of truth for the earliest stage: an egg must
  // remain an egg even when the companion is sleeping, hungry, or celebrating.
  if (stage === 'egg') pose = '01_egg_companion';
  else if (mood === 'celebrating' || isFeeding) pose = '05_happy_companion';
  else if (mood === 'thoughtful' || mood === 'curious') pose = '06_curious_companion';
  else if (mood === 'proud' || mood === 'proud_quran') pose = '07_proud_companion_quran';
  else if (mood === 'sleeping' || mood === 'calm') pose = '08_calm_companion';
  else if (stage === 'hatchling') pose = '02_baby_companion';
  else if (stage === 'guardian' || stage === 'master') pose = '04_guardian_companion';

  if (species === 'lumi') return `/assets/tahfiz/${pose}.png`;

  const stem = companionStems[species as Exclude<CompanionSpecies, 'lumi'>];
  const poseName = pose.includes('egg')
    ? 'telur'
    : pose.includes('hatchling') || pose.includes('baby')
    ? 'bayi'
    : pose.includes('guardian')
    ? 'penjaga'
    : pose.includes('happy')
    ? 'senang'
    : pose.includes('curious')
    ? 'penasaran'
    : pose.includes('proud')
    ? 'bangga'
    : pose.includes('calm')
    ? 'tenang'
    : 'penjelajah';
  return `/assets/companions/${species}/${stem}_${poseName}.png`;
}

const decorationAssets: Record<string, string> = {
  'carpet-bintang': '20_prayer_rug_object.png',
  'tanaman-cahaya': '28_mature_tree_growth.png',
  'lampu-bulan': '18_lantern_object.png',
  'rak-hikmah': '17_quran_book_object.png',
  'bonsai-zaitun': '19_tree_object.png',
  'teropong-falak': '21_telescope_object.png',
  'jendela-langit': '13_lake_environment.png',
  'kotak-murottal': '29_audio_icon.png',
};

export function getDecorationAssetSrc(id: string): string | undefined {
  const file = decorationAssets[id];
  return file ? `/assets/tahfiz/${file}` : undefined;
}

const worldAssets: Record<string, string> = {
  recitation_lake: '13_lake_environment.png',
  memory_mountain: '12_mountain_environment.png',
  moon_valley: '11_garden_environment.png',
  echo_cave: '10_forest_environment.png',
  iqra_village: '15_iqra_house_building.png',
  tajwid_forest: '10_forest_environment.png',
  quran_river: '13_lake_environment.png',
  word_garden: '11_garden_environment.png',
  wisdom_library: '14_mosque_library_building.png',
  story_camp: '16_story_camp_building.png',
};

export function getWorldAssetSrc(id: string): string | undefined {
  const file = worldAssets[id];
  return file ? `/assets/tahfiz/${file}` : undefined;
}

export function getRewardAssetSrc(kind: 'star' | 'orb' | 'badge'): string {
  const file = kind === 'star' ? '22_reward_star.png' : kind === 'orb' ? '23_xp_orb_reward.png' : '24_badge_reward.png';
  return `/assets/tahfiz/${file}`;
}
