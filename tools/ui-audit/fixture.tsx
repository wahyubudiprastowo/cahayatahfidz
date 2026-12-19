// Local Vite-only fixture: never imported by the production entry or build.
import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import { AppAuthContext } from '../../src/components/auth/ClerkAuthContext';
import { StorageService } from '../../src/services/storageService';
import { CompanionService } from '../../src/services/companionService';
import { AyahPuzzle } from '../../src/components/game/AyahPuzzle';
import { SantriDuelArena } from '../../src/components/game/SantriDuelArena';
import { World3DExplorer } from '../../src/components/game/World3DExplorer';
import { GameHub } from '../../src/components/game/GameHub';
import { AdminDashboard } from '../../src/components/admin/AdminDashboard';
import { IqraMilestoneGameModal } from '../../src/components/alQuran/IqraMilestoneGameModal';
import { BerandaHome } from '../../src/components/beranda/BerandaHome';
import { ProVsFreeModal } from '../../src/components/subscription/ProVsFreeModal';
import { PaymentCheckoutModal } from '../../src/components/subscription/PaymentCheckoutModal';

const params = new URLSearchParams(location.search);
const mode = params.get('account') || 'free';
const signedIn = mode !== 'guest';
const userId = mode === 'pro' ? 'qa-pro' : 'qa-free';
const account = {...StorageService.getUserAccount(),isRegistered:signedIn,serverTier:mode==='pro'||mode==='foreign'||mode==='guest'?'pro':'free',serverEntitlementUserId:mode==='foreign'?'another-user':userId,planTier:'pro',entitlement:'lifetime'} as const;
// Intentionally preserve a stale legacy Pro plan, including for the Free case.
localStorage.setItem('cahaya_tahfiz_user_account',JSON.stringify(account));
const child = StorageService.getActiveChild();
if (params.get('cap') === '1') StorageService.recordPoints(child.id,'GAME',100,0,'Previous game daily cap','qa-cap','previous-game');
function Fixture() {
 const [open,setOpen] = useState(params.get('view') !== 'dashboard');
 const [version,refresh] = useState(0);
 const [authReady,setAuthReady] = useState(false);
 useEffect(()=>{const ready=()=>setAuthReady(true);window.addEventListener('qa-admin-loaded',ready);return()=>window.removeEventListener('qa-admin-loaded',ready)},[]);


 useEffect(()=>{const downgrade=()=>{const a=StorageService.getUserAccount();localStorage.setItem('cahaya_tahfiz_user_account',JSON.stringify({...a,serverTier:'free'}));refresh(v=>v+1)};window.addEventListener('qa-tier-free',downgrade);return()=>window.removeEventListener('qa-tier-free',downgrade)},[]);
 const companion = CompanionService.getCompanionData(child.id);
 if (params.get('view') === 'admin-gate') return <AppAuthContext.Provider value={{isLoaded:authReady,isSignedIn:params.get('auth')==='signed',userId:null,userEmail:params.get('auth')==='signed'?'other@gmail.com':null,getToken:async()=>'fixture-token',openSignIn:()=>window.dispatchEvent(new Event('qa-admin-sign-in')),signOut:async()=>{window.dispatchEvent(new Event('qa-admin-sign-out'));}}}><AdminDashboard isOpen onClose={()=>{}} currentUser={account}/></AppAuthContext.Provider>;
 if (params.get('view') === 'admin-ready') return <AppAuthContext.Provider value={{isLoaded:true,isSignedIn:true,userId:'admin-1',userEmail:'admin@brightacademy.sch.id',getToken:async()=>'fixture-token',openSignIn:()=>{},signOut:async()=>{}}}><AdminDashboard isOpen onClose={()=>{}} currentUser={{...account,email:'admin@brightacademy.sch.id',role:'super_admin'}}/></AppAuthContext.Provider>;
 if (params.get('view') === 'letters' || params.get('view') === 'letters-arena') return <IqraMilestoneGameModal isOpen arenaMode={params.get('view') === 'letters-arena'} initialMode="puzzle" activeJilid="1" pageNumber={5} childId={child.id} onClose={()=>window.dispatchEvent(new Event('qa-letters-close'))} speakArabic={text=>window.dispatchEvent(new CustomEvent('qa-letter-spoken',{detail:text}))} onEarnReward={(_,xp)=>{window.dispatchEvent(new CustomEvent('qa-letter-reward',{detail:xp}));return xp}}/>;
 if (params.get('view') === 'world') return <World3DExplorer child={child} companion={companion} onNavigateToLand={()=>{}} onLaunchMiniGame={()=>{}} onRefreshCompanion={()=>{}} onBackTo2DMap={()=>{}}/>;
 if (params.get('view') === 'plans' || params.get('view') === 'checkout') {
  return <AppAuthContext.Provider value={{isLoaded:true,isSignedIn:true,userId,userEmail:'wali@example.test',getToken:async()=>'fixture-token'}}>
   <main className="mx-auto max-w-7xl p-3"><BerandaHome child={StorageService.getActiveChild()} companion={companion} lastSession={{surahNumber:114,surahName:'An-Nas',blockNumber:1,startAyah:1,endAyah:6,mode:'dengar'}} blockProgressList={[]} ayahProgressList={[]} userAccount={account} onNavigateToTahfizStep={()=>{}} onResumeLastSession={()=>{}} onOpenMurojaahDue={()=>{}} onOpenRoom={()=>{}} onOpenWorldMap={()=>{}} onRefreshCompanion={()=>refresh(v=>v+1)} onNavigateToModule={()=>{}} onOpenCalendar={()=>{}} onOpenSmartGoalWizard={()=>{}} onOpenIbadahModal={()=>{}} /></main>
   {params.get('view') === 'plans' ? <ProVsFreeModal isOpen onClose={()=>{}} userAccount={account} onPlanChanged={()=>{}} onOpenCheckout={()=>{}} /> : <PaymentCheckoutModal isOpen onClose={()=>{}} selectedPlanId={params.get('plan') || '1_year'} userAccount={{...account,parentName:params.get('name') || 'Budi Santoso',email:params.get('email') || 'wali@contoh.com'}} onSuccess={()=>{}} />}
  </AppAuthContext.Provider>;
 }
 return <AppAuthContext.Provider value={{isLoaded:true,isSignedIn:signedIn,userId:signedIn?userId:null,getToken:async()=>null}}>
  {params.get('view') === 'gamehub' ? <GameHub childId={child.id} initialTab="games" userAccount={account}/> : params.get('view') === 'duel' ? <main className="p-3"><SantriDuelArena childId={child.id} onBack={()=>{}} /></main> : open ? <AyahPuzzle childId={child.id} onClose={()=>{setOpen(false);refresh(v=>v+1)}}/> : <main className="mx-auto max-w-7xl p-3" data-fixture-dashboard={version}><BerandaHome child={StorageService.getActiveChild()} companion={companion} lastSession={{surahNumber:114,surahName:'An-Nas',blockNumber:1,startAyah:1,endAyah:6,mode:'dengar'}} blockProgressList={[]} ayahProgressList={[]} userAccount={account} onNavigateToTahfizStep={()=>{}} onResumeLastSession={()=>{}} onOpenMurojaahDue={()=>{}} onOpenRoom={()=>{}} onOpenWorldMap={()=>{}} onRefreshCompanion={()=>refresh(v=>v+1)} onNavigateToModule={()=>{}} onOpenCalendar={()=>window.dispatchEvent(new Event('qa-calendar-open'))} onOpenSmartGoalWizard={()=>window.dispatchEvent(new Event('qa-goal-open'))} onOpenIbadahModal={()=>{}} /></main>}
 </AppAuthContext.Provider>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
