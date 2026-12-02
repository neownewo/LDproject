import { listPublishedGachaPools } from './supabase.js'

function parseList(value, separator = /[、，,\/／|]/) {
  return String(value || '').split(separator).map((item) => item.trim()).filter(Boolean)
}

function normalizeDate(value) {
  if (!value) return ''
  const raw = String(value).trim().replace(/[.\/]/g, '-')
  const match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (!match) return ''
  const [, y, m, d] = match
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function resolvePoolType(rawType, characters) {
  const type = String(rawType || '').toLowerCase()
  if (type.includes('免費') || type.includes('free')) return 'free'
  if (type.includes('daily') || type.includes('日卡')) return 'daily'
  if (type.includes('multi') || type.includes('多人') || characters.length > 1) return 'multi'
  return 'single'
}

function normalizeManagedPool(item) {
  return {
    poolKey: item.legacy_pool_key || `supabase:${item.id}`,
    source: 'supabase',
    name: String(item.name || '').trim(),
    startDate: normalizeDate(item.start_date),
    endDate: normalizeDate(item.end_date) || normalizeDate(item.start_date),
    images: Array.isArray(item.image_urls) ? item.image_urls.filter(Boolean) : [],
    characters: Array.isArray(item.characters) ? item.characters.filter(Boolean) : [],
    note: String(item.note || '').trim(),
    isRerun: Boolean(item.is_rerun),
    poolType: resolvePoolType(item.pool_type, item.characters || []),
  }
}

async function getManagedPools() {
  const rows = await listPublishedGachaPools()
  return (Array.isArray(rows) ? rows : [])
    .map(normalizeManagedPool)
    .filter((pool) => pool.name && pool.startDate && pool.poolType !== 'free' && !pool.isRerun)
}

function buildPoolCards(pool) {
  const images = Array.isArray(pool.images) ? pool.images.filter(Boolean) : []
  const characters = Array.isArray(pool.characters) ? pool.characters.filter(Boolean) : []
  const cardNames = parseList(pool.note, /[、，,]/)

  let count = 1
  if (pool.poolType === 'daily') count = Math.max(2, images.length, cardNames.length)
  else if (pool.poolType === 'multi') count = images.length || cardNames.length || characters.length || 1

  return Array.from({ length: count }, (_, index) => ({
    cardKey: `card:${index}`,
    cardIndex: index,
    label: cardNames[index] || characters[index] || `卡片 ${index + 1}`,
    imageUrl: images[index] || '',
  }))
}

export async function getRecordPools() {
  const pools = await getManagedPools()
  return pools.map((pool) => ({ ...pool, cards: buildPoolCards(pool) }))
    .sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)))
}
