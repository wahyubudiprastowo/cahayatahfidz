import release from './importedCardRelease.json';
export const IMPORTED_CARD_GAME_REVISION = release.revision;
/** ZIP exports are loaded only inside the selected same-origin iframe. */
export const IMPORTED_CARD_GAMES = [
  {id:'cards3d_kembar',family:'cards-3d',slug:'kartu-kembar-hijaiyah',title:'Kartu Kembar Hijaiyah',description:'Balik kartu dan temukan pasangan huruf.',icon:'🃏'},
  {id:'cards3d_hujan',family:'cards-3d',slug:'hujan-kartu',title:'Hujan Kartu',description:'Tangkap huruf yang turun dari langit.',icon:'🌧️'},
  {id:'cards3d_duel',family:'cards-3d',slug:'duel-harakat',title:'Duel Kartu Harakat',description:'Pilih harakat untuk menghadapi monster kartu.',icon:'⚔️'},
  {id:'cards3d_terbang',family:'cards-3d',slug:'bri-kartu-terbang',title:'Karpet Kartu Lumi',description:'Terbang di kanyon dan kenali kartu huruf.',icon:'✨'},
  {id:'cards3d_fantasi',family:'cards-3d',slug:'kartu-fantasi-bri',title:'Kartu Fantasi Lumi',description:'Jelajahi pulau kartu di angkasa.',icon:'🌌'},
  {id:'cards3d_lembah',family:'cards-3d',slug:'lembah-kartu-hijaiyah',title:'Lembah Kartu Hijaiyah',description:'Jelajahi lembah dan selesaikan tantangan altar.',icon:'🌿'},
  {id:'cards3d_pabrik',family:'cards-3d',slug:'pabrik-kartu-bri',title:'Pabrik Kartu Lumi',description:'Kelompokkan kartu fathah, kasrah, dan dhammah.',icon:'🏭'},
  {id:'cards3d_tanwin',family:'cards-3d',slug:'lembah-tanwin-3d',title:'Lembah Tanwin 3D',description:'Putar roda kartu dan kenali bunyi an, in, dan un.',icon:'🎡'},
  {id:'cards3d_kalimat',family:'cards-3d',slug:'kota-kalimat-3d',title:'Kota Kalimat 3D',description:'Rangkai huruf dari kanan ke kiri menjadi kata Arab.',icon:'🏙️'},
  {id:'cardsv5_kembar',family:'cards-v5',slug:'kartu-kembar-hijaiyah',title:'Kartu Kembar · 2D',description:'Latih ingatan dengan pasangan kartu harakat.',icon:'🧩'},
  {id:'cardsv5_hujan',family:'cards-v5',slug:'hujan-kartu',title:'Hujan Kartu · 2D',description:'Ketuk lajur huruf dan hindari kartu bom.',icon:'💧'},
  {id:'cardsv5_duel',family:'cards-v5',slug:'duel-kartu-harakat',title:'Duel Harakat · 2D',description:'Latihan melawan monster kartu, langsung di perangkat.',icon:'🛡️'},
  {id:'cardsv5_lintasan',family:'cards-v5',slug:'bri-kartu-3d-playable-ad',title:'Lintasan Kartu Lumi',description:'Raih kartu di lintasan tiga dimensi.',icon:'🚀'},
] as const;
export type ImportedCardGameId = typeof IMPORTED_CARD_GAMES[number]['id'];
export const cardGamePath = (game: typeof IMPORTED_CARD_GAMES[number]) => `/games/brightoria/${game.family}/${game.slug}.html`;

export const cardGameCover = (game: typeof IMPORTED_CARD_GAMES[number]) => `/games/brightoria/covers/${game.id}.jpg`;
