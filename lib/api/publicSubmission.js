import { resolveThreadsPost, isThreadsShare } from './threadsResolver.js'
import { dbRequest } from './supabase.js'
import { getJsonBody } from './http.js'
function field(b,k,max,required=false){const v=b[k]??'';if(typeof v!=='string'||v.length>max|| (required&&!v.trim()))throw Error(`請確認 ${k} 欄位`);return v.trim()}
function url(b,k,required=false){const v=field(b,k,2000,required);if(!v)return '';try{const u=new URL(v);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href}catch{}throw Error('網址須為 HTTPS')}
function date(b,k){const v=field(b,k,10,true);if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw Error('日期格式錯誤');return v}
function threadsUrl(value,postOnly=false){try{const u=new URL(value);return ['threads.net','www.threads.net','threads.com','www.threads.com'].includes(u.hostname)&& (postOnly ? /^\/@[A-Za-z0-9_.]+\/post\/[A-Za-z0-9_-]+\/?$/.test(u.pathname) : /^\/@[A-Za-z0-9_.]+(?:\/post\/[A-Za-z0-9_-]+)?\/?$/.test(u.pathname))}catch{return false}}
export async function listEventCharacters(){
 const rows=await dbRequest('sunteam_entries?select=title&is_published=eq.true&character_visible=eq.true&order=sort_order.asc,id.asc');
 return [...new Set(rows.map(r=>String(r.title||'').trim()).filter(Boolean))];
}
export function eventPayload(b){const startDate=date(b,'startDate'),endDate=date(b,'endDate');if(endDate<startDate)throw Error('結束日期不得早於開始日期');return {title:field(b,'title',150,true),character:field(b,'character',60,true),area:field(b,'area',80,true),type:field(b,'type',80,true),startDate,endDate,officialName:field(b,'officialName',100),officialUrl:url(b,'officialUrl',true),address:field(b,'address',250),note:field(b,'note',2000),image:url(b,'image')}}
export async function submitContent(req,res,kind){
 if(!['guides','events'].includes(kind))return res.status(400).json({error:'投稿類型錯誤'})
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'格式錯誤'})
 const b=getJsonBody(req);let p;
 try{if(!b||typeof b!=='object'||Array.isArray(b)||JSON.stringify(b).length>16000)throw Error('投稿格式錯誤');if(b.website)throw Error('投稿格式錯誤');if(kind==='events'){p=eventPayload(b);if(!(await listEventCharacters()).includes(p.character)||!['北','中','南'].includes(p.area)||!['應援茶會','應援電視牆','其他'].includes(p.type))throw Error('請選擇有效的角色、地區及活動類型');if(!p.officialName)throw Error('官方帳號名稱未收到或為空白，請重新輸入帳號名稱');if(!threadsUrl(p.officialUrl)&&!isThreadsShare(p.officialUrl))throw Error('官方 Threads 連結格式錯誤，請貼上個人頁面、貼文或分享網址');if(p.image&&['threads.net','www.threads.net','threads.com','www.threads.com'].includes(new URL(p.image).hostname)&&!threadsUrl(p.image,true)&&!isThreadsShare(p.image))throw Error('主視覺請填寫 Threads 貼文網址');if(p.endDate<new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(new Date()))throw Error('活動已結束')}else{const category=field(b,'category',100,true);const levels=new Map([['新手獵人必看','beginner'],['中級獵人必看','intermediate'],['高級獵人必看','advanced'],['休閒獵人必看','leisure']]);const level=levels.get(category);if(!level)throw Error('分類錯誤');const writer=field(b,'writer',100,true).replace(/^@/,'');if(!/^[A-Za-z0-9_.]+$/.test(writer))throw Error('請填寫 Threads 英文帳號');p={level,category,title:field(b,'title',150,true),writer,summary:field(b,'summary',2000),tags:field(b,'tags',250),link:url(b,'link',true),image:'',date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(new Date())}}}catch(e){return res.status(400).json({error:e.message})}
 if(kind==='events'){for(const k of ['officialUrl','image'])if(isThreadsShare(p[k]))p[k]=(await resolveThreadsPost(p[k]))||p[k]}
 if(kind==='guides' && isThreadsShare(p.link)) p.link=(await resolveThreadsPost(p.link)) || p.link;
 const result=await dbRequest('rpc/submit_public_content',{method:'POST',body:JSON.stringify({kind,payload:p})});if(result==='duplicate')return res.status(409).json({error:'此文章或活動已投稿'});if(result==='limited')return res.status(429).json({error:'投稿過於頻繁，請稍後再試'});return res.status(201).json({ok:true})
}
