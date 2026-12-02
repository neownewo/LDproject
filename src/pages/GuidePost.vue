<template>
  <AppLayout>
    <section class="post-shell">
      <div class="post-header">
        <button class="back-btn" type="button" @click="goBack">← 返回攻略列表</button>

        <p class="eyebrow">SUNTEAM ARTICLE</p>
        <h1>{{ articleTitle }}</h1>

        <div class="post-meta">
          <span v-if="category">{{ category }}</span>
          <span v-if="date">{{ date }}</span>

          <a v-if="articleUrl" :href="articleUrl" target="_blank" rel="noopener noreferrer">
            另開文章
          </a>

          <a
            v-if="writer"
            :href="writerThreadsUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="writer-link"
          >
            作者：{{ writerDisplayName }}
          </a>
        </div>
      </div>

      <div v-if="embedType === 'threads'" class="embed-frame-card threads-frame-card">
        <div ref="threadsContainer" class="threads-container" :key="embedUrl"></div>
        <p class="threads-help">若貼文無法顯示或需要登入，請使用上方「另開文章」。</p>
      </div>
      <div v-else-if="embedType === 'threads-share'" class="empty-state">
        {{ resolvingThreads ? '正在解析 Threads 分享連結…' : '暫時無法解析 Threads 分享連結，請使用上方「另開文章」閱讀。' }}
      </div>
      <div v-else-if="embedType === 'threads-link'" class="empty-state">
        此 Threads 連結不是完整貼文網址，請使用「另開文章」，或改填含 /post/ 的貼文網址。
      </div>
      <div
        v-else-if="embedUrl && shouldShowIframe"
        class="embed-frame-card"
        :class="`${embedType}-frame-card`"
      >
        <iframe
          :key="embedUrl"
          :src="embedUrl"
          class="embed-frame"
          :class="`${embedType}-frame`"
          frameborder="0"
          allowfullscreen="true"
          mozallowfullscreen="true"
          webkitallowfullscreen="true"
          loading="lazy"
          @load="handleIframeLoad"
        ></iframe>
        <p v-if="embedType === 'threads'" class="threads-help">若貼文無法顯示或需要登入，請使用上方「另開文章」。</p>
      </div>

      <div v-else-if="embedUrl && showEmbedFallback" class="embed-fallback-card">
        <p>您所使用的瀏覽器不支援嵌入畫面，請點上方「另開文章」閱讀</p>
      </div>

      <div v-else class="empty-state">
        此文章無法站內預覽，請點上方「另開文章」閱讀。
      </div>
    </section>
  </AppLayout>
</template>

<script setup>
import '../styles/common.css'
import { computed, ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppLayout from './AppLayout.vue'

const route = useRoute()
const router = useRouter()

// 從 Guides.vue 傳進來：/guide-post?title=xxx&link=Notion網址
const articleUrl = computed(() => {
  // 文章嵌入來源只能抓「文章連結」
  // 避免誤抓「文章縮圖連結固定勾選即可」
  const url =
    route.query['文章連結'] ||
    route.query.articleUrl ||
    route.query.contentUrl ||
    route.query.link ||
    route.query.url ||
    ''

  const raw = typeof url === 'string' ? extractUrlFromInput(url) : ''
  try { const u = new URL(raw); return ['https:','http:'].includes(u.protocol) ? u.href : '' } catch { return '' }
})

const articleTitle = computed(() => {
  const title =
    route.query.title ||
    route.query['攻略標題'] ||
    route.params.slug ||
    '攻略文章'

  return typeof title === 'string' ? title : '攻略文章'
})

const category = computed(() => {
  const value =
    route.query.category ||
    route.query['類別'] ||
    ''

  return typeof value === 'string' ? value : ''
})

const date = computed(() => {
  const value =
    route.query.date ||
    route.query['文章上傳日'] ||
    ''

  return typeof value === 'string' ? value : ''
})

const writer = computed(() => {
  const value =
    route.query.writer ||
    route.query['作者名稱'] ||
    route.query.author ||
    ''

  return typeof value === 'string' ? value.trim() : ''
})

const writerDisplayName = computed(() => {
  if (!writer.value) return ''
  return writer.value.startsWith('@') ? writer.value : `@${writer.value}`
})

const writerThreadsUrl = computed(() => getWriterThreadsUrl(writer.value))

// 支援 Google Sheet 直接填：
// 1. Notion 一般網址 / Notion embed 網址
// 2. Google Slides 一般分享網址 / 發佈到網路網址 / iframe embed 程式碼
const resolvedThreads = ref('')
const resolvingThreads = ref(false)
let resolveVersion = 0
let resolveController
watch(articleUrl, async (url) => {
  const version = ++resolveVersion
  resolveController?.abort()
  resolvedThreads.value = ''
  resolvingThreads.value = false
  if (buildEmbedData(url).type !== 'threads-share') return
  resolvingThreads.value = true
  const controller = new AbortController()
  resolveController = controller
  try {
    const response = await fetch('/api/gacha?content=threads-resolve&url=' + encodeURIComponent(url), {signal:controller.signal})
    if (!response.ok) return
    const data = await response.json()
    if (version === resolveVersion && buildEmbedData(data.url || '').type === 'threads') resolvedThreads.value = data.url
  } catch { /* 保留原始連結 */ }
  finally { if (version === resolveVersion) resolvingThreads.value = false }
}, {immediate:true})
const embedData = computed(() => buildEmbedData(resolvedThreads.value || articleUrl.value))
const embedUrl = computed(() => embedData.value.url)
const embedType = computed(() => embedData.value.type || 'notion')

const threadsContainer = ref(null)
let threadsRenderVersion = 0
async function renderThreads() {
  const version = ++threadsRenderVersion
  await nextTick()
  if (version !== threadsRenderVersion || embedType.value !== 'threads' || !threadsContainer.value) return
  const container = threadsContainer.value
  container.replaceChildren()
  const quote = document.createElement('blockquote')
  quote.className = 'text-post-media'
  quote.setAttribute('data-text-post-permalink', embedUrl.value)
  quote.setAttribute('data-text-post-version', '0')
  quote.style.cssText = 'width:100%;max-width:550px;min-width:0;margin:0 auto;padding:0;box-sizing:border-box;'
  const link = document.createElement('a')
  link.href = embedUrl.value
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.textContent = '在 Threads 查看原始貼文'
  quote.appendChild(link)
  container.appendChild(quote)
  const script = document.createElement('script')
  script.async = true
  script.src = 'https://www.threads.net/embed.js'
  container.appendChild(script)
}

const iframeLoaded = ref(false)
const iframeFailed = ref(false)
let notionLoadTimer = null

const isNotionEmbed = computed(() => embedType.value === 'notion')
const shouldShowIframe = computed(() => !isNotionEmbed.value || !iframeFailed.value)
const showEmbedFallback = computed(() => isNotionEmbed.value && iframeFailed.value)

function handleIframeLoad() {
  iframeLoaded.value = true

  if (notionLoadTimer) {
    clearTimeout(notionLoadTimer)
    notionLoadTimer = null
  }
}

function startNotionLoadTimer() {
  iframeLoaded.value = false
  iframeFailed.value = false

  if (notionLoadTimer) {
    clearTimeout(notionLoadTimer)
    notionLoadTimer = null
  }

  if (!isNotionEmbed.value || !embedUrl.value) return

  notionLoadTimer = setTimeout(() => {
    if (!iframeLoaded.value) {
      iframeFailed.value = true
    }
  }, 5000)
}

onMounted(() => {
  startNotionLoadTimer()
  renderThreads()
})

watch([embedUrl, embedType], () => {
  startNotionLoadTimer()
  renderThreads()
})

onBeforeUnmount(() => {
  threadsRenderVersion++
  resolveVersion++
  resolveController?.abort()
  if (notionLoadTimer) {
    clearTimeout(notionLoadTimer)
  }
})

function buildEmbedData(rawValue) {
  const url = extractUrlFromInput(rawValue)
  if (!url) return { type: '', url: '' }

  const parsed = new URL(url)
  if (['threads.net','www.threads.net','threads.com','www.threads.com','m.threads.net','m.threads.com'].includes(parsed.hostname)) {
    const path = parsed.pathname.replace(/%40/ig, '@')
    const match = path.match(/^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/(@[A-Za-z0-9_.]+)\/post\/([A-Za-z0-9_-]+)(?:\/embed)?\/?$/i)
    if (match) return { type: 'threads', url: `https://www.threads.net/${match[1]}/post/${match[2]}` }
    if (/^\/share\/[A-Za-z0-9_-]+\/?$/.test(path)) return {type:'threads-share',url:''}
    return { type: 'threads-link', url: '' }
  }
  if (parsed.hostname === 'drive.google.com') {
    const id = parsed.pathname.match(/^\/file\/d\/([\w-]+)(?:\/|$)/)?.[1] || parsed.searchParams.get('id')
    if (id && /^[\w-]+$/.test(id)) return {type:'pdf',url:`https://drive.google.com/file/d/${id}/preview`}
  }
  if (parsed.hostname === 'docs.google.com' && parsed.pathname.startsWith('/presentation/')) {
    return {
      type: 'slides',
      url: buildGoogleSlidesEmbedUrl(url)
    }
  }

  if (!(parsed.hostname === 'notion.so' || parsed.hostname.endsWith('.notion.so') || parsed.hostname === 'notion.site' || parsed.hostname.endsWith('.notion.site'))) return {type:'',url:''}
  return {
    type: 'notion',
    url: buildNotionEmbedUrl(url)
  }
}

function getWriterThreadsUrl(writer) {
  if (!writer) return '#'

  const value = String(writer).trim()

  if (value.startsWith('http://') || value.startsWith('https://')) {
    return value
  }

  const cleanWriter = value.replace('@', '').trim()

  return /^[A-Za-z0-9_.]+$/.test(cleanWriter) ? `https://www.threads.com/@${cleanWriter}` : '#'
}

function extractUrlFromInput(value) {
  if (!value) return ''

  const text = String(value).trim()

  // 如果 Sheet 裡直接貼 Google iframe embed code，就自動抓 src
  const iframeSrcMatch = text.match(/<iframe[^>]*\ssrc=["']([^"']+)["'][^>]*>/i)
  if (iframeSrcMatch?.[1]) {
    return iframeSrcMatch[1].trim()
  }

  return text
}

function isGoogleSlidesUrl(url) {
  return /docs\.google\.com\/presentation\//i.test(url)
}

function isNotionUrl(url) {
  return /notion\.site|notion\.so/i.test(url)
}

function buildGoogleSlidesEmbedUrl(url) {
  try {
    const parsed = new URL(url)

    // 已經是可嵌入網址，直接補上常用參數後回傳
    if (parsed.pathname.includes('/embed') || parsed.pathname.includes('/pubembed')) {
      if (!parsed.searchParams.has('start')) parsed.searchParams.set('start', 'false')
      if (!parsed.searchParams.has('loop')) parsed.searchParams.set('loop', 'false')
      if (!parsed.searchParams.has('delayms')) parsed.searchParams.set('delayms', '5000')
      return parsed.toString()
    }

    // 發佈到網路的 /pub 或 /pubhtml 轉 /pubembed
    if (parsed.pathname.includes('/pub') || parsed.pathname.includes('/pubhtml')) {
      parsed.pathname = parsed.pathname
        .replace('/pubhtml', '/pubembed')
        .replace('/pub', '/pubembed')
      parsed.searchParams.set('start', parsed.searchParams.get('start') || 'false')
      parsed.searchParams.set('loop', parsed.searchParams.get('loop') || 'false')
      parsed.searchParams.set('delayms', parsed.searchParams.get('delayms') || '5000')
      return parsed.toString()
    }

    // 一般分享網址：https://docs.google.com/presentation/d/{id}/edit
    const normalIdMatch = parsed.pathname.match(/\/presentation\/d\/([^/]+)/)
    if (normalIdMatch?.[1]) {
      return `https://docs.google.com/presentation/d/${normalIdMatch[1]}/embed?start=false&loop=false&delayms=5000`
    }

    // 發佈網址：https://docs.google.com/presentation/d/e/{id}/...
    const publishIdMatch = parsed.pathname.match(/\/presentation\/d\/e\/([^/]+)/)
    if (publishIdMatch?.[1]) {
      return `https://docs.google.com/presentation/d/e/${publishIdMatch[1]}/pubembed?start=false&loop=false&delayms=5000`
    }

    return url
  } catch (error) {
    console.warn('Google Slides link 格式無法轉換：', url, error)
    return url
  }
}

function buildNotionEmbedUrl(url) {
  if (!url) return ''

  try {
    const parsed = new URL(url)

    // 已經是 Notion embed URL，直接修正 /ebd// 成 /ebd/
    if (parsed.pathname.includes('/ebd/')) {
      parsed.pathname = parsed.pathname.replace(/\/ebd\/+/g, '/ebd/')
      return parsed.toString()
    }

    const notionId = extractNotionPageId(parsed)
    if (!notionId) return url

    // 優先使用原本的 notion.site 網域，保留你的 workspace domain
    const host = parsed.hostname.includes('notion.site')
      ? parsed.hostname
      : 'www.notion.so'

    return `https://${host}/ebd/${notionId}`
  } catch (error) {
    console.warn('Notion link 格式無法轉換：', url, error)
    return url
  }
}

function extractNotionPageId(parsedUrl) {
  const pathname = decodeURIComponent(parsedUrl.pathname)
  const pathMatch = pathname.match(/([a-f0-9]{32})(?:[/?#-]|$)/i)
  if (pathMatch?.[1]) return pathMatch[1]

  const queryId = parsedUrl.searchParams.get('p') || parsedUrl.searchParams.get('page')
  const queryMatch = queryId?.match(/([a-f0-9]{32})/i)
  if (queryMatch?.[1]) return queryMatch[1]

  return ''
}

function goBack() {
  if (window.history.length > 1) {
    router.back()
    return
  }

  router.push('/guides')
}
</script>

<style scoped>
.post-shell {
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  display: grid;
  gap: 18px;
}

.post-header,
.embed-frame-card,
.empty-state {
  border: 1px solid rgba(226, 232, 240, 0.9);
  border-radius: 24px;
  background: rgba(255, 255, 255, 0.9);
  box-shadow: 0 18px 42px rgba(31, 41, 55, 0.08);
}

.post-header {
  padding: 24px;
}

.back-btn {
  display: inline-flex;
  align-items: center;
  margin-bottom: 18px;
  border: 0;
  border-radius: 999px;
  padding: 8px 14px;
  cursor: pointer;
  background: rgba(243, 244, 246, 0.95);
  color: rgba(55, 65, 81, 0.95);
  font-weight: 800;
}

.back-btn:hover {
  background: rgba(229, 231, 235, 0.95);
}

.eyebrow {
  margin: 0 0 8px;
  color: rgba(99, 102, 241, 0.86);
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.14em;
}

.post-header h1 {
  margin: 0;
  color: rgba(17, 24, 39, 0.92);
  font-size: clamp(26px, 4vw, 40px);
  line-height: 1.2;
}

.post-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 14px;
  color: rgba(107, 114, 128, 0.96);
  font-size: 13px;
  font-weight: 800;
}

.post-meta span,
.post-meta a {
  border-radius: 999px;
  padding: 6px 10px;
  background: rgba(246, 199, 216, 0.24);
  color: rgba(75, 85, 99, 0.94);
  text-decoration: none;
}

.post-meta a {
  background: rgba(184, 217, 255, 0.34);
  color: rgba(79, 70, 229, 0.94);
}

.embed-frame-card {
  overflow: hidden;
  padding: 0;
}

.embed-frame {
  display: block;
  width: 100%;
  min-height: 76vh;
  border: 0;
  border-radius: 24px;
  background: #fff;
}

.pdf-frame { height: 75vh; height: 75dvh; min-height: 360px; }
.threads-frame-card { max-width: 550px; width: 100%; min-width: 0; box-sizing: border-box; margin-inline: auto; }
.threads-container { width: 100%; min-width: 0; overflow-x: auto; }
.threads-container :deep(iframe) { max-width: 100% !important; min-width: 0 !important; }
.threads-frame { height: 75vh; min-height: 420px; border-radius: 12px; }
.threads-help { padding: 10px; font-size: 13px; overflow-wrap: anywhere; }
.slides-frame {
  aspect-ratio: 16 / 9;
  min-height: auto;
  height: auto;
}

.empty-state {
  padding: 28px;
  color: rgba(107, 114, 128, 0.96);
  text-align: center;
}

@media (max-width: 720px) {
  .post-header,
  .empty-state {
    border-radius: 18px;
    padding: 18px;
  }

  .embed-frame-card,
  .notion-frame {
    border-radius: 18px;
  }

  .embed-frame {
    min-height: 72vh;
  }

  .slides-frame {
    min-height: auto;
  }
}

.writer-link {
  color: #8b5cf6;
  font-weight: 700;
  text-decoration: none;
}

.writer-link:hover {
  text-decoration: underline;
}

.embed-fallback-card {
  margin: 24px 0;
  padding: 28px 22px;
  border-radius: 20px;
  background: #faf5ff;
  border: 1px solid #d8b4fe;
  color: #6b21a8;
  text-align: center;
  line-height: 1.8;
  font-weight: 700;
}

</style>
