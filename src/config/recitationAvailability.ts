// Release gate: reopen only after labelled-audio evaluation and end-to-end tests.
// Shared by browser, Node and Worker; no client override or BYOK bypass.
// Tilawah Coach is an observation pipeline for authenticated PRO sessions. It
// does not produce an official score, reward, or mastery update by itself.
export const TILAWAH_COACH_ENABLED: boolean = true;
export const USTADZ_AI_SCORING_ENABLED: boolean = false;
export const PHONETIC_SCORING_VALIDATED: boolean = false;
export const USTADZ_AI_NOTICE = 'Penilaian otomatis Ustadz AI sedang disempurnakan. Rekam dan putar ulang setoran tetap tersedia. Nilai bacaan perlu ditinjau guru; tajwid dan makhraj belum dinilai otomatis.';
