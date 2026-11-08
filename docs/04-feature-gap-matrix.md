# 04 — Feature gap matrix

| Capability | Current state | Priority | Gap / acceptance evidence |
|---|---|---:|---|
| Quran text integrity | Existing, structural audit passes | P0 | Need provenance/editorial certification per script |
| Auth and entitlement | Existing; Clerk CLI production probe confirms PRO entitlement and Free denial | P0 | Full browser/audio E2E still needs a designated Free/PRO test pair; CLI impersonation quota is exhausted |
| Recording consent/permission | Partially implemented | P0 | Device matrix and permission-denial tests required |
| Ayah/full-surah selection | Existing and functional locally | P1 | UI/E2E across mobile widths |
| Tracking/search alignment | Existing but heuristic/text-based | P1 | Human-audio WER/CER and false-positive report |
| Word statuses | Existing (`matched/missing/extra/repeated/substitution`) | P1 | Validate against labelled transcripts and UI review |
| Sliding context | Existing in local audio window | P1 | Validate chunk boundary, waqaf and reconnect with real audio |
| Realtime binary transport | Existing locally | P1 | Production p50/p95 latency and device reconnect evidence |
| Historical mistakes | Existing partially | P2 | Separate observation history from official mastery; retention proof |
| Ziyadah/murajaah | Existing | P2 | Shared recommendation engine and analytics |
| Parent dashboard | Existing | P2 | Remove accidental teacher-review default; test all controls |
| Teacher review | Existing opt-in path | P2 | Package/entitlement and audit trail E2E |
| Goals/calendar | Existing | P2 | Open/close/navigation test matrix |
| Admin roles | Existing server policy | P0/P2 | Action-level authorization and UI click audit |
| Tarteel-style hidden verses | Partially implemented via Murojaah | P1/P2 | Connect to recitation session and mistake history policy |
| Quran-specific ASR | Missing as live provider | P1 | GPU endpoint, health contract, fallback and benchmark |
| Tajwid/makhraj scoring | Intentionally not scored | P0 | Do not open before phonetic validation + expert review |
| Offline study | Partial browser/local capability | P2 | Licensed downloads, sync conflict policy |
| Android app | Not present as native project | P1 | Decide wrapper/native roadmap and build pipeline |

Classifications used: Existing and functional, Existing but needs improvement, Missing, Partially implemented, Not verified, Not applicable.
