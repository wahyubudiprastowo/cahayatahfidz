import release from './importedCardRelease.json';
export const IMPORTED_CARD_GAME_REVISION = release.revision;
/**
 * Playable 3D card curriculum. The legacy 2D `cards-v5` copies remain archived
 * on disk for old links but are no longer offered in the UI or catalog type.
 * ZIP exports are loaded only inside the selected same-origin iframe.
 */
export const IMPORTED_CARD_GAMES = [
  {id:'cards3d_kembar',family:'cards-3d',slug:'kartu-kembar-hijaiyah',title:'Kartu Kembar Hijaiyah',description:'Balik dua kartu dan cocokkan huruf dengan cara bacanya.',icon:'🃏'},
  {id:'cards3d_hujan',family:'cards-3d',slug:'hujan-kartu',title:'Hujan Kartu',description:'Ketuk kartu huruf target yang jatuh sebelum menyentuh tanah.',icon:'🌧️'},
  {id:'cards3d_duel',family:'cards-3d',slug:'duel-harakat',title:'Duel Kartu Harakat',description:'Pilih kartu harakat yang tepat untuk mengalahkan monster pasir.',icon:'⚔️'},
  {id:'cards3d_terbang',family:'cards-3d',slug:'bri-kartu-terbang',title:'Lumi Kartu Terbang',description:'Terbang di kanyon dan tangkap kartu huruf sesuai target.',icon:'✨'},
  {id:'cards3d_fantasi',family:'cards-3d',slug:'kartu-fantasi-bri',title:'Kartu Fantasi Lumi',description:'Di pulau angkasa, ketuk kartu yang huruf dan harakatnya diminta Lumi.',icon:'🌌'},
  {id:'cards3d_lembah',family:'cards-3d',slug:'lembah-kartu-hijaiyah',title:'Lembah Kartu Hijaiyah',description:'Jelajahi lembah, jawab kuis di setiap altar, lalu raih portal emas.',icon:'🌿'},
  {id:'cards3d_pabrik',family:'cards-3d',slug:'pabrik-kartu-bri',title:'Pabrik Kartu Lumi',description:'Ambil kartu dari konveyor lalu sortir ke bin fathah, kasrah, atau dhammah.',icon:'🏭'},
  {id:'cards3d_tanwin',family:'cards-3d',slug:'lembah-tanwin-3d',title:'Lembah Tanwin 3D',description:'Putar roda kartu dan pilih bunyi tanwin an, in, atau un yang tepat.',icon:'🎡'},
  {id:'cards3d_kalimat',family:'cards-3d',slug:'kota-kalimat-3d',title:'Kota Kalimat 3D',description:'Rangkai huruf dari kanan ke kiri menjadi kata Arab yang utuh.',icon:'🏙️'},
] as const;
export type ImportedCardGameId = typeof IMPORTED_CARD_GAMES[number]['id'];
export const cardGamePath = (game: typeof IMPORTED_CARD_GAMES[number]) => `/games/brightoria/${game.family}/${game.slug}.html`;

export const cardGameCover = (game: typeof IMPORTED_CARD_GAMES[number]) => `/games/brightoria/covers/${game.id}.jpg`;
