import { eventPayload } from './publicSubmission.js'
import { dbRequest } from './supabase.js'
import { requireAdmin } from './neiwneiwAuth.js'
import { getJsonBody, onlyMethods } from './http.js'
const fields = ['level', 'category', 'date', 'title', 'summary', 'tags', 'image', 'link', 'route', 'writer', 'description']
const levels = {guides:['beginner','intermediate','advanced','leisure']}
export async function handleContentAdmin(req,res,kind) {
  if (!requireAdmin(req,res)) return
  if (!onlyMethods(req,res,['GET','POST','PATCH','DELETE'])) return
  const table = kind === 'sunteam' ? 'sunteam_entries' : kind === 'events' ? 'event_entries' : 'guide_entries'
  try {
    if (req.method === 'GET') return res.status(200).json(await dbRequest(`${table}?select=*&order=sort_order.asc,id.asc`))
    if(kind==='sunteam' && req.method==='PATCH' && getJsonBody(req)?.characterSettings===true){
      const b=getJsonBody(req), title=String(b.title||'').trim(), level=String(b.level||'').trim(), originalTitle=String(b.originalTitle||b.title||'').trim();
      if(!originalTitle || originalTitle.length>100 || !title || title.length>100 || !/^[A-Za-z][A-Za-z0-9 _-]{0,59}$/.test(level) || typeof b.character_visible!=='boolean')return res.status(400).json({error:'請確認角色英文名稱及顯示設定'});
      const all=await dbRequest('sunteam_entries?select=title,level');
      if(all.some(r=>r.title!==originalTitle && (r.title===title || r.level.toLowerCase()===level.toLowerCase())))return res.status(400).json({error:'英文名稱已被其他角色使用'});
      const filter=encodeURIComponent('"'+originalTitle.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"');
      const rows=await dbRequest(`sunteam_entries?title=eq.${filter}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({title,level,character_visible:b.character_visible,updated_at:new Date().toISOString()})});
      return res.status(rows?.length?200:404).json(rows?.length?{ok:true}:{error:'NOT_FOUND'});
    }
    const id = req.query?.id
    if (req.method !== 'POST' && (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))) return res.status(400).json({error:'INVALID_ID'})
    const path = req.method === 'POST' ? table : `${table}?id=eq.${encodeURIComponent(id)}`
    if (req.method === 'DELETE') {
      const rows = await dbRequest(path,{method:'DELETE',headers:{Prefer:'return=representation'}})
      return res.status(rows?.length ? 200 : 404).json(rows?.length ? {ok:true} : {error:'NOT_FOUND'})
    }
    const body = getJsonBody(req)
    if (kind === 'events') {
      let payload; try { payload=eventPayload(body) } catch(e) { return res.status(400).json({error:e.message}) }
      payload.is_published=body.is_published===true; payload.updated_at=new Date().toISOString()
      const rows=await dbRequest(path,{method:req.method,headers:{Prefer:'return=representation'},body:JSON.stringify(payload)})
      return res.status(rows?.length ? 200 : 404).json(rows?.[0] || {error:'NOT_FOUND'})
    }
    const payload = Object.fromEntries(fields.map(f=>[f,String(body[f] ?? '').trim()]))
    if (!(kind==='sunteam'?/^[A-Za-z][A-Za-z0-9 _-]{0,59}$/.test(payload.level):levels[kind].includes(payload.level)) || !payload.title || (kind==='guides' && !payload.category)) return res.status(400).json({error:'請確認分類與標題'})
    if (payload.link && !/^https?:\/\//i.test(payload.link)) return res.status(400).json({error:'文章連結須為 HTTP(S)'})
    if (payload.image && !/^(https?:\/\/|\/(?!\/))/i.test(payload.image)) return res.status(400).json({error:'圖片路徑格式錯誤'})
    if (payload.route && !/^\/(?!\/)/.test(payload.route)) return res.status(400).json({error:'站內路由須以 / 開頭'})
    if (payload.date && !/^\d{4}-\d{2}-\d{2}$/.test(payload.date)) return res.status(400).json({error:'日期格式錯誤'})
    if(kind==='sunteam'){
      const all=await dbRequest('sunteam_entries?select=id,title,level,character_visible');
      const group=all.find(r=>r.title===payload.title && r.id!==id);
      if(group){payload.level=group.level;payload.character_visible=group.character_visible;}
      else {const old=all.find(r=>r.id===id);payload.character_visible=old?.character_visible??true;}
      if(all.some(r=>r.id!==id && r.title!==payload.title && r.level.toLowerCase()===payload.level.toLowerCase()))return res.status(400).json({error:'英文名稱已被其他角色使用'});
    }
    const order = Number(body.sort_order ?? 0)
    if (!Number.isInteger(order) || order < 0 || order > 2147483647) return res.status(400).json({error:'排序須為非負整數'})
    payload.sort_order=order; payload.is_published=body.is_published===true; payload.updated_at=new Date().toISOString()
    const rows=await dbRequest(path,{method:req.method,headers:{Prefer:'return=representation'},body:JSON.stringify(payload)})
    return res.status(rows?.length ? (req.method==='POST'?201:200):404).json(rows?.[0] || {error:'NOT_FOUND'})
  } catch(error) { console.error('content admin failed',error); return res.status(500).json({error:'內容維護失敗'}) }
}
