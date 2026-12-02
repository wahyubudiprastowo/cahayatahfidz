import { IMPORTED_CARD_GAMES } from '../data/importedCardGames';

const stages = [
  {name:'Kenal huruf', games:[['terbang','cards3d_terbang'],['fantasi','cards3d_fantasi']]},
  {name:'Harakat', games:[['kembar','cards3d_kembar'],['lembah','cards3d_lembah'],['duel','cards3d_duel'],['hujan','cards3d_hujan'],['pabrik','cards3d_pabrik']]},
  {name:'Tanwin', games:[['tanwin','cards3d_tanwin']]},
  {name:'Kalimat', games:[['kalimat','cards3d_kalimat']]},
] as const;
const prefix = 'cahaya:cards:cards-3d:bk3d:';
export function readCardCurriculum(childId:string, store:Pick<Storage,'getItem'|'setItem'>=localStorage, now=new Date()) {
  const suffix=`:profile:${encodeURIComponent(childId||'guest')}`;
  const totals:Record<string,number>={};
  const groups=stages.map(stage=>({...stage,games:stage.games.map(([key,id])=>{
    let value=0;
    try { const stars=JSON.parse(store.getItem(prefix+key+suffix)||'null')?.stars;
      if(Array.isArray(stars))value=[0,1,2].reduce((sum,i)=>sum+Math.max(0,Math.min(3,Number(stars[i])||0)),0);
    }catch{/* A damaged entry must not hide the gallery. */}
    totals[key]=value;
    return {key,stars:value,game:IMPORTED_CARD_GAMES.find(g=>g.id===id)!};
  })}));
  const total=Object.values(totals).reduce((a,b)=>a+b,0);
  const dailyKey=prefix+'daily-v21'+suffix;
  const date=`${now.getFullYear()}-${now.getMonth()+1}-${now.getDate()}`;
  let daily:{date:string;baseline:Record<string,number>;done:boolean}|undefined;
  try {daily=JSON.parse(store.getItem(dailyKey)||'null');}catch{/* Reset only the daily snapshot. */}
  if(!daily||daily.date!==date||!daily.baseline)daily={date,baseline:{...totals},done:false};
  daily.done=!!daily.done||Object.entries(totals).some(([key,value])=>value>(Number(daily!.baseline[key])||0));
  try {store.setItem(dailyKey,JSON.stringify(daily));}catch{/* Read-only storage still permits play. */}
  const all=groups.flatMap(s=>s.games);
  const starsByGameId=Object.fromEntries(all.map(item=>[item.game.id,item.stars])) as Record<string,number>;
  return {groups,total,starsByGameId,dailyDone:daily.done,next:(all.find(g=>g.stars<9)||all[0]).game};
}
