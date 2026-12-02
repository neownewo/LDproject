import { resolveThreadsPost, isThreadsShare, canonicalThreadsPost } from '../lib/api/threadsResolver.js'
import { submitContent, listEventCharacters } from '../lib/api/publicSubmission.js'
import { onlyMethods } from '../lib/api/http.js'
import { dbRequest, listGachaPools } from '../lib/api/supabase.js'

export default async function handler(req, res) {
  if (!onlyMethods(req, res, ['GET','POST'])) return
  try {
    const content = req.query?.content
    if (req.method === 'POST') return await submitContent(req,res,content)
    if (content === 'threads-resolve') {
      res.setHeader('Cache-Control','no-store')
      const url = req.query?.url
      if (typeof url !== 'string' || url.length > 2000 || (!isThreadsShare(url) && !canonicalThreadsPost(url))) return res.status(400).json({error:'INVALID_THREADS_URL'})
      const resolved = await resolveThreadsPost(url)
      return res.status(resolved ? 200 : 422).json({url:resolved})
    }
    if(content==='characters'){res.setHeader('Cache-Control','no-store');return res.status(200).json(await listEventCharacters())}
    const table = content === 'sunteam' ? 'sunteam_entries' : content === 'guides' ? 'guide_entries' : content === 'events' ? 'event_entries' : null
    if (content && !table) return res.status(400).json({error:'INVALID_CONTENT'})
    const rows = table ? await dbRequest(`${table}?select=${content === 'events' ? 'id,title,character,area,type,startDate,endDate,officialName,officialUrl,address,note,image,sort_order' : 'id,level,category,date,title,summary,tags,image,link,route,writer,description,sort_order'}&is_published=eq.true${content==='sunteam'?'&character_visible=eq.true':''}&order=sort_order.asc,id.asc`) : await listGachaPools({ publishedOnly: true })
    res.setHeader('Cache-Control', content ? 'no-store' : 's-maxage=60, stale-while-revalidate=300')
    return res.status(200).json(rows || [])
  } catch (error) {
    console.error(error)
    return res.status(500).json({ error: 'GACHA_READ_FAILED' })
  }
}
