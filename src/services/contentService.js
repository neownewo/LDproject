export async function fetchContent(kind) {
  const response = await fetch(`/api/gacha?content=${encodeURIComponent(kind)}`)
  if (!response.ok) throw new Error('內容讀取失敗')
  const data = await response.json()
  if (!Array.isArray(data)) throw new Error('內容格式錯誤')
  return data
}
