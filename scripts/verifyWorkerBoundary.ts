import assert from 'node:assert/strict';
import worker from '../worker';
const assets={fetch:async()=>new Response('<html>fixture</html>',{headers:{'content-type':'text/html'}})};
for(const path of ['/api/world3d/presence','/api/mastery','/api/duel/matches','/api/leaderboard','/api/game-stats','/api/activity']){
 const response=await worker.fetch(new Request('https://test'+path),{ASSETS:assets});
 assert.equal(response.status,401,path+' anonymous access');
}
for(const path of ['/','/index.html','/sw.js','/games/brightoria/pulau-fathah-3d']){
 const response=await worker.fetch(new Request('https://test'+path),{ASSETS:assets});
 assert.match(response.headers.get('cache-control')||'',/no-store/);
}
const game=await worker.fetch(new Request('https://test/games/brightoria/pulau-fathah-3d?v=fixture'),{ASSETS:assets});
assert.equal(game.headers.get('cache-control'),'public, max-age=300, stale-while-revalidate=60');
for (const path of ['/games/brightoria/cards-3d/kartu-kembar-hijaiyah.html', '/games/brightoria/cards-3d/kartu-kembar-hijaiyah']) {
 const result = await worker.fetch(new Request('https://test'+path+'?v=fixture'), {ASSETS:assets});
 assert.match(result.headers.get('cache-control') || '', /max-age=300/);
}
for (const path of ['/games/brightoria/cards-v5/hujan-kartu.html', '/games/brightoria/cards-v5/hujan-kartu']) {
 const result = await worker.fetch(new Request('https://test'+path+'?v=fixture'), {ASSETS:assets});
 assert.match(result.headers.get('cache-control') || '', /no-store/, 'archived legacy 2D cards are never version-cached');
}
const unknown = await worker.fetch(new Request('https://test/games/brightoria/cards-3d/unknown.html?v=fixture'), {ASSETS:assets});
assert.match(unknown.headers.get('cache-control') || '', /no-store/);
const missing={fetch:async(req:Request)=>new URL(req.url).pathname==='/'?assets.fetch():new Response(null,{status:404})};
const bad=await worker.fetch(new Request('https://test/games/brightoria/not-a-real-game?v=fixture'),{ASSETS:missing});assert.match(bad.headers.get('cache-control')||'',/no-store/);
let authLookups=0;const blocked=await worker.fetch(new Request('https://test/api/mastery'),{ASSETS:assets,API_RATE_LIMITER:{idFromName:(n:string)=>n,get:()=>({fetch:async()=>{authLookups++;return new Response('{"error":"rate"}',{status:429,headers:{'Retry-After':'30'}})}})}});
assert.equal(blocked.status,429);assert.equal(blocked.headers.get('Retry-After'),'30');assert.equal(authLookups,1);
console.log('Worker boundaries: anonymous API rejection, pre-auth rate limit and versioned-game vs app-shell cache policy passed.');
