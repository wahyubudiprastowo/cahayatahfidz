import React, {useEffect,useState} from 'react';
import {readCardCurriculum} from '../../services/cardCurriculumService';

export function CardCurriculum({childId,onLaunch}:{childId:string;onLaunch:(id:string)=>void}) {
  const [progress,setProgress]=useState<ReturnType<typeof readCardCurriculum>|null>(null);
  useEffect(()=>{
    const refresh=()=>setProgress(readCardCurriculum(childId));
    refresh();window.addEventListener('storage',refresh);window.addEventListener('pageshow',refresh);
    return()=>{window.removeEventListener('storage',refresh);window.removeEventListener('pageshow',refresh);};
  },[childId]);
  if(!progress)return null;
  return <section aria-label="Jenjang belajar kartu" className="mb-4 rounded-2xl border border-teal-700 bg-teal-950/40 p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold"><span>Perjalanan Kartu Cahaya</span><span className="text-amber-200">★ {progress.total}/81</span></div>
    <ol className="my-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{progress.groups.map((stage,i)=><li key={stage.name} className="min-w-0 rounded-xl bg-slate-800 px-2 py-2 text-xs"><span className="block font-bold">{i+1}. {stage.name}</span><span className="text-slate-300">{stage.games.reduce((sum,g)=>sum+g.stars,0)}/{stage.games.length*9} bintang</span></li>)}</ol>
    <p role="status" className="mb-3 text-xs leading-relaxed text-teal-100">{progress.total===81?'Semua bintang terkumpul. Pilih tantangan favoritmu.':progress.dailyDone?'✓ Misi hari ini selesai. Bintang barumu sudah tersimpan.':'Misi hari ini: raih satu bintang baru, belajar sesuai ritmemu.'}</p>
    <button type="button" onClick={()=>onLaunch(progress.next.id)} className="min-h-11 w-full rounded-xl bg-teal-700 px-3 py-2 text-left text-sm font-bold text-white hover:bg-teal-600">Lanjut belajar: {progress.next.title} →</button>
  </section>;
}
