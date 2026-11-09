import React from 'react';
import { getWorldAssetSrc } from './assetCatalog';

interface WorldLandVisualProps {
  landId: string;
  size?: number;
  isLocked?: boolean;
}

/**
 * Handcrafted 3D Low-Poly Paper-Cut Diorama Visuals for All 10 Quranic Archipelago Lands
 * Styled after Polyfork & storybook papercraft aesthetics with layered shadows and Islamic motifs
 */
export const WorldLandVisual: React.FC<WorldLandVisualProps> = ({
  landId,
  size = 50,
  isLocked = false,
}) => {
  const filterClass = isLocked ? 'grayscale opacity-60' : '';

  switch (landId) {
    // 1. Danau Tilawah (Recitation Lake): Shoreline, Pier, Rowboat & Listening Gazebo
    case 'recitation_lake':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`drop-shadow-md transition-all ${filterClass}`}
        >
          {/* Island floating cliff base */}
          <path d="M6 44L14 56L50 56L58 44L52 36L12 36Z" fill="#5C3D1E" />
          <path d="M14 56L24 60L40 60L50 56L32 62Z" fill="#3D2813" />
          {/* Lush Green Turf & Beach Rim */}
          <ellipse cx="32" cy="40" rx="26" ry="12" fill="#E2C697" />
          <ellipse cx="32" cy="39" rx="24" ry="10.5" fill="#34D399" />
          {/* Crystal Cyan Lake Pond */}
          <ellipse cx="26" cy="40" rx="16" ry="7" fill="#0284C7" />
          <ellipse cx="26" cy="39.5" rx="14.5" ry="5.8" fill="#38BDF8" />
          <ellipse cx="24" cy="39" rx="8" ry="3" fill="#BAE6FD" opacity="0.8" />
          {/* Lily Pad */}
          <ellipse cx="33" cy="41" rx="2.5" ry="1.2" fill="#15803D" />
          {/* Timber Jetty Dock */}
          <rect x="22" y="32" width="6" height="11" rx="1" fill="#B45309" />
          <line x1="22" y1="35" x2="28" y2="35" stroke="#78350F" strokeWidth="0.8" />
          <line x1="22" y1="38" x2="28" y2="38" stroke="#78350F" strokeWidth="0.8" />
          <line x1="22" y1="41" x2="28" y2="41" stroke="#78350F" strokeWidth="0.8" />
          {/* Wooden Rowboat */}
          <path d="M30 42L36 43L37 46L29 45Z" fill="#F59E0B" />
          <path d="M31 43L35 43.5L35.5 45L30.5 44.5Z" fill="#92400E" />
          {/* Listening Gazebo Pavilion */}
          <rect x="42" y="24" width="2" height="12" fill="#78350F" />
          <rect x="50" y="24" width="2" height="12" fill="#78350F" />
          <polygon points="46,14 38,24 54,24" fill="#047857" />
          <polygon points="46,14 46,24 54,24" fill="#065F46" />
          <polygon points="46,11 47.5,14 44.5,14" fill="#FEF08A" />
        </svg>
      );

    // 2. Bukit Ziadah (Memory Mountain): Stepped Terraced Mountain & Golden Obelisk
    case 'memory_mountain':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`drop-shadow-md transition-all ${filterClass}`}
        >
          {/* Floating Island Bedrock */}
          <path d="M8 48L16 58L48 58L56 48L48 40L16 40Z" fill="#5C3D1E" />
          {/* Tier 1: Wide Emerald Plateau */}
          <polygon points="10,46 32,36 54,46 32,54" fill="#10B981" />
          <polygon points="10,46 32,54 32,57 10,49" fill="#059669" />
          <polygon points="32,54 54,46 54,49 32,57" fill="#047857" />
          {/* Tier 2: Mid Plateau */}
          <polygon points="17,37 32,29 47,37 32,44" fill="#34D399" />
          <polygon points="17,37 32,44 32,47 17,40" fill="#10B981" />
          <polygon points="32,44 47,37 47,40 32,47" fill="#059669" />
          {/* Tier 3: Summit Peak */}
          <polygon points="24,28 32,23 40,28 32,33" fill="#6EE7B7" />
          <polygon points="24,28 32,33 32,36 24,31" fill="#34D399" />
          <polygon points="32,33 40,28 40,31 32,36" fill="#10B981" />
          {/* Golden Minaret Obelisk */}
          <polygon points="32,8 30,22 34,22" fill="#FBBF24" />
          <polygon points="32,8 32,22 34,22" fill="#D97706" />
          <circle cx="32" cy="7" r="2" fill="#FEF08A" />
          {/* Small Stylized Pine Trees on slopes */}
          <polygon points="15,36 12,42 18,42" fill="#065F46" />
          <polygon points="48,37 45,43 51,43" fill="#065F46" />
        </svg>
      );

    // 3. Lembah Murojaah (Moon Valley): Twilight Lavender Oasis with Glowing Crescent Moon
    case 'moon_valley':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`drop-shadow-md transition-all ${filterClass}`}
        >
          {/* Floating Dark Bedrock */}
          <path d="M8 44L16 56L48 56L56 44L48 38L16 38Z" fill="#312E81" />
          {/* Twilight Lavender Turf */}
          <ellipse cx="32" cy="42" rx="24" ry="11" fill="#818CF8" />
          <ellipse cx="32" cy="41" rx="21" ry="9" fill="#C7D2FE" />
          {/* Oasis Pond */}
          <ellipse cx="24" cy="43" rx="10" ry="4.5" fill="#4338CA" />
          <ellipse cx="24" cy="42.5" rx="8" ry="3.2" fill="#6366F1" />
          {/* Carved Marble Plinth Base */}
          <rect x="25" y="32" width="14" height="5" rx="1.5" fill="#E0E7FF" stroke="#A5B4FC" strokeWidth="0.8" />
          {/* Glowing Golden Crescent Moon (Hilal) */}
          <path
            d="M36 12C38 12 43 14 45 19C41 18 36 21 36 26C36 30 39 33 44 33C40 37 34 37 30 33C25 28 26 19 32 14C33.5 12.8 35 12 36 12Z"
            fill="#FBBF24"
            filter="drop-shadow(0 0 4px #F59E0B)"
          />
          {/* Star Sparkles */}
          <polygon points="47,13 48,15 50,15 48.5,16.5 49,18.5 47,17 45,18.5 45.5,16.5 44,15 46,15" fill="#FEF08A" />
          <circle cx="18" cy="20" r="1.5" fill="#FEF08A" />
          <circle cx="48" cy="26" r="1.2" fill="#FEF08A" />
        </svg>
      );

    // 4. Gua Gema (Echo Cave): Amethyst Cavern Arch with Glowing Crystals
    case 'echo_cave':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`drop-shadow-md transition-all ${filterClass}`}
        >
          {/* Mountain Bedrock Base */}
          <path d="M6 46L14 58L50 58L58 46L50 38L14 38Z" fill="#334155" />
          <ellipse cx="32" cy="44" rx="24" ry="10" fill="#475569" />
          {/* Natural Rock Cavern Arch */}
          <path d="M12 46C12 24 20 16 32 16C44 16 52 24 52 46H42C42 30 37 26 32 26C27 26 22 30 22 46H12Z" fill="#64748B" />
          <path d="M16 46C16 28 22 20 32 20C42 20 48 28 48 46H44C44 30 38 24 32 24C26 24 20 30 20 46H16Z" fill="#94A3B8" />
          {/* Deep Cave Interior Shadow */}
          <path d="M22 46C22 32 26 27 32 27C38 27 42 32 42 46Z" fill="#0F172A" />
          {/* Glowing Purple Amethyst Crystals */}
          <polygon points="26,44 24,32 28,34" fill="#A855F7" />
          <polygon points="26,44 26,32 28,34" fill="#7E22CE" />
          <polygon points="36,44 38,30 34,33" fill="#C084FC" />
          <polygon points="36,44 38,30 37,36" fill="#9333EA" />
          <polygon points="31,45 32,36 34,39" fill="#E879F9" />
          {/* Sound Waves Echo */}
          <path d="M28 23C30 21 34 21 36 23" stroke="#F472B6" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
          <path d="M25 19C29 16 35 16 39 19" stroke="#E879F9" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
        </svg>
      );

    // 5. Desa Iqra (Iqra Village): Stilt Bamboo House & Golden Hijaiyah Letter Cube
    case 'iqra_village':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`drop-shadow-md transition-all ${filterClass}`}
        >
          {/* Floating Island Base */}
          <path d="M8 46L16 58L48 58L56 46L48 38L16 38Z" fill="#5C3D1E" />
          <ellipse cx="32" cy="43" rx="24" ry="10" fill="#E2C697" />
          <ellipse cx="30" cy="42" rx="21" ry="8.5" fill="#86EFAC" />
          {/* Stilt House Stilts */}
          <rect x="22" y="32" width="2" height="12" fill="#78350F" />
          <rect x="28" y="32" width="2" height="12" fill="#78350F" />
          <rect x="36" y="32" width="2" height="12" fill="#78350F" />
          {/* House Platform Deck */}
          <rect x="18" y="30" width="22" height="3" rx="0.5" fill="#B45309" />
          {/* House Timber Walls */}
          <rect x="20" y="22" width="18" height="9" fill="#D97706" />
          <rect x="24" y="24" width="4" height="7" fill="#78350F" />
          {/* Gabled Bamboo Thatch Roof */}
          <polygon points="29,11 15,23 43,23" fill="#92400E" />
          <polygon points="29,11 29,23 43,23" fill="#78350F" />
          {/* Golden Alphabet Cube with Arabic 'ا' */}
          <polygon points="46,35 52,32 58,35 52,38" fill="#FCD34D" />
          <polygon points="46,35 52,38 52,46 46,43" fill="#F59E0B" />
          <polygon points="52,38 58,35 58,43 52,46" fill="#D97706" />
          <text x="48.5" y="42" fontSize="7" fontWeight="bold" fill="#78350F" fontFamily="monospace">ا</text>
          {/* Hanging Lantern */}
          <line x1="37" y1="23" x2="37" y2="27" stroke="#78350F" strokeWidth="0.8" />
          <circle cx="37" cy="28" r="1.8" fill="#FDE047" />
        </svg>
      );

    // 6. Hutan Tajwid (Tajwid Forest): Tiered Low-Poly Pines & Glowing Tartil Fruit
    case 'tajwid_forest':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`drop-shadow-md transition-all ${filterClass}`}
        >
          {/* Forest Earth Bedrock */}
          <path d="M6 46L14 58L50 58L58 46L50 38L14 38Z" fill="#3D2813" />
          <ellipse cx="32" cy="43" rx="25" ry="11" fill="#15803D" />
          <ellipse cx="32" cy="42" rx="22" ry="9" fill="#22C55E" />
          {/* Central Pine Tree (3-Tiered) */}
          <rect x="30" y="32" width="4" height="14" fill="#78350F" />
          <polygon points="32,24 22,34 42,34" fill="#166534" />
          <polygon points="32,24 32,34 42,34" fill="#14532D" />
          <polygon points="32,16 24,26 40,26" fill="#15803D" />
          <polygon points="32,16 32,26 40,26" fill="#166534" />
          <polygon points="32,8 26,18 38,18" fill="#22C55E" />
          <polygon points="32,8 32,18 38,18" fill="#15803D" />
          {/* Left Small Pine Tree */}
          <rect x="17" y="35" width="2.5" height="10" fill="#78350F" />
          <polygon points="18,22 11,31 25,31" fill="#15803D" />
          <polygon points="18,15 13,23 23,23" fill="#22C55E" />
          {/* Right Small Pine Tree */}
          <rect x="44" y="35" width="2.5" height="10" fill="#78350F" />
          <polygon points="45,22 38,31 52,31" fill="#166534" />
          <polygon points="45,15 40,23 50,23" fill="#15803D" />
          {/* Glowing Tartil Fruit Orbs (Izhar, Idgham, Iqlab, Ikhfa) */}
          <circle cx="21" cy="26" r="2.2" fill="#EF4444" filter="drop-shadow(0 0 2px #DC2626)" />
          <circle cx="43" cy="26" r="2.2" fill="#3B82F6" filter="drop-shadow(0 0 2px #2563EB)" />
          <circle cx="28" cy="19" r="2" fill="#EAB308" filter="drop-shadow(0 0 2px #CA8A04)" />
          <circle cx="36" cy="19" r="2" fill="#10B981" filter="drop-shadow(0 0 2px #059669)" />
        </svg>
      );

    // 7. Sungai Mushaf (Quran River): Azure Stream, Wooden Bridge, & Grand Open Quran on Rehal
    case 'quran_river':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`drop-shadow-md transition-all ${filterClass}`}
        >
          {/* Floating Island Bedrock */}
          <path d="M6 46L14 58L50 58L58 46L50 38L14 38Z" fill="#5C3D1E" />
          <ellipse cx="32" cy="43" rx="25" ry="11" fill="#34D399" />
          {/* Diagonal Azure River Stream */}
          <path d="M12 36C20 40 24 46 20 54L30 55C34 46 30 40 22 35Z" fill="#0284C7" />
          <path d="M14 36C22 40 26 46 22 54L28 54.5C32 46 28 40 20 35.5Z" fill="#38BDF8" />
          {/* Wooden Arched Footbridge */}
          <path d="M16 45C22 42 28 42 34 45L34 47C28 44 22 44 16 47Z" fill="#B45309" />
          <line x1="16" y1="42" x2="34" y2="42" stroke="#78350F" strokeWidth="1" />
          {/* Ornate Rehal (X-Stand) */}
          <line x1="38" y1="36" x2="48" y2="24" stroke="#78350F" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="48" y1="36" x2="38" y2="24" stroke="#92400E" strokeWidth="2.5" strokeLinecap="round" />
          {/* Monumental Open Quran Book */}
          <polygon points="35,22 43,24 43,15 35,13" fill="#FFFBEB" />
          <polygon points="43,24 51,22 51,13 43,15" fill="#FEF3C7" />
          <line x1="43" y1="15" x2="43" y2="24" stroke="#D97706" strokeWidth="1.2" />
          <line x1="37" y1="16" x2="41" y2="17" stroke="#B45309" strokeWidth="0.6" />
          <line x1="37" y1="19" x2="41" y2="20" stroke="#B45309" strokeWidth="0.6" />
          <line x1="45" y1="17" x2="49" y2="16" stroke="#B45309" strokeWidth="0.6" />
          <line x1="45" y1="20" x2="49" y2="19" stroke="#B45309" strokeWidth="0.6" />
          {/* Radiant Halo */}
          <circle cx="43" cy="18" r="8" fill="#FDE047" opacity="0.3" filter="blur(2px)" />
        </svg>
      );

    // 8. Kebun Bahasa (Word Garden): Date Palm Oasis, Floral Pergolas, & Fruit Basket
    case 'word_garden':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`drop-shadow-md transition-all ${filterClass}`}
        >
          {/* Island Base */}
          <path d="M6 46L14 58L50 58L58 46L50 38L14 38Z" fill="#5C3D1E" />
          <ellipse cx="32" cy="43" rx="25" ry="11" fill="#FEF08A" />
          <ellipse cx="32" cy="42" rx="22" ry="9" fill="#86EFAC" />
          {/* Date Palm Tree (Slender curved trunk + faceted fronds) */}
          <path d="M22 44C23 34 26 26 25 18" stroke="#78350F" strokeWidth="3" strokeLinecap="round" />
          <polygon points="25,18 14,14 18,19" fill="#15803D" />
          <polygon points="25,18 19,10 24,14" fill="#166534" />
          <polygon points="25,18 29,9 30,15" fill="#22C55E" />
          <polygon points="25,18 35,13 31,18" fill="#15803D" />
          <polygon points="25,18 32,23 27,21" fill="#166534" />
          {/* Cluster of Golden Dates */}
          <circle cx="23" cy="20" r="1.5" fill="#D97706" />
          <circle cx="26" cy="20.5" r="1.5" fill="#F59E0B" />
          {/* Wooden Garden Pergola */}
          <rect x="36" y="30" width="2" height="12" fill="#92400E" />
          <rect x="48" y="30" width="2" height="12" fill="#92400E" />
          <rect x="34" y="28" width="18" height="2.5" rx="0.5" fill="#B45309" />
          {/* Flowering Vines on Pergola */}
          <circle cx="38" cy="29" r="2" fill="#EC4899" />
          <circle cx="43" cy="28.5" r="2" fill="#A855F7" />
          <circle cx="47" cy="29" r="2" fill="#F43F5E" />
          {/* Terraced Flower Beds */}
          <circle cx="15" cy="42" r="2.2" fill="#FB7185" />
          <circle cx="30" cy="45" r="2" fill="#FBBF24" />
          <circle cx="51" cy="43" r="2.2" fill="#38BDF8" />
        </svg>
      );

    // 9. Perpustakaan Hikmah (Wisdom Library): Classical White Marble Pavilion & Emerald Dome
    case 'wisdom_library':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`drop-shadow-md transition-all ${filterClass}`}
        >
          {/* Island Base */}
          <path d="M6 46L14 58L50 58L58 46L50 38L14 38Z" fill="#475569" />
          <ellipse cx="32" cy="44" rx="25" ry="10" fill="#E2E8F0" />
          {/* Marble Foundation Steps */}
          <rect x="14" y="38" width="36" height="5" rx="1" fill="#CBD5E1" />
          <rect x="17" y="35" width="30" height="4" rx="1" fill="#F1F5F9" />
          {/* Marble Colonnade Pillars */}
          <rect x="19" y="22" width="2.5" height="14" fill="#FFFFFF" />
          <rect x="27" y="22" width="2.5" height="14" fill="#FFFFFF" />
          <rect x="35" y="22" width="2.5" height="14" fill="#FFFFFF" />
          <rect x="43" y="22" width="2.5" height="14" fill="#FFFFFF" />
          {/* Arched Portico Wall */}
          <rect x="18" y="19" width="28" height="4" fill="#F8FAFC" />
          {/* Emerald Dome with Gold Finial */}
          <ellipse cx="32" cy="16" rx="10" ry="8" fill="#047857" />
          <ellipse cx="32" cy="16" rx="8" ry="6.5" fill="#059669" />
          <polygon points="32,5 33.5,8 30.5,8" fill="#FBBF24" />
          <circle cx="32" cy="5" r="1.5" fill="#FEF08A" />
          {/* Glowing Archways with book shelves visible */}
          <path d="M22.5 35V27C22.5 25 25.5 25 25.5 27V35" stroke="#047857" strokeWidth="1" fill="#FEF3C7" />
          <path d="M30.5 35V27C30.5 25 33.5 25 33.5 27V35" stroke="#047857" strokeWidth="1" fill="#FEF3C7" />
          <path d="M38.5 35V27C38.5 25 41.5 25 41.5 27V35" stroke="#047857" strokeWidth="1" fill="#FEF3C7" />
        </svg>
      );

    // 10. Tenda Kisah & Puncak Mahkota (Story Camp Summit): Bedouin Canopy Tent, Campfire & Floating Hafiz Crown
    case 'story_camp':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`drop-shadow-md transition-all ${filterClass}`}
        >
          {/* Mountain Peak Pinnacle */}
          <polygon points="32,32 10,54 54,54" fill="#5C3D1E" />
          <polygon points="32,32 32,54 54,54" fill="#3D2813" />
          <ellipse cx="32" cy="50" rx="22" ry="8" fill="#D97706" />
          <ellipse cx="32" cy="49" rx="19" ry="6.5" fill="#FEF3C7" />
          {/* Bedouin Canopy Tent */}
          <polygon points="32,22 18,38 46,38" fill="#DC2626" />
          <polygon points="32,22 32,38 46,38" fill="#991B1B" />
          {/* Tent Cream Striped Patterns */}
          <polygon points="32,22 25,38 28,38" fill="#FFFBEB" opacity="0.9" />
          <polygon points="32,22 36,38 39,38" fill="#FFFBEB" opacity="0.9" />
          {/* Tent Entrance Flap */}
          <polygon points="32,28 28,38 36,38" fill="#450A0A" />
          {/* Campfire with River Stones & Glowing Fire */}
          <circle cx="32" cy="45" r="4.5" fill="#64748B" />
          <circle cx="32" cy="45" r="3.2" fill="#334155" />
          <polygon points="32,39 29,46 35,46" fill="#F97316" />
          <polygon points="32,41 30.5,45 33.5,45" fill="#FEF08A" />
          {/* Radiant Floating Hafiz Golden Crown */}
          <polygon points="26,11 28,7 32,10 36,7 38,11" fill="#FBBF24" />
          <polygon points="26,11 32,13 38,11 35,16 29,16" fill="#F59E0B" />
          <circle cx="28" cy="7" r="1.2" fill="#FEF08A" />
          <circle cx="32" cy="10" r="1.4" fill="#FEF08A" />
          <circle cx="36" cy="7" r="1.2" fill="#FEF08A" />
          {/* Crown Divine Rays */}
          <circle cx="32" cy="11" r="8" fill="#FDE047" opacity="0.35" filter="blur(2px)" />
        </svg>
      );

    default: {
      // Fallback to asset catalog or generic visual
      const suppliedAsset = getWorldAssetSrc(landId);
      if (suppliedAsset) {
        return (
          <img
            src={suppliedAsset}
            alt=""
            aria-hidden="true"
            draggable={false}
            width={size}
            height={size}
            className={`object-contain drop-shadow-md transition-all ${filterClass}`}
          />
        );
      }
      return (
        <div
          style={{ width: size, height: size }}
          className={`rounded-2xl bg-cyan-100 flex items-center justify-center text-2xl shadow-sm ${filterClass}`}
        >
          <span>🕌</span>
        </div>
      );
    }
  }
};
