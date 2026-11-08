# 03 — Cahaya Tahfidz feature analysis

## Confirmed in source

| Feature | Evidence | Value | Decision |
|---|---|---|---|
| Ziyadah/new memorization | `src/components/tahfiz/ZiadahModule.tsx`, `ZiadahPlayer.tsx`, `TahfizHome.tsx` | Structured new memorization | Preserve and connect to shared progress events |
| Murajaah/revision | `MurojaahModule.tsx`, `murojaahHiding.ts` | Recall practice and progressive hiding | Preserve; align with weak-verse recommendations |
| Dengar/listening | `DengarModule.tsx`, audio services | Reference recitation before practice | Preserve; unify reciter/tempo routing |
| Tilawah Coach | `TilawahModule.tsx`, `worker.ts`, tilawah services | Authenticated PRO observation | Improve confidence/recovery UX; keep official scoring closed |
| Parent monitoring | `ParentDashboardModal.tsx`, parent APIs in `worker.ts` | Family visibility | Default recording review off; private coaching is separate |
| Teacher workflow | `src/components/teacher/TeacherDashboard.tsx`, review migrations | Human review | Preserve as opt-in service, not default for every recording |
| Admin/RBAC | `AdminDashboard.tsx`, `adminAccessPolicy.ts`, DB migrations | Operations and control | Needs systematic action-level E2E |
| Calendar/progress | `SantriProgressCalendarModal.tsx` and App routes | Schedule and progress | Preserve; verify all open/close/navigate states |
| Iqra | `IqraModule.tsx`, `iqraVoice.ts`, Iqra data | Early Quran learning | Preserve; voice mapping has a passing local regression |
| Subscription | `subscriptionPricing.ts`, payment/admin APIs | PRO entitlement | Server authoritative; revocation must not silently become an unrelated state |

## Not confirmed or incomplete

- Quran-specific ASR checkpoint is not live in production or this branch’s default Worker path.
- No licensed, representative learner-audio benchmark has been evaluated.
- No reliable tajwid/makhraj phonetic model is present.
- Android-native package/build is not present in this workspace.
- Production authenticated E2E and real-device audio evidence are environment-dependent and not established by local tests.

## Product boundary

The recommended default is: a learner/parent recording is an observation and replay artifact, retained for three days as raw audio; it does not require a teacher review. A private 1-on-1 review package creates an explicit review request and retention exception only where policy allows. `reviewed/finalized` remains the only human-authoritative result path.
