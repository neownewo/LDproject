const hosts = new Set(['threads.com','www.threads.com','m.threads.com','threads.net','www.threads.net','m.threads.net'])
function parse(value) {
  try { const u = new URL(value); return u.protocol === 'https:' && !u.port && !u.username && !u.password && hosts.has(u.hostname) ? u : null } catch { return null }
}
export function canonicalThreadsPost(value) {
  const u = parse(value)
  const m = u?.pathname.replace(/%40/ig,'@').match(/^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/(@[A-Za-z0-9_.]+)\/post\/([A-Za-z0-9_-]+)(?:\/embed)?\/?$/i)
  return m ? `https://www.threads.net/${m[1]}/post/${m[2]}` : null
}
export function isThreadsShare(value) {
  return /^\/share\/[A-Za-z0-9_-]+\/?$/.test(parse(value)?.pathname || '')
}
export async function resolveThreadsPost(value, fetcher = fetch) {
  const direct = canonicalThreadsPost(value)
  if (direct) return direct
  if (!isThreadsShare(value)) return null
  let current = parse(value)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  try {
    for (let i=0; i<5; i++) {
      const response = await fetcher(current.href, {redirect:'manual', signal:controller.signal, headers:{Accept:'text/html'}})
      const location = response.headers.get('location')
      await response.body?.cancel()
      if (![301,302,303,307,308].includes(response.status) || !location) return null
      const next = parse(new URL(location,current).href)
      if (!next) return null
      const post = canonicalThreadsPost(next.href)
      if (post) return post
      current = next
    }
  } catch { return null } finally { clearTimeout(timer) }
  return null
}
