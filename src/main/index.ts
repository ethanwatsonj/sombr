import {
  app,
  BrowserWindow,
  BrowserView,
  ipcMain,
  Menu,
  shell
} from 'electron'
import { join } from 'path'
import { readFile, writeFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import { Readability } from '@mozilla/readability'
import { parseHTML } from 'linkedom'

// Product name for macOS menu bar / dock (must run before ready in most cases).
app.setName('Sombr')
if (process.platform === 'darwin') {
  process.title = 'Sombr'
}

export type NoteKind = 'user' | 'clip' | 'agent'

export interface NoteMessage {
  id: string
  kind: NoteKind
  body: string
  title?: string
  url?: string
  createdAt: string
}

interface NotesStore {
  messages: NoteMessage[]
}

export type EntityType = 'person' | 'project' | 'area'

export interface EntityLink {
  id: string
  url: string
  label: string
}

export interface Entity {
  id: string
  name: string
  type: EntityType | null
  description: string
  links: EntityLink[]
  archived: boolean
  createdAt: string
  updatedAt: string
}

interface EntitiesStore {
  entities: Entity[]
}

const NOTES_FILE = 'notes-thread.json'
const ENTITIES_FILE = 'entities.json'
const DEFAULT_URL = 'https://example.com/'
const ENTITIES_WIDTH = 240
const NOTES_WIDTH = 360
const CHROME_HEIGHT = 52

let mainWindow: BrowserWindow | null = null
let browserView: BrowserView | null = null
let currentUrl = DEFAULT_URL
let isLoading = false

function notesPath(): string {
  return join(app.getPath('userData'), NOTES_FILE)
}

function entitiesPath(): string {
  return join(app.getPath('userData'), ENTITIES_FILE)
}

async function ensureUserDataDir(): Promise<void> {
  const dir = app.getPath('userData')
  if (!existsSync(dir)) await mkdir(dir, { recursive: true })
}

async function loadNotes(): Promise<NotesStore> {
  try {
    const raw = await readFile(notesPath(), 'utf8')
    const parsed = JSON.parse(raw) as NotesStore
    if (!Array.isArray(parsed.messages)) return { messages: [] }
    return parsed
  } catch {
    return { messages: [] }
  }
}

async function saveNotes(store: NotesStore): Promise<void> {
  await ensureUserDataDir()
  await writeFile(notesPath(), JSON.stringify(store, null, 2), 'utf8')
}

function normalizeEntity(raw: Partial<Entity> & { id: string; name: string }): Entity {
  const type = raw.type
  const validType =
    type === 'person' || type === 'project' || type === 'area' ? type : null
  const links = Array.isArray(raw.links)
    ? raw.links
        .filter((l): l is EntityLink => Boolean(l && typeof l.url === 'string'))
        .map((l) => ({
          id: typeof l.id === 'string' && l.id ? l.id : crypto.randomUUID(),
          url: String(l.url).trim(),
          label: typeof l.label === 'string' ? l.label : ''
        }))
        .filter((l) => l.url)
    : []
  const now = new Date().toISOString()
  return {
    id: raw.id,
    name: String(raw.name || '').trim() || 'Untitled',
    type: validType,
    description: typeof raw.description === 'string' ? raw.description : '',
    links,
    archived: Boolean(raw.archived),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now
  }
}

async function loadEntities(): Promise<EntitiesStore> {
  try {
    const raw = await readFile(entitiesPath(), 'utf8')
    const parsed = JSON.parse(raw) as { entities?: unknown }
    if (!Array.isArray(parsed.entities)) return { entities: [] }
    const entities: Entity[] = []
    for (const item of parsed.entities) {
      if (!item || typeof item !== 'object') continue
      const e = item as Partial<Entity>
      if (typeof e.id !== 'string' || typeof e.name !== 'string') continue
      entities.push(normalizeEntity(e as Partial<Entity> & { id: string; name: string }))
    }
    return { entities }
  } catch {
    return { entities: [] }
  }
}

async function saveEntities(store: EntitiesStore): Promise<void> {
  await ensureUserDataDir()
  await writeFile(entitiesPath(), JSON.stringify(store, null, 2), 'utf8')
}

function layoutBrowserView(): void {
  if (!mainWindow || !browserView) return
  const [width, height] = mainWindow.getContentSize()
  const sideWidth = ENTITIES_WIDTH + NOTES_WIDTH
  const browserWidth = Math.max(320, width - sideWidth)
  browserView.setBounds({
    x: ENTITIES_WIDTH,
    y: CHROME_HEIGHT,
    width: browserWidth,
    height: Math.max(200, height - CHROME_HEIGHT)
  })
  browserView.setAutoResize({ width: true, height: true })
}

function emitNavState(): void {
  if (!mainWindow || !browserView) return
  const wc = browserView.webContents
  mainWindow.webContents.send('nav:state', {
    url: currentUrl,
    canGoBack: wc.navigationHistory?.canGoBack?.() ?? wc.canGoBack(),
    canGoForward: wc.navigationHistory?.canGoForward?.() ?? wc.canGoForward(),
    isLoading
  })
}

function attachBrowserView(win: BrowserWindow): void {
  browserView = new BrowserView({
    webPreferences: {
      contextIsolation: true,
      sandbox: true
    }
  })
  win.setBrowserView(browserView)
  layoutBrowserView()

  const wc = browserView.webContents
  wc.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  wc.on('did-start-loading', () => {
    isLoading = true
    emitNavState()
  })
  wc.on('did-stop-loading', () => {
    isLoading = false
    currentUrl = wc.getURL() || currentUrl
    emitNavState()
  })
  wc.on('did-navigate', (_e, url) => {
    currentUrl = url
    emitNavState()
  })
  wc.on('did-navigate-in-page', (_e, url) => {
    currentUrl = url
    emitNavState()
  })
  wc.on('page-title-updated', () => emitNavState())

  void wc.loadURL(DEFAULT_URL)
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 800,
    minWidth: 1100,
    minHeight: 600,
    title: 'Sombr',
    backgroundColor: '#fafafa',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 14 },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  attachBrowserView(mainWindow)
  mainWindow.on('resize', () => layoutBrowserView())

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

async function extractPageHtml(): Promise<{ html: string; url: string; title: string }> {
  if (!browserView) throw new Error('No browser view')
  const wc = browserView.webContents
  const url = wc.getURL()
  const title = wc.getTitle()
  const html = await wc.executeJavaScript(
    `document.documentElement.outerHTML`,
    true
  )
  return { html: String(html), url, title }
}

function parseArticle(html: string, url: string): {
  title: string
  byline: string
  textContent: string
  content: string
} | null {
  try {
    const { document } = parseHTML(html)
    // Readability uses document location for absolute URLs
    try {
      Object.defineProperty(document, 'URL', { value: url, configurable: true })
    } catch {
      /* ignore */
    }
    const reader = new Readability(document as unknown as Document)
    const article = reader.parse()
    if (!article) return null
    return {
      title: article.title || 'Untitled',
      byline: article.byline || '',
      textContent: article.textContent || '',
      content: article.content || ''
    }
  } catch {
    return null
  }
}

type PresenceLink = { url: string; label: string }

const SOCIAL_HOST_LABELS: Array<{ match: RegExp; label: string }> = [
  { match: /(^|\.)linkedin\.com$/i, label: 'LinkedIn' },
  { match: /(^|\.)(twitter|x)\.com$/i, label: 'X / Twitter' },
  { match: /(^|\.)github\.com$/i, label: 'GitHub' },
  { match: /(^|\.)gitlab\.com$/i, label: 'GitLab' },
  { match: /(^|\.)instagram\.com$/i, label: 'Instagram' },
  { match: /(^|\.)(youtube|youtu)\.be$/i, label: 'YouTube' },
  { match: /(^|\.)youtube\.com$/i, label: 'YouTube' },
  { match: /(^|\.)medium\.com$/i, label: 'Medium' },
  { match: /(^|\.)substack\.com$/i, label: 'Substack' },
  { match: /(^|\.)behance\.net$/i, label: 'Behance' },
  { match: /(^|\.)dribbble\.com$/i, label: 'Dribbble' },
  { match: /(^|\.)spotify\.com$/i, label: 'Spotify' },
  { match: /(^|\.)mastodon\./i, label: 'Mastodon' },
  { match: /(^|\.)bsky\.app$/i, label: 'Bluesky' },
  { match: /(^|\.)tiktok\.com$/i, label: 'TikTok' },
  { match: /(^|\.)threads\.net$/i, label: 'Threads' },
  { match: /(^|\.)facebook\.com$/i, label: 'Facebook' }
]

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function labelForUrl(url: string): string {
  const host = hostOf(url)
  for (const row of SOCIAL_HOST_LABELS) {
    if (row.match.test(host)) return row.label
  }
  if (/portfolio|about|work|projects/i.test(url)) return 'Portfolio'
  return host || 'Link'
}

function isPresenceCandidate(url: string, pageUrl: string): boolean {
  try {
    const u = new URL(url)
    if (!/^https?:$/i.test(u.protocol)) return false
    const host = u.hostname.replace(/^www\./, '')
    const pageHost = hostOf(pageUrl)
    if (SOCIAL_HOST_LABELS.some((r) => r.match.test(host))) return true
    // Same-site about / contact / work pages
    if (host === pageHost && /\/(about|contact|work|projects|portfolio|bio|cv|resume)(\/|$)/i.test(u.pathname)) {
      return true
    }
    // External personal-looking hosts linked from profiles
    if (
      host !== pageHost &&
      !/(google|gstatic|cloudflare|facebook\.net|doubleclick|analytics|cdn\.|fonts\.)/i.test(host) &&
      /portfolio|personal|\.me$|\.dev$|\.io$/i.test(host)
    ) {
      return true
    }
    return false
  } catch {
    return false
  }
}

function extractMeta(html: string, pageUrl: string): {
  description: string
  ogTitle: string
  ogSite: string
  candidateLinks: PresenceLink[]
} {
  try {
    const { document } = parseHTML(html)
    const metaContent = (sel: string): string => {
      const el = document.querySelector(sel)
      return (el?.getAttribute('content') || '').trim()
    }
    const description =
      metaContent('meta[name="description"]') ||
      metaContent('meta[property="og:description"]') ||
      metaContent('meta[name="twitter:description"]')
    const ogTitle =
      metaContent('meta[property="og:title"]') || metaContent('meta[name="twitter:title"]')
    const ogSite = metaContent('meta[property="og:site_name"]')

    const seen = new Set<string>()
    const candidateLinks: PresenceLink[] = []
    const anchors = document.querySelectorAll('a[href]')
    for (const a of Array.from(anchors)) {
      const href = (a.getAttribute('href') || '').trim()
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('javascript:')) {
        continue
      }
      let abs = href
      try {
        abs = new URL(href, pageUrl).href
      } catch {
        continue
      }
      const key = abs.replace(/\/$/, '').toLowerCase()
      if (seen.has(key)) continue
      if (!isPresenceCandidate(abs, pageUrl)) continue
      seen.add(key)
      candidateLinks.push({ url: abs, label: labelForUrl(abs) })
      if (candidateLinks.length >= 24) break
    }
    return { description, ogTitle, ogSite, candidateLinks }
  } catch {
    return { description: '', ogTitle: '', ogSite: '', candidateLinks: [] }
  }
}

function humanizeSlug(slug: string): string {
  return slug
    .replace(/[-_+.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function cleanPageTitle(title: string): string {
  return title
    .replace(/\s*[|\-–—·•]\s*(LinkedIn|Twitter|X|GitHub|Instagram|YouTube|Medium|Substack).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function inferEntityFromPage(input: {
  url: string
  title: string
  byline: string
  description: string
  ogTitle: string
  textSample: string
}): { name: string; type: EntityType | null; summary: string } {
  const { url, title, byline, description, ogTitle, textSample } = input
  let type: EntityType | null = null
  let name = cleanPageTitle(ogTitle || title) || 'Untitled'

  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./, '')
    const parts = u.pathname.split('/').filter(Boolean)

    if (host.includes('linkedin.com')) {
      const inIdx = parts.findIndex((p) => p === 'in' || p === 'company' || p === 'school')
      if (inIdx >= 0 && parts[inIdx + 1]) {
        const slug = decodeURIComponent(parts[inIdx + 1])
        name = cleanPageTitle(ogTitle || title) || humanizeSlug(slug)
        type = parts[inIdx] === 'in' ? 'person' : 'project'
      }
    } else if (host.includes('twitter.com') || host.includes('x.com')) {
      const handle = parts[0]
      if (handle && !['home', 'i', 'search', 'explore'].includes(handle.toLowerCase())) {
        name = cleanPageTitle(ogTitle || title) || `@${handle.replace(/^@/, '')}`
        type = 'person'
      }
    } else if (host.includes('github.com') && parts[0]) {
      if (parts[1] && !['repositories', 'projects', 'stars', 'followers'].includes(parts[1])) {
        name = `${parts[0]}/${parts[1]}`
        type = 'project'
      } else {
        name = cleanPageTitle(ogTitle || title) || parts[0]
        type = 'person'
      }
    } else if (
      /portfolio|personal|\.me$|\.dev$|about\.me|carrd\.co|read\.cv|notion\.site/i.test(host) ||
      /\/(about|portfolio|bio|cv|resume)(\/|$)/i.test(u.pathname)
    ) {
      type = 'person'
      name = cleanPageTitle(ogTitle || title) || humanizeSlug(host.split('.')[0] || host)
    } else if (/docs\.|github\.io|product|docs|changelog|app\./i.test(host) || parts[0] === 'docs') {
      type = 'project'
    }
  } catch {
    /* keep defaults */
  }

  if (byline && type === 'person' && name.length > 48) {
    name = byline.split(/[|,]/)[0]?.trim() || name
  }

  const snippet =
    description ||
    textSample
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 40)
      .slice(0, 2)
      .join(' ')
      .slice(0, 280) ||
    textSample.replace(/\s+/g, ' ').trim().slice(0, 220)

  const kindBit =
    type === 'person' ? 'Looks like a person / profile page.' : type === 'project' ? 'Looks like a project or product page.' : 'Kind unclear from the URL alone.'

  const summary = [kindBit, snippet].filter(Boolean).join(' ').trim().slice(0, 420)

  return { name: name.slice(0, 120) || 'Untitled', type, summary }
}

export interface PageDigest {
  url: string
  title: string
  byline: string
  name: string
  type: EntityType | null
  summary: string
  linkUrl: string
  linkLabel: string
  candidateLinks: PresenceLink[]
  mode: 'heuristic' | 'gemini'
}

async function maybeGeminiRefine(digest: PageDigest, textSample: string): Promise<PageDigest> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY
  if (!apiKey) return digest

  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash'
  const prompt = `You help capture a web page as a CRM-style entity.
Return ONLY compact JSON with keys: name (string), type ("person"|"project"|"area"|null), summary (1-2 short sentences).
Page title: ${digest.title}
URL: ${digest.url}
Byline: ${digest.byline}
Heuristic name: ${digest.name}
Heuristic type: ${digest.type}
Heuristic summary: ${digest.summary}
Text sample:
${textSample.slice(0, 4000)}`

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2 }
        })
      }
    )
    if (!res.ok) return digest
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    }
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    if (!jsonMatch) return digest
    const parsed = JSON.parse(jsonMatch[0]) as {
      name?: string
      type?: string | null
      summary?: string
    }
    const type =
      parsed.type === 'person' || parsed.type === 'project' || parsed.type === 'area'
        ? parsed.type
        : parsed.type === null
          ? null
          : digest.type
    return {
      ...digest,
      name: (parsed.name || digest.name).trim().slice(0, 120) || digest.name,
      type,
      summary: (parsed.summary || digest.summary).trim().slice(0, 420) || digest.summary,
      mode: 'gemini'
    }
  } catch {
    return digest
  }
}

async function digestCurrentPage(): Promise<PageDigest> {
  const { html, url, title } = await extractPageHtml()
  const article = parseArticle(html, url)
  const meta = extractMeta(html, url)
  let textSample = (article?.textContent || '').trim()
  if (!textSample && browserView) {
    textSample = String(
      await browserView.webContents.executeJavaScript(`document.body?.innerText?.slice(0, 6000) || ''`, true)
    ).trim()
  }
  const inferred = inferEntityFromPage({
    url,
    title,
    byline: article?.byline || '',
    description: meta.description,
    ogTitle: meta.ogTitle,
    textSample
  })
  const base: PageDigest = {
    url,
    title: article?.title || title || meta.ogTitle || 'Untitled',
    byline: article?.byline || '',
    name: inferred.name,
    type: inferred.type,
    summary: inferred.summary,
    linkUrl: url,
    linkLabel: labelForUrl(url),
    candidateLinks: meta.candidateLinks,
    mode: 'heuristic'
  }
  return maybeGeminiRefine(base, textSample)
}

function mergePresenceLinks(
  existing: EntityLink[],
  candidates: PresenceLink[],
  skipUrl?: string
): { links: EntityLink[]; added: PresenceLink[] } {
  const seen = new Set(
    existing.map((l) => l.url.replace(/\/$/, '').toLowerCase())
  )
  if (skipUrl) seen.add(skipUrl.replace(/\/$/, '').toLowerCase())
  const added: PresenceLink[] = []
  const links = [...existing]
  for (const c of candidates) {
    const key = c.url.replace(/\/$/, '').toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    added.push(c)
    links.push({
      id: crypto.randomUUID(),
      url: c.url,
      label: c.label
    })
  }
  return { links, added }
}

function offlineAgentReply(
  mode: 'summarize' | 'outline' | 'draft',
  pageText: string,
  pageTitle: string,
  pageUrl: string,
  prompt: string
): string {
  const lines = pageText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
  const sample = lines.slice(0, 6)
  const heading =
    mode === 'summarize'
      ? `Summary — ${pageTitle}`
      : mode === 'outline'
        ? `Outline — ${pageTitle}`
        : `Draft note — ${pageTitle}`

  let body = `**${heading}**\n\n`
  if (mode === 'summarize') {
    body += sample[0] || 'No extractable text on this page.'
    if (sample[1]) body += ` ${sample[1]}`
  } else if (mode === 'outline') {
    body += sample
      .slice(0, 5)
      .map((l, i) => `${i + 1}. ${l.slice(0, 160)}`)
      .join('\n')
    if (!sample.length) body += '1. No extractable text on this page.'
  } else {
    const tone = prompt.trim() || 'neutral and concise'
    body += `Tone: ${tone}\n\n`
    body += sample[0] || 'No extractable text on this page.'
    if (sample[1]) body += `\n\n${sample[1]}`
  }
  body += `\n\n_Offline stub. Source: ${pageUrl}_`
  return body
}

async function callAgent(
  mode: 'summarize' | 'outline' | 'draft',
  pageText: string,
  pageTitle: string,
  pageUrl: string,
  prompt: string
): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY
  const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(
    /\/$/,
    ''
  )
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini'

  if (!apiKey) {
    return offlineAgentReply(mode, pageText, pageTitle, pageUrl, prompt)
  }

  const system = `You help build notes from the current web page. Mode: ${mode}. Reply in concise markdown.`
  const user = `Page title: ${pageTitle}\nURL: ${pageUrl}\nUser prompt: ${prompt || '(none)'}\n\nPage text:\n${pageText.slice(0, 12000)}`

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ],
        temperature: 0.3
      })
    })
    if (!res.ok) {
      const errText = await res.text()
      return `${offlineAgentReply(mode, pageText, pageTitle, pageUrl, prompt)}\n\n_API error ${res.status}: ${errText.slice(0, 200)}_`
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    return data.choices?.[0]?.message?.content?.trim() || offlineAgentReply(mode, pageText, pageTitle, pageUrl, prompt)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return `${offlineAgentReply(mode, pageText, pageTitle, pageUrl, prompt)}\n\n_API request failed: ${msg}_`
  }
}

function registerIpc(): void {
  ipcMain.handle('notes:load', async () => loadNotes())

  ipcMain.handle('notes:add', async (_e, message: Omit<NoteMessage, 'id' | 'createdAt'> & Partial<Pick<NoteMessage, 'id' | 'createdAt'>>) => {
    const store = await loadNotes()
    const entry: NoteMessage = {
      id: message.id || crypto.randomUUID(),
      kind: message.kind,
      body: message.body,
      title: message.title,
      url: message.url,
      createdAt: message.createdAt || new Date().toISOString()
    }
    store.messages.push(entry)
    await saveNotes(store)
    return store
  })

  ipcMain.handle('entities:load', async () => loadEntities())

  ipcMain.handle(
    'entities:create',
    async (
      _e,
      payload: {
        name: string
        type?: EntityType | null
        description?: string
        links?: EntityLink[]
      }
    ) => {
      const store = await loadEntities()
      const now = new Date().toISOString()
      const entity = normalizeEntity({
        id: crypto.randomUUID(),
        name: payload.name,
        type: payload.type ?? null,
        description: payload.description ?? '',
        links: Array.isArray(payload.links) ? payload.links : [],
        archived: false,
        createdAt: now,
        updatedAt: now
      })
      store.entities.unshift(entity)
      await saveEntities(store)
      return store
    }
  )

  ipcMain.handle(
    'entities:update',
    async (
      _e,
      payload: {
        id: string
        name?: string
        type?: EntityType | null
        description?: string
        links?: EntityLink[]
        archived?: boolean
      }
    ) => {
      const store = await loadEntities()
      const idx = store.entities.findIndex((e) => e.id === payload.id)
      if (idx === -1) throw new Error('Entity not found')
      const prev = store.entities[idx]
      const next = normalizeEntity({
        ...prev,
        name: payload.name !== undefined ? payload.name : prev.name,
        type: payload.type !== undefined ? payload.type : prev.type,
        description:
          payload.description !== undefined ? payload.description : prev.description,
        links: payload.links !== undefined ? payload.links : prev.links,
        archived: payload.archived !== undefined ? payload.archived : prev.archived,
        createdAt: prev.createdAt,
        updatedAt: new Date().toISOString()
      })
      store.entities[idx] = next
      await saveEntities(store)
      return store
    }
  )

  ipcMain.handle('nav:go', async (_e, url: string) => {
    if (!browserView) return
    let target = url.trim()
    if (!/^https?:\/\//i.test(target)) target = `https://${target}`
    currentUrl = target
    emitNavState()
    await browserView.webContents.loadURL(target)
  })

  ipcMain.handle('nav:back', async () => {
    browserView?.webContents.goBack()
  })
  ipcMain.handle('nav:forward', async () => {
    browserView?.webContents.goForward()
  })
  ipcMain.handle('nav:reload', async () => {
    browserView?.webContents.reload()
  })
  ipcMain.handle('nav:get-state', async () => {
    if (!browserView) {
      return { url: currentUrl, canGoBack: false, canGoForward: false, isLoading: false }
    }
    const wc = browserView.webContents
    return {
      url: currentUrl,
      canGoBack: wc.canGoBack(),
      canGoForward: wc.canGoForward(),
      isLoading
    }
  })

  ipcMain.handle('page:reader', async () => {
    const { html, url, title } = await extractPageHtml()
    const article = parseArticle(html, url)
    if (!article) {
      return { ok: false as const, error: 'Could not extract a readable article from this page.', title, url }
    }
    return {
      ok: true as const,
      title: article.title || title,
      byline: article.byline,
      content: article.content,
      textContent: article.textContent,
      url
    }
  })

  ipcMain.handle('page:digest', async () => {
    try {
      return { ok: true as const, digest: await digestCurrentPage() }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return { ok: false as const, error: msg }
    }
  })

  ipcMain.handle(
    'entities:collect-presence',
    async (_e, payload: { entityId: string; seedUrl?: string }) => {
      const store = await loadEntities()
      const idx = store.entities.findIndex((e) => e.id === payload.entityId)
      if (idx === -1) throw new Error('Entity not found')
      const entity = store.entities[idx]

      let candidates: PresenceLink[] = []
      let sourceUrl = payload.seedUrl || ''
      try {
        const { html, url } = await extractPageHtml()
        sourceUrl = sourceUrl || url
        const meta = extractMeta(html, url)
        candidates = meta.candidateLinks
        // Also include the current page itself if it's a social profile and not already linked
        if (isPresenceCandidate(url, url) && url !== payload.seedUrl) {
          candidates = [{ url, label: labelForUrl(url) }, ...candidates]
        }
      } catch {
        candidates = []
      }

      const { links, added } = mergePresenceLinks(entity.links, candidates, payload.seedUrl)
      let description = entity.description
      if (added.length) {
        const note = `Presence scan: found ${added.map((a) => a.label).join(', ')}.`
        description = description ? `${description}\n\n${note}` : note
      } else {
        const note = sourceUrl
          ? `Presence scan: no extra social/portfolio links found on ${sourceUrl}.`
          : 'Presence scan: no extra social/portfolio links found.'
        description = description ? `${description}\n\n${note}` : note
      }

      const next = normalizeEntity({
        ...entity,
        links,
        description,
        updatedAt: new Date().toISOString()
      })
      store.entities[idx] = next
      await saveEntities(store)
      return { store, added, scannedUrl: sourceUrl }
    }
  )

  ipcMain.handle('page:capture', async (_e, mode: 'page' | 'selection') => {
    const { html, url, title } = await extractPageHtml()
    let excerpt = ''
    if (mode === 'selection' && browserView) {
      const sel = await browserView.webContents.executeJavaScript(
        `window.getSelection()?.toString() || ''`,
        true
      )
      excerpt = String(sel).trim()
    }
    if (!excerpt) {
      const article = parseArticle(html, url)
      excerpt = (article?.textContent || '').trim().slice(0, 800)
      if (!excerpt && browserView) {
        const fallback = await browserView.webContents.executeJavaScript(
          `document.body?.innerText?.slice(0, 800) || ''`,
          true
        )
        excerpt = String(fallback).trim()
      }
    }
    const store = await loadNotes()
    const entry: NoteMessage = {
      id: crypto.randomUUID(),
      kind: 'clip',
      title: title || 'Untitled page',
      url,
      body: excerpt || '(empty clip)',
      createdAt: new Date().toISOString()
    }
    store.messages.push(entry)
    await saveNotes(store)
    return store
  })

  ipcMain.handle(
    'agent:run',
    async (
      _e,
      payload: { mode: 'summarize' | 'outline' | 'draft'; prompt?: string }
    ) => {
      const { html, url, title } = await extractPageHtml()
      const article = parseArticle(html, url)
      let pageText = article?.textContent || ''
      if (!pageText && browserView) {
        pageText = String(
          await browserView.webContents.executeJavaScript(
            `document.body?.innerText || ''`,
            true
          )
        )
      }
      const reply = await callAgent(
        payload.mode,
        pageText,
        article?.title || title,
        url,
        payload.prompt || ''
      )
      const store = await loadNotes()
      const entry: NoteMessage = {
        id: crypto.randomUUID(),
        kind: 'agent',
        body: reply,
        title: article?.title || title,
        url,
        createdAt: new Date().toISOString()
      }
      store.messages.push(entry)
      await saveNotes(store)
      return {
        store,
        agentMode: process.env.OPENAI_API_KEY ? 'api' : 'offline stub'
      }
    }
  )

  ipcMain.handle('agent:status', async () => ({
    mode: process.env.OPENAI_API_KEY ? 'api' : 'offline stub'
  }))
}

app.whenReady().then(() => {
  // Rebuild default menu so the first macOS menu item picks up app.getName().
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin'
      ? [{ role: 'appMenu' as const }]
      : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' }
  ]))
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
