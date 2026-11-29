import { isUuid } from '../services/requestValidation';

export interface PresenceNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(request: Request): Promise<Response> };
}
interface SqlCursor<T> { toArray(): T[] }
export interface DurableSql {
  exec<T = Record<string, unknown>>(query: string, ...bindings: (string | number | null)[]): SqlCursor<T>;
}
interface DurableContext { storage: { sql: DurableSql } }
export type PresencePeer = {id:string;name:string;avatar:string;city:string;x:number;z:number;rotY:number;isJumping:boolean};
export const PRESENCE_TTL_MS = 20_000;
const respond = (data: unknown, status = 200, extra: Record<string,string> = {}) => Response.json(data, {status, headers:{'cache-control':'no-store',...extra}});
const finite = (value: unknown, max: number): value is number => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= max;

/** SQLite storage is shared across Worker isolates and survives object eviction. */
export class PresenceStore {
  constructor(private sql: DurableSql, private clock = Date.now) {
    sql.exec('CREATE TABLE IF NOT EXISTS peers (id TEXT PRIMARY KEY, data TEXT NOT NULL, x REAL NOT NULL, z REAL NOT NULL, seen INTEGER NOT NULL)');
    sql.exec('CREATE INDEX IF NOT EXISTS peers_seen ON peers(seen)');
  }
  update(peer: PresencePeer) {
    if (!isUuid(peer.id) || !finite(peer.x,80) || !finite(peer.z,80) || !finite(peer.rotY,Math.PI*4)) throw new Error('Invalid presence');
    this.prune();
    const existing = this.sql.exec('SELECT id FROM peers WHERE id=?',peer.id).toArray();
    const count = this.sql.exec<{n:number}>('SELECT count(*) AS n FROM peers').toArray()[0].n;
    if (!existing.length && count>=250) return false;
    this.sql.exec('INSERT INTO peers(id,data,x,z,seen) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,x=excluded.x,z=excluded.z,seen=excluded.seen', peer.id,JSON.stringify(peer),peer.x,peer.z,this.clock());
    return true;
  }
  remove(id:string) { this.sql.exec('DELETE FROM peers WHERE id=?',id); }
  prune() { this.sql.exec('DELETE FROM peers WHERE seen<=?',this.clock()-PRESENCE_TTL_MS); }
  list(viewer:string,limit:number) {
    this.prune();
    const origin=this.sql.exec<{x:number;z:number}>('SELECT x,z FROM peers WHERE id=?',viewer).toArray()[0] || {x:0,z:0};
    const count=this.sql.exec<{n:number}>('SELECT count(*) AS n FROM peers').toArray()[0].n;
    const peers=this.sql.exec<{data:string}>('SELECT data FROM peers WHERE id<>? ORDER BY (x-?)*(x-?)+(z-?)*(z-?) ASC,id LIMIT ?',viewer,origin.x,origin.x,origin.z,origin.z,Math.max(1,Math.min(24,limit))).toArray().map(p=>JSON.parse(p.data) as PresencePeer);
    return {ok:true,onlineCount:count,peers,serverTime:this.clock(),mode:'authenticated_presence'};
  }
}
export class World3DPresence {
  private store:PresenceStore;
  constructor(ctx:DurableContext) { this.store=new PresenceStore(ctx.storage.sql); }
  async fetch(request:Request) {
    const url=new URL(request.url), id=url.searchParams.get('viewer')||'';
    if(!isUuid(id)) return respond({error:'Profil tidak valid'},400);
    if(request.method==='POST') {
      const data=await request.text();if(data.length>2048)return respond({error:'Payload terlalu besar'},413);
      let peer:PresencePeer;try{peer=JSON.parse(data);if(peer.id!==id)return respond({error:'Profil tidak sesuai'},400);if(!this.store.update(peer))return respond({error:'Ruang sedang penuh'},503);}catch{return respond({error:'Presence tidak valid'},400);}
    }else if(request.method==='DELETE')this.store.remove(id);
    else if(request.method!=='GET')return respond({error:'Metode tidak didukung'},405,{allow:'GET, POST, DELETE'});
    return respond(this.store.list(id,Number(url.searchParams.get('limit'))||8));
  }
}

/** Persistent counters; client clocks and caller-selected limits are never used. */
export class RateLimitStore {
  constructor(private sql:DurableSql, private clock=Date.now){sql.exec('CREATE TABLE IF NOT EXISTS buckets (category TEXT PRIMARY KEY,started INTEGER NOT NULL,hits INTEGER NOT NULL)');}
  check(category:string,limit:number,windowMs=60_000){
    const now=this.clock(),cutoff=now-windowMs;
    this.sql.exec('DELETE FROM buckets WHERE started<=?',cutoff);
    const row=this.sql.exec<{hits:number;started:number}>('INSERT INTO buckets(category,started,hits) VALUES(?,?,1) ON CONFLICT(category) DO UPDATE SET hits=hits+1 RETURNING hits,started',category,now).toArray()[0];
    return {allowed:row.hits<=limit,retryAfter:Math.max(1,Math.ceil((row.started+windowMs-now)/1000))};
  }
}
export class ApiRateLimiter {
  private store:RateLimitStore;
  constructor(ctx:DurableContext){this.store=new RateLimitStore(ctx.storage.sql);}
  async fetch(request:Request){
    if(request.method!=='POST')return respond({error:'Metode tidak didukung'},405);
    const body=await request.json() as {category?:unknown};
    const category=String(body.category||'');
    const limits:Record<string,number>={ip:2400,presence:90,read:120,write:60,stream:600};
    if(!Object.hasOwn(limits,category))return respond({error:'Kategori tidak valid'},400);
    const result=this.store.check(category,limits[category]);
    return respond(result.allowed ? result : {...result,error:'Permintaan terlalu sering. Tunggu sebentar, lalu coba lagi.'},result.allowed?200:429,result.allowed?{}:{'Retry-After':String(result.retryAfter)});
  }
}

export async function enforceApiRateLimit(namespace:PresenceNamespace|undefined,identity:string,category:string):Promise<Response|null>{
  if(!namespace)return respond({error:'Layanan pembatasan permintaan belum tersedia'},503);
  try{
    const response=await namespace.get(namespace.idFromName(identity)).fetch(new Request('https://limiter.internal/check',{method:'POST',body:JSON.stringify({category})}));
    return response.ok?null:response;
  }catch{return respond({error:'Layanan sementara tidak tersedia'},503);}
}

interface Identity {id:string}
export async function handleWorldPresence(request:Request,user:Identity,namespace:PresenceNamespace|undefined,query:(sql:string,params:unknown[])=>Promise<Record<string,unknown>[]>):Promise<Response>{
  if(!['GET','POST','DELETE'].includes(request.method))return respond({error:'Metode tidak didukung'},405,{allow:'GET, POST, DELETE'});
  if(!namespace)return respond({error:'Presence online belum tersedia'},503);
  const url=new URL(request.url);let body:Record<string,unknown>={};
  if(request.method!=='GET'){
    const text=await request.text();if(new TextEncoder().encode(text).length>2048)return respond({error:'Payload terlalu besar'},413);
    try{body=JSON.parse(text);if(!body||typeof body!=='object'||Array.isArray(body))throw new Error();}catch{return respond({error:'JSON tidak valid'},400);}
  }
  const childId=body.childId||body.id||url.searchParams.get('childId');
  if(!isUuid(childId))return respond({error:'ID profil tidak valid'},400);
  // Identity and avatar/name cannot be supplied on behalf of another family.
  const children=await query('SELECT id FROM children WHERE id=$1 AND user_id=$2 LIMIT 1',[childId,user.id]);
  if(!children.length)return respond({error:'Profil anak tidak ditemukan'},404);
  const limit=Number(body.limit||url.searchParams.get('limit'));
  let peer:PresencePeer|undefined;
  if(request.method==='POST'){
    if(!finite(body.x,80)||!finite(body.z,80)||!finite(body.rotY,Math.PI*4)||typeof body.isJumping!=='boolean')return respond({error:'Posisi tidak valid'},400);
    peer={id:childId,name:`Santri ${childId.slice(0,4)}`,avatar:'🌱',city:'Online',x:body.x,z:body.z,rotY:body.rotY,isJumping:body.isJumping};
  }
  const stub=namespace.get(namespace.idFromName('cahaya-world-v1'));
  return stub.fetch(new Request(`https://presence.internal/room?viewer=${encodeURIComponent(childId)}&limit=${Number.isFinite(limit)?Math.max(1,Math.min(24,Math.trunc(limit))):8}`,{method:request.method,...(peer?{body:JSON.stringify(peer)}:{})}));
}
