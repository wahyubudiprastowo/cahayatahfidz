import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, GraduationCap, X } from 'lucide-react';
import { useAppAuth } from '../auth/ClerkAuthContext';

type Student = {
  id: string;
  name: string;
  learning_level: string;
  total_stars: number;
  total_xp: number;
  streak_days: number;
  parent_name: string | null;
  parent_email: string | null;
};

type StudentDetail = {
  student: Student;
  progress: Array<{ id: string; feature_key: string; resource_key: string; progress: Record<string, unknown>; updated_at: string }>;
  reviews: Array<{ id: string; feature_key: string; resource_key: string; score: number | null; grade: string | null; notes: string; created_at: string; teacher_name: string | null }>;
  recordings: Array<{ id: string; mime_type: string; byte_size: number; duration_seconds: number | null; score: number | null; storage_provider: string; created_at: string }>;
  tilawahSessions: Array<{ id: string; surah_number: number; start_ayah: number; status: string; review_status: string; human_review_status: string; audio_purged_at: string | null; audio_missing: boolean; human_score: number | null; human_notes: string | null; human_reviewed_at: string | null; created_at: string; chunk_count: number; average_confidence: number; alert_count: number }>;
};

type TilawahSessionDetail = {
  session: { id: string; module: string; surah_number: number; start_ayah: number; end_ayah: number | null; status: string; review_status: string; human_review_status: string; audio_purged_at: string | null; created_at: string; completed_at: string | null };
  chunks: Array<{ id: string; chunk_index: number; mime_type: string; byte_size: number; storage_provider: string; transcript: string | null; confidence: number | null; sequence_status: string; state: string; alignment_state: Record<string, unknown> | null; matched_ayah: number | null; alignment_confidence: number | null; created_at: string }>;
  observations: Array<{ id: string; event_type: string; expected_ayah: number | null; observed_ayah: number | null; confidence: number | null; created_at: string }>;
};

export function TeacherDashboard({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { getToken } = useAppAuth();
  const [students, setStudents] = useState<Student[]>([]);
  const [selected, setSelected] = useState<StudentDetail | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [featureKey, setFeatureKey] = useState('tahfiz');
  const [resourceKey, setResourceKey] = useState('');
  const [score, setScore] = useState('');
  const [grade, setGrade] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [recordingUrls, setRecordingUrls] = useState<Record<string, string>>({});
  const [tilawahReviewSessionId, setTilawahReviewSessionId] = useState<string | null>(null);
  const [tilawahReviewScore, setTilawahReviewScore] = useState('');
  const [tilawahReviewNotes, setTilawahReviewNotes] = useState('');
  const [tilawahSessionDetail, setTilawahSessionDetail] = useState<TilawahSessionDetail | null>(null);
  const [tilawahChunkUrls, setTilawahChunkUrls] = useState<Record<number, string>>({});
  const [tilawahDetailLoading, setTilawahDetailLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    void loadStudents();
  }, [isOpen]);

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    async function loadRecordingUrls() {
      if (!selected?.recordings?.length) {
        setRecordingUrls({});
        return;
      }
      const token = await getToken();
      if (!token) return;
      const next: Record<string, string> = {};
      for (const recording of selected.recordings) {
        const response = await fetch(`/api/recordings/${encodeURIComponent(recording.id)}`, { headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) continue;
        const url = URL.createObjectURL(await response.blob());
        urls.push(url);
        next[recording.id] = url;
      }
      if (!cancelled) setRecordingUrls(next);
    }
    void loadRecordingUrls();
    return () => {
      cancelled = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [selected, getToken]);

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    async function loadChunkAudio() {
      setTilawahChunkUrls({});
      if (!tilawahSessionDetail?.chunks?.length) return;
      const token = await getToken();
      if (!token) return;
      const next: Record<number, string> = {};
      for (const chunk of tilawahSessionDetail.chunks) {
        if (chunk.storage_provider !== 'cloudflare_r2') continue;
        const response = await fetch(`/api/tilawah/sessions/${encodeURIComponent(tilawahSessionDetail.session.id)}/chunks/${chunk.chunk_index}/audio`, { headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) continue;
        const url = URL.createObjectURL(await response.blob());
        urls.push(url);
        next[chunk.chunk_index] = url;
      }
      if (!cancelled) setTilawahChunkUrls(next);
    }
    void loadChunkAudio();
    return () => {
      cancelled = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [tilawahSessionDetail, getToken]);

  async function api(path: string, options: RequestInit = {}) {
    const token = await getToken();
    if (!token) throw new Error('Sesi Clerk belum aktif. Silakan masuk kembali.');
    const response = await fetch(path, { ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}), Authorization: `Bearer ${token}` } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'Permintaan gagal.');
    return payload;
  }

  async function loadStudents() {
    setLoading(true);
    setError('');
    try {
      const payload = await api('/api/teacher/students');
      setStudents(payload.students || []);
    } catch (e: any) {
      setError(e.message || 'Daftar santri belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }

  async function selectStudent(studentId: string) {
    setSelectedStudentId(studentId);
    setError('');
    try {
      setSelected(await api(`/api/teacher/students/${encodeURIComponent(studentId)}`));
    } catch (e: any) {
      setError(e.message || 'Detail santri belum dapat dimuat.');
    }
  }

  async function loadTilawahSession(sessionId: string) {
    setTilawahDetailLoading(true);
    setError('');
    try {
      setTilawahSessionDetail(await api(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`));
    } catch (e: any) {
      setError(e.message || 'Timeline Coach belum dapat dimuat.');
    } finally {
      setTilawahDetailLoading(false);
    }
  }

  async function submitReview(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedStudentId || !resourceKey.trim() || !notes.trim()) {
      setError('Santri, materi, dan catatan evaluasi wajib diisi.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api('/api/teacher/reviews', {
        method: 'POST',
        body: JSON.stringify({ childId: selectedStudentId, featureKey, resourceKey, score: score || null, grade: grade || null, notes }),
      });
      setNotes('');
      setScore('');
      setGrade('');
      await selectStudent(selectedStudentId);
    } catch (e: any) {
      setError(e.message || 'Review belum tersimpan.');
    } finally {
      setLoading(false);
    }
  }

  async function submitTilawahReview(sessionId: string, status: 'approved' | 'needs_revision') {
    if (!tilawahReviewNotes.trim()) { setError('Catatan review Tilawah wajib diisi.'); return; }
    setLoading(true);
    try {
      await api(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}/review`, { method: 'POST', body: JSON.stringify({ status, score: tilawahReviewScore || null, notes: tilawahReviewNotes }) });
      setTilawahReviewSessionId(null); setTilawahReviewScore(''); setTilawahReviewNotes('');
      await selectStudent(selectedStudentId);
    } catch (e: any) { setError(e.message || 'Review Tilawah belum tersimpan.'); } finally { setLoading(false); }
  }

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-2 sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-[28px] bg-slate-50 shadow-2xl">
        <header className="flex items-center justify-between bg-gradient-to-r from-cyan-700 to-indigo-700 px-4 sm:px-6 py-4 sm:py-5 text-white">
          <div className="flex items-center gap-3"><GraduationCap size={32} /><div><h2 className="text-xl font-black">Ruang Guru</h2><p className="text-sm text-cyan-100">Review nilai, progres, dan evaluasi santri</p></div></div>
          <button onClick={onClose} className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer" aria-label="Tutup"><X size={22} /></button>
        </header>
        <div className="grid min-h-0 flex-1 gap-4 overflow-auto p-5 lg:grid-cols-[320px_1fr]">
          <section className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between"><h3 className="font-black text-slate-800">Santri ditugaskan</h3><button onClick={() => void loadStudents()} className="text-xs font-bold text-cyan-700">Refresh</button></div>
            {loading && !students.length ? <p className="text-sm text-slate-500">Memuat data…</p> : students.length ? students.map((student) => (
              <button key={student.id} onClick={() => void selectStudent(student.id)} className={`mb-2 w-full rounded-xl border p-3 text-left transition ${selectedStudentId === student.id ? 'border-cyan-500 bg-cyan-50' : 'border-slate-200 hover:border-cyan-300'}`}>
                <div className="font-bold text-slate-800">{student.name}</div><div className="text-xs text-slate-500">Wali: {student.parent_name || '—'} · {student.learning_level}</div><div className="mt-1 text-xs text-cyan-700">{student.total_xp || 0} XP · streak {student.streak_days || 0} hari</div>
              </button>
            )) : <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Belum ada santri yang ditugaskan.</p>}
          </section>
          <section className="min-w-0 rounded-2xl bg-white p-5 shadow-sm">
            {error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-700">{error}</div>}
            {!selected ? <div className="flex h-full min-h-64 items-center justify-center text-center text-slate-500"><div><ClipboardCheck className="mx-auto mb-3 text-cyan-500" size={42} /><p>Pilih santri untuk melihat progres dan memberi evaluasi.</p></div></div> : <>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-2xl font-black text-slate-800">{selected.student.name}</h3><p className="text-sm text-slate-500">Wali: {selected.student.parent_name || '—'} · {selected.student.parent_email || '—'}</p></div><span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700"><CheckCircle2 className="mr-1 inline" size={14} />Data tersimpan</span></div>
              <div className="grid gap-4 xl:grid-cols-2">
                <form onSubmit={submitReview} className="rounded-2xl border border-cyan-100 bg-cyan-50/50 p-4"><h4 className="mb-3 font-black text-slate-800">Tambah review hafalan</h4><div className="grid gap-3 sm:grid-cols-2"><select value={featureKey} onChange={(e) => setFeatureKey(e.target.value)} className="rounded-xl border border-slate-200 bg-white p-3 text-sm"><option value="tahfiz">Tahfiz</option><option value="alquran">Al-Qur'an</option><option value="tajwid">Tajwid</option></select><input value={resourceKey} onChange={(e) => setResourceKey(e.target.value)} placeholder="Surah / materi" className="rounded-xl border border-slate-200 p-3 text-sm" /><input value={score} onChange={(e) => setScore(e.target.value)} type="number" min="0" max="100" placeholder="Nilai 0–100" className="rounded-xl border border-slate-200 p-3 text-sm" /><input value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="Predikat (opsional)" className="rounded-xl border border-slate-200 p-3 text-sm" /></div><textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Catatan bacaan, kelancaran, makhraj, dan tindak lanjut" className="mt-3 min-h-24 w-full rounded-xl border border-slate-200 p-3 text-sm" /><button disabled={loading} className="mt-3 w-full rounded-xl bg-cyan-700 px-4 py-3 font-black text-white disabled:opacity-50">{loading ? 'Menyimpan…' : 'Simpan evaluasi'}</button></form>
                <div className="rounded-2xl border border-slate-200 p-4"><h4 className="mb-3 font-black text-slate-800">Review sebelumnya</h4>{selected.reviews.length ? selected.reviews.map((review) => <div key={review.id} className="mb-3 rounded-xl bg-slate-50 p-3"><div className="flex justify-between gap-3 text-sm font-bold text-slate-800"><span>{review.resource_key}</span><span>{review.score == null ? '—' : `${review.score}/100`}</span></div><p className="mt-1 text-sm text-slate-600">{review.notes}</p><p className="mt-1 text-xs text-slate-400">{review.teacher_name || 'Guru'} · {new Date(review.created_at).toLocaleDateString('id-ID')}</p></div>) : <p className="text-sm text-slate-500">Belum ada evaluasi.</p>}</div>
              </div>
              <div className="mt-4 rounded-2xl border border-slate-200 p-4"><h4 className="mb-3 font-black text-slate-800">Riwayat progres</h4>{selected.progress.length ? <div className="grid gap-2 sm:grid-cols-2">{selected.progress.slice(0, 12).map((item) => <div key={item.id} className="rounded-xl bg-slate-50 p-3 text-sm"><b>{item.feature_key}</b><span className="ml-2 text-slate-500">{item.resource_key}</span><div className="text-xs text-slate-400">Diperbarui {new Date(item.updated_at).toLocaleDateString('id-ID')}</div></div>)}</div> : <p className="text-sm text-slate-500">Belum ada progres cloud.</p>}</div>
              <div className="mt-4 rounded-2xl border border-cyan-200 bg-cyan-50/40 p-4"><h4 className="mb-3 font-black text-slate-800">Review Tilawah privat 1-on-1</h4><p className="mb-3 text-xs text-slate-600">Sesi review privat dan hasil review lama muncul di sini. Audio tersedia maksimal 3 hari; catatan review tetap tersedia.</p>{selected.tilawahSessions?.length ? <div className="space-y-3">{selected.tilawahSessions.map((session) => <div key={session.id} className="rounded-xl bg-white p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><b>Surah {session.surah_number} · Ayat {session.start_ayah}</b><p className="text-xs text-slate-500">{new Date(session.created_at).toLocaleString('id-ID')} · {session.chunk_count} chunk · hasil mesin bukan nilai bacaan</p></div><span className={`rounded-full px-2 py-1 text-[10px] font-black ${session.human_review_status === 'approved' ? 'bg-emerald-100 text-emerald-700' : session.human_review_status === 'needs_revision' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>{session.human_review_status === 'approved' ? 'Disetujui guru' : session.human_review_status === 'needs_revision' ? 'Perlu diulang' : session.audio_missing ? 'Audio tidak tersedia' : session.audio_purged_at ? 'Belum direview · audio kedaluwarsa' : 'Belum direview'}</span></div><div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600"><span className="rounded-lg bg-slate-100 px-2 py-1">{session.alert_count} peringatan</span><span className="rounded-lg bg-slate-100 px-2 py-1">Mesin: {session.review_status}</span>{session.human_score != null && <span className="rounded-lg bg-slate-100 px-2 py-1">Review: {session.human_score}/100</span>}</div><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={Boolean(session.audio_purged_at || session.audio_missing)} onClick={() => void loadTilawahSession(session.id)} className="rounded-lg bg-indigo-700 px-3 py-2 text-xs font-black text-white">{tilawahDetailLoading && tilawahSessionDetail?.session.id === session.id ? 'Memuat timeline…' : session.audio_missing ? 'Audio tidak tersedia' : session.audio_purged_at ? 'Audio sudah dihapus' : 'Lihat timeline & audio'}</button>{!session.audio_purged_at && !session.audio_missing && ['ready_for_review', 'rejected'].includes(session.review_status) && tilawahReviewSessionId !== session.id && <button type="button" onClick={() => setTilawahReviewSessionId(session.id)} className="rounded-lg bg-cyan-700 px-3 py-2 text-xs font-black text-white">Review sesi ini</button>}</div>{!session.audio_purged_at && !session.audio_missing && tilawahReviewSessionId === session.id ? <div className="mt-3 space-y-2"><div className="grid gap-2 sm:grid-cols-2"><input value={tilawahReviewScore} onChange={(e) => setTilawahReviewScore(e.target.value)} type="number" min="0" max="100" placeholder="Nilai 0–100" className="rounded-lg border border-slate-200 p-2 text-sm" /><button type="button" onClick={() => setTilawahReviewSessionId(null)} className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold">Batal</button></div><textarea value={tilawahReviewNotes} onChange={(e) => setTilawahReviewNotes(e.target.value)} placeholder="Catatan guru/wali: kesalahan, tajwid, makhraj, dan latihan berikutnya" className="min-h-20 w-full rounded-lg border border-slate-200 p-2 text-sm" /><div className="flex gap-2"><button type="button" disabled={loading} onClick={() => void submitTilawahReview(session.id, 'needs_revision')} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-black text-white">Perlu diulang</button><button type="button" disabled={loading} onClick={() => void submitTilawahReview(session.id, 'approved')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-black text-white">Setujui review</button></div></div> : null}</div>)}</div> : <p className="text-sm text-slate-500">Belum ada sesi Coach Tilawah dari server.</p>}{tilawahSessionDetail && <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><b>Timeline sesi · Surah {tilawahSessionDetail.session.surah_number}</b><p className="text-xs text-slate-500">{tilawahSessionDetail.chunks.length} chunk · warna dan status berasal dari alignment server</p></div><button type="button" onClick={() => setTilawahSessionDetail(null)} className="rounded-lg bg-white px-2 py-1 text-xs font-bold text-slate-600">Tutup</button></div><div className="space-y-2">{tilawahSessionDetail.chunks.map((chunk) => { const state = chunk.alignment_state || {}; const timestamps = Array.isArray(state.wordTimestamps) ? state.wordTimestamps as Array<{ word?: string; start?: number; end?: number }> : []; return <div key={chunk.id} className="rounded-lg bg-white p-3"><div className="flex flex-wrap items-center justify-between gap-2 text-xs"><b>Chunk {chunk.chunk_index + 1} · {chunk.matched_ayah ? `Ayat ${chunk.matched_ayah}` : 'Ayat belum terdeteksi'}</b><span className={`rounded-full px-2 py-1 font-bold ${chunk.sequence_status === 'in_order' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{chunk.sequence_status}</span></div>{chunk.transcript && <p className="mt-2 text-sm text-slate-700">“{chunk.transcript}”</p>}<div className="mt-2 flex flex-wrap gap-1">{timestamps.map((word, index) => <span key={`${chunk.id}-${index}`} className="rounded bg-cyan-50 px-1.5 py-0.5 text-[10px] text-cyan-800">{word.word} <span className="text-cyan-500">{Number(word.start || 0).toFixed(1)}–{Number(word.end || 0).toFixed(1)}s</span></span>)}</div>{tilawahChunkUrls[chunk.chunk_index] ? <audio controls preload="none" src={tilawahChunkUrls[chunk.chunk_index]} className="mt-2 w-full" /> : <p className="mt-2 text-[11px] text-slate-500">{chunk.storage_provider === 'cloudflare_r2' ? 'Audio sedang dimuat…' : 'Audio tidak tersimpan di R2; metadata tetap tersedia.'}</p>}<p className="mt-2 text-[11px] text-slate-500">Confidence {Math.round(Number(chunk.alignment_confidence || 0) * 100)}% · state {chunk.state}</p></div>; })}</div></div>}</div>
              <div className="mt-4 rounded-2xl border border-violet-200 bg-violet-50/40 p-4"><h4 className="mb-3 font-black text-slate-800">Rekaman tilawah R2</h4>{selected.recordings?.length ? <div className="grid gap-3 sm:grid-cols-2">{selected.recordings.map((recording) => <div key={recording.id} className="rounded-xl bg-white p-3"><div className="flex justify-between gap-2 text-sm font-bold"><span>{new Date(recording.created_at).toLocaleString('id-ID')}</span><span>{recording.score == null ? 'Belum dinilai' : `${recording.score}/100`}</span></div>{recordingUrls[recording.id] ? <audio controls preload="none" src={recordingUrls[recording.id]} className="mt-2 w-full" /> : <p className="mt-2 text-xs text-slate-500">Memuat audio…</p>}<p className="mt-1 text-xs text-slate-400">{recording.storage_provider} · {Math.round(Number(recording.byte_size || 0) / 1024)} KB</p></div>)}</div> : <p className="text-sm text-slate-500">Belum ada rekaman tersimpan di cloud.</p>}</div>
            </>}
          </section>
        </div>
      </div>
    </div>
  );
}
