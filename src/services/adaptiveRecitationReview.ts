export type AdaptiveAyahFinding = {
  ayah: number;
  missing: number;
  extra: number;
  repeated: number;
  substitution: number;
  alerts: string[];
  lastConfidence: number | null;
  peeks?: number;
};

export type AdaptiveReviewItem = {
  ayah: number;
  priority: 'critical' | 'high' | 'normal' | 'maintenance';
  issueCount: number;
  confidence: number | null;
  intervalDays: number;
  dueAt: string;
  reason: string;
  source: 'session_observation';
};

/**
 * Produces a transparent practice queue, not a memorization score.
 * Uncertain observations are scheduled gently and never treated as proven
 * mistakes. A teacher can still override the resulting recommendation.
 */
export function buildAdaptiveRecitationReview(
  findings: AdaptiveAyahFinding[],
  now = new Date(),
): AdaptiveReviewItem[] {
  return findings
    .filter((finding) => Number.isInteger(finding.ayah) && finding.ayah > 0)
    .map((finding) => {
      const alerts = Array.isArray(finding.alerts) ? finding.alerts.length : 0;
      const issueCount = Math.max(0,
        Number(finding.missing || 0) + Number(finding.extra || 0)
        + Number(finding.repeated || 0) + Number(finding.substitution || 0)
        + alerts * 2 + Number(finding.peeks || 0),
      );
      const confidence = finding.lastConfidence == null || !Number.isFinite(Number(finding.lastConfidence))
        ? null
        : Math.max(0, Math.min(1, Number(finding.lastConfidence)));
      const uncertain = confidence !== null && confidence < 0.45;
      const priority: AdaptiveReviewItem['priority'] = issueCount >= 5 || alerts >= 2
        ? 'critical'
        : issueCount >= 2
          ? 'high'
          : issueCount > 0 || uncertain
            ? 'normal'
            : 'maintenance';
      const intervalDays = priority === 'critical' ? 1 : priority === 'high' ? 2 : priority === 'normal' ? 4 : 7;
      const dueAt = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000).toISOString();
      const reason = issueCount > 0
        ? `Ulangi ayat ini karena ada ${issueCount} temuan observasi; konfirmasi kembali dengan bacaan yang tenang.`
        : uncertain
          ? 'Ulangi perlahan karena posisi bacaan belum cukup yakin; ini bukan kesalahan yang dipastikan.'
          : 'Pertahankan dengan satu kali murajaah berkala.';
      return { ayah: finding.ayah, priority, issueCount, confidence, intervalDays, dueAt, reason, source: 'session_observation' as const };
    })
    .sort((left, right) => right.issueCount - left.issueCount || left.ayah - right.ayah);
}

