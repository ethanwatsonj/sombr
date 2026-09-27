import {
  app,
  BrowserWindow,
  BrowserView,
  ipcMain,
  Menu,
  nativeImage,
  protocol,
  safeStorage,
  shell
} from 'electron'
import { join } from 'path'
import { createHash } from 'crypto'
import { readFile, writeFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import { Readability } from '@mozilla/readability'
import { parseHTML } from 'linkedom'
import homeHtml from './home/index.html?raw'

// Product name for macOS menu bar / dock (must run before ready in most cases).
app.setName('Sombr')
if (process.platform === 'darwin') {
  process.title = 'Sombr'
}

function resolveAppIconPath(): string | null {
  const candidates = [
    join(__dirname, '../../resources/icon.png'),
    join(process.resourcesPath, 'icon.png'),
    join(app.getAppPath(), 'resources/icon.png')
  ]
  return candidates.find((p) => existsSync(p)) ?? null
}

function applyAppIcon(): void {
  const iconPath = resolveAppIconPath()
  if (!iconPath) return
  const image = nativeImage.createFromPath(iconPath)
  if (image.isEmpty()) return
  if (process.platform === 'darwin' && app.dock) {
    app.dock.setIcon(image)
  }
}

// Custom scheme must be registered before app is ready.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'sombr',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true
    }
  }
])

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

export interface EntityAiProfile {
  blurb: string
  facts: string[]
  presence: string[]
  mode: 'ai' | 'heuristic'
  generatedAt: string
  error?: string
}

export type CollectFindingKind = 'created' | 'about' | 'presence' | 'other'

export interface CollectFinding {
  id: string
  kind: CollectFindingKind
  title: string
  url?: string
  snippet: string
  foundAt: string
}

export interface EntityManualCollect {
  findings: CollectFinding[]
  collectedAt: string
  mode: 'ai' | 'heuristic'
  error?: string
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
  pinnedFindingIds: string[]
  aiProfile?: EntityAiProfile | null
  manualCollect?: EntityManualCollect | null
}

interface EntitiesStore {
  entities: Entity[]
}

const NOTES_FILE = 'notes-thread.json'
const ENTITIES_FILE = 'entities.json'
const AI_SETTINGS_FILE = 'ai-settings.json'
const PREVIEW_DIR = 'link-previews'
const PREVIEW_TTL_MS = 1000 * 60 * 60 * 24 * 7
const DEFAULT_URL = 'sombr://home'
const DEFAULT_OPENAI_BASE = 'https://api.openai.com/v1'
const DEFAULT_GEMINI_OPENAI_BASE =
  'https://generativelanguage.googleapis.com/v1beta/openai'
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini'
const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'
const ICON_RAIL_WIDTH = 52
const SIDEBAR_WIDTH = 240
/** Matches renderer `--pane-inset` — gap around the contained shell. */
const PANE_INSET = 8
/** Matches renderer `--traffic-band` — grey strip above the shell (traffic lights + URL). */
const TRAFFIC_BAND = 44
/** BrowserView default left: icon rail + tabs/entities sidebar. */
const DEFAULT_BROWSER_LEFT = ICON_RAIL_WIDTH + SIDEBAR_WIDTH

export interface LinkPreview {
  url: string
  title: string
  domain: string
  description: string
  faviconUrl: string
  imageUrl: string | null
  screenshotDataUrl: string | null
  source: 'screenshot' | 'og' | 'meta' | 'fallback'
  fetchedAt: string
  error?: string
}

export interface AiSettings {
  apiKey: string
  baseUrl: string
  model: string
}

export interface AiConfig {
  apiKey: string
  baseUrl: string
  model: string
  source: 'settings' | 'env'
}

interface AiSettingsFile {
  apiKeyEnc?: string
  apiKey?: string
  baseUrl?: string
  model?: string
}

let mainWindow: BrowserWindow | null = null
let browserView: BrowserView | null = null
let currentUrl = DEFAULT_URL
let isLoading = false
let browserViewVisible = true
/** Left inset for BrowserView: icon rail (+ entities sidebar when shown). */
let browserLeftInset = DEFAULT_BROWSER_LEFT
let screenshotQueue: Promise<void> = Promise.resolve()
let aiSettingsCache: AiSettings | null = null

function notesPath(): string {
  return join(app.getPath('userData'), NOTES_FILE)
}

function entitiesPath(): string {
  return join(app.getPath('userData'), ENTITIES_FILE)
}

function aiSettingsPath(): string {
  return join(app.getPath('userData'), AI_SETTINGS_FILE)
}

function previewDir(): string {
  return join(app.getPath('userData'), PREVIEW_DIR)
}

function previewKey(url: string): string {
  return createHash('sha1').update(url.trim()).digest('hex')
}

function previewMetaPath(url: string): string {
  return join(previewDir(), `${previewKey(url)}.json`)
}

function previewShotPath(url: string): string {
  return join(previewDir(), `${previewKey(url)}.jpg`)
}

async function ensureUserDataDir(): Promise<void> {
  const dir = app.getPath('userData')
  if (!existsSync(dir)) await mkdir(dir, { recursive: true })
  const previews = previewDir()
  if (!existsSync(previews)) await mkdir(previews, { recursive: true })
}

function decryptApiKey(file: AiSettingsFile): string {
  if (file.apiKeyEnc && safeStorage.isEncryptionAvailable()) {
    try {
      return safeStorage.decryptString(Buffer.from(file.apiKeyEnc, 'base64'))
    } catch {
      /* fall through */
    }
  }
  return typeof file.apiKey === 'string' ? file.apiKey : ''
}

function encryptApiKey(apiKey: string): Pick<AiSettingsFile, 'apiKeyEnc' | 'apiKey'> {
  if (apiKey && safeStorage.isEncryptionAvailable()) {
    return { apiKeyEnc: safeStorage.encryptString(apiKey).toString('base64') }
  }
  return apiKey ? { apiKey } : {}
}

async function loadAiSettings(): Promise<AiSettings> {
  if (aiSettingsCache) return aiSettingsCache
  try {
    const raw = await readFile(aiSettingsPath(), 'utf8')
    const parsed = JSON.parse(raw) as AiSettingsFile
    aiSettingsCache = {
      apiKey: decryptApiKey(parsed),
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '',
      model: typeof parsed.model === 'string' ? parsed.model : ''
    }
  } catch {
    aiSettingsCache = { apiKey: '', baseUrl: '', model: '' }
  }
  return aiSettingsCache
}

async function saveAiSettings(next: AiSettings): Promise<AiSettings> {
  await ensureUserDataDir()
  const cleaned: AiSettings = {
    apiKey: next.apiKey.trim(),
    baseUrl: next.baseUrl.trim(),
    model: next.model.trim()
  }
  const file: AiSettingsFile = {
    ...encryptApiKey(cleaned.apiKey),
    baseUrl: cleaned.baseUrl,
    model: cleaned.model
  }
  await writeFile(aiSettingsPath(), JSON.stringify(file, null, 2), 'utf8')
  aiSettingsCache = cleaned
  return cleaned
}

/** Google AI Studio / Gemini API keys (not OpenAI sk-…). */
function looksLikeGoogleAiKey(apiKey: string): boolean {
  const key = apiKey.trim()
  return key.startsWith('AQ.') || key.startsWith('AIza')
}

function normalizeAiBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '')
}

function chatCompletionsUrl(baseUrl: string): string {
  return `${normalizeAiBaseUrl(baseUrl)}/chat/completions`
}

function defaultsForApiKey(apiKey: string): { baseUrl: string; model: string } {
  if (looksLikeGoogleAiKey(apiKey)) {
    return { baseUrl: DEFAULT_GEMINI_OPENAI_BASE, model: DEFAULT_GEMINI_MODEL }
  }
  return { baseUrl: DEFAULT_OPENAI_BASE, model: DEFAULT_OPENAI_MODEL }
}

/** Retired Gemini ids → current default (Google 404s the old flash models). */
function resolveGeminiModel(model: string): string {
  const id = model.trim()
  if (!id) return DEFAULT_GEMINI_MODEL
  if (/^models\//i.test(id)) {
    return resolveGeminiModel(id.replace(/^models\//i, ''))
  }
  if (
    id === 'gemini-2.0-flash' ||
    id === 'gemini-2.0-flash-001' ||
    id === 'gemini-1.5-flash' ||
    id === 'gemini-1.5-flash-latest'
  ) {
    return DEFAULT_GEMINI_MODEL
  }
  return id
}

function formatAiHttpError(status: number, errText: string, config: AiConfig): string {
  const snippet = errText.slice(0, 200)
  const onOpenAiHost = /api\.openai\.com/i.test(config.baseUrl)
  if (status === 401 && looksLikeGoogleAiKey(config.apiKey) && onOpenAiHost) {
    return (
      `AI error 401: this API key looks like Google AI Studio / Gemini, but the request went to OpenAI. ` +
      `Leave Base URL blank (auto-routes to Gemini) or set it to ${DEFAULT_GEMINI_OPENAI_BASE}, ` +
      `and use a Gemini model id such as ${DEFAULT_GEMINI_MODEL}. Provider response: ${snippet}`
    )
  }
  if (status === 401) {
    return (
      `AI error 401: check API key, provider, and Base URL (active: ${config.baseUrl}). ` +
      `Google AI Studio keys need the Gemini OpenAI-compat endpoint, not api.openai.com. ${snippet}`
    )
  }
  return `AI error ${status}: ${snippet}`
}

async function resolveAiConfig(): Promise<AiConfig | null> {
  const settings = await loadAiSettings()
  if (settings.apiKey) {
    const defaults = defaultsForApiKey(settings.apiKey)
    const google = looksLikeGoogleAiKey(settings.apiKey)
    const rawModel = settings.model || defaults.model
    return {
      apiKey: settings.apiKey,
      // Explicit Base URL always wins; blank → infer from key shape (Google → Gemini).
      baseUrl: normalizeAiBaseUrl(settings.baseUrl || defaults.baseUrl),
      model: google ? resolveGeminiModel(rawModel) : rawModel,
      source: 'settings'
    }
  }
  if (process.env.OPENAI_API_KEY?.trim()) {
    const apiKey = process.env.OPENAI_API_KEY.trim()
    const defaults = defaultsForApiKey(apiKey)
    const google = looksLikeGoogleAiKey(apiKey)
    const rawModel = process.env.OPENAI_MODEL || defaults.model
    return {
      apiKey,
      baseUrl: normalizeAiBaseUrl(process.env.OPENAI_BASE_URL || defaults.baseUrl),
      model: google ? resolveGeminiModel(rawModel) : rawModel,
      source: 'env'
    }
  }
  const gemini = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim()
  if (gemini) {
    return {
      apiKey: gemini,
      baseUrl: normalizeAiBaseUrl(DEFAULT_GEMINI_OPENAI_BASE),
      model: resolveGeminiModel(process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL),
      source: 'env'
    }
  }
  return null
}

async function aiConfigured(): Promise<boolean> {
  return Boolean(await resolveAiConfig())
}

/** OpenAI-compatible chat completions (works with OpenAI, Gemini proxies, LM Studio, Ollama, …). */
async function callAiChat(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  temperature = 0.25
): Promise<{ text: string; config: AiConfig } | { error: string; config: AiConfig | null }> {
  const config = await resolveAiConfig()
  if (!config) {
    return { error: 'No AI API key configured. Open Settings to add one.', config: null }
  }
  try {
    const res = await fetch(chatCompletionsUrl(config.baseUrl), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature
      })
    })
    if (!res.ok) {
      const errText = await res.text()
      return {
        error: formatAiHttpError(res.status, errText, config),
        config
      }
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const text = data.choices?.[0]?.message?.content?.trim() || ''
    if (!text) return { error: 'AI returned an empty response.', config }
    return { text, config }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return { error: `AI request failed: ${msg}`, config }
  }
}

function extractJsonObject(text: string): string | null {
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  return jsonMatch ? jsonMatch[0] : null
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

function normalizeAiProfile(raw: unknown): EntityAiProfile | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Record<string, unknown>
  const modeRaw = typeof p.mode === 'string' ? p.mode : ''
  const mode: EntityAiProfile['mode'] =
    modeRaw === 'ai' || modeRaw === 'gemini' ? 'ai' : 'heuristic'
  const facts = Array.isArray(p.facts)
    ? p.facts.filter((f): f is string => typeof f === 'string').map((f) => f.trim()).filter(Boolean)
    : []
  const presence = Array.isArray(p.presence)
    ? p.presence.filter((f): f is string => typeof f === 'string').map((f) => f.trim()).filter(Boolean)
    : []
  return {
    blurb: typeof p.blurb === 'string' ? p.blurb.trim() : '',
    facts,
    presence,
    mode,
    generatedAt: typeof p.generatedAt === 'string' ? p.generatedAt : new Date().toISOString(),
    error: typeof p.error === 'string' && p.error ? p.error : undefined
  }
}

function normalizeCollectFinding(
  raw: unknown,
  fallbackFoundAt?: string
): CollectFinding | null {
  if (!raw || typeof raw !== 'object') return null
  const f = raw as Partial<CollectFinding>
  const kind: CollectFindingKind =
    f.kind === 'created' || f.kind === 'about' || f.kind === 'presence' || f.kind === 'other'
      ? f.kind
      : 'other'
  const title = typeof f.title === 'string' ? f.title.trim() : ''
  if (!title) return null
  const snippet = typeof f.snippet === 'string' ? f.snippet.trim() : ''
  const url = typeof f.url === 'string' && f.url.trim() ? f.url.trim() : undefined
  const foundAt =
    typeof f.foundAt === 'string' && f.foundAt
      ? f.foundAt
      : fallbackFoundAt || new Date().toISOString()
  return {
    id: typeof f.id === 'string' && f.id ? f.id : crypto.randomUUID(),
    kind,
    title: title.slice(0, 160),
    url,
    snippet: snippet.slice(0, 420),
    foundAt
  }
}

function clampPinnedFindingIds(
  raw: unknown,
  findings: CollectFinding[] | undefined
): string[] {
  const ids = Array.isArray(raw)
    ? raw.filter((id): id is string => typeof id === 'string' && Boolean(id))
    : []
  const unique: string[] = []
  for (const id of ids) {
    if (unique.includes(id)) continue
    if (findings && findings.length > 0 && !findings.some((f) => f.id === id)) continue
    unique.push(id)
    if (unique.length >= 3) break
  }
  return unique
}

function normalizeManualCollect(raw: unknown): EntityManualCollect | null {
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Record<string, unknown>
  const modeRaw = typeof c.mode === 'string' ? c.mode : ''
  const mode: EntityManualCollect['mode'] =
    modeRaw === 'ai' || modeRaw === 'gemini' ? 'ai' : 'heuristic'
  const collectedAt =
    typeof c.collectedAt === 'string' ? c.collectedAt : new Date().toISOString()
  const findings = Array.isArray(c.findings)
    ? c.findings
        .map((item) => normalizeCollectFinding(item, collectedAt))
        .filter((f): f is CollectFinding => Boolean(f))
    : []
  return {
    findings,
    collectedAt,
    mode,
    error: typeof c.error === 'string' && c.error ? c.error : undefined
  }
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
  const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : now
  const aiProfile =
    raw.aiProfile === null
      ? null
      : raw.aiProfile !== undefined
        ? normalizeAiProfile(raw.aiProfile)
        : undefined
  const manualCollect =
    raw.manualCollect === null
      ? null
      : raw.manualCollect !== undefined
        ? normalizeManualCollect(raw.manualCollect)
        : undefined
  // Backfill foundAt on findings that still lack it (older stores)
  if (manualCollect?.findings.length) {
    for (const f of manualCollect.findings) {
      if (!f.foundAt) {
        f.foundAt = manualCollect.collectedAt || updatedAt
      }
    }
  }
  const findings = manualCollect?.findings
  return {
    id: raw.id,
    name: String(raw.name || '').trim() || 'Untitled',
    type: validType,
    description: typeof raw.description === 'string' ? raw.description : '',
    links,
    archived: Boolean(raw.archived),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt,
    pinnedFindingIds: clampPinnedFindingIds(raw.pinnedFindingIds, findings),
    ...(aiProfile !== undefined ? { aiProfile } : {}),
    ...(manualCollect !== undefined ? { manualCollect } : {})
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
  if (!browserViewVisible) {
    mainWindow.setBrowserView(null)
    return
  }
  mainWindow.setBrowserView(browserView)
  const [width, height] = mainWindow.getContentSize()
  const left = Math.max(0, browserLeftInset)
  // URL chrome lives in the traffic band; BrowserView fills the shell main pane.
  const top = TRAFFIC_BAND
  const right = PANE_INSET
  const bottom = PANE_INSET
  const browserWidth = Math.max(320, width - left - right)
  const browserHeight = Math.max(200, height - top - bottom)
  browserView.setBounds({
    x: left,
    y: top,
    width: browserWidth,
    height: browserHeight
  })
  browserView.setAutoResize({ width: true, height: true })
}

function setBrowserViewVisible(visible: boolean, leftInset?: number): void {
  if (typeof leftInset === 'number' && Number.isFinite(leftInset)) {
    browserLeftInset = Math.max(0, Math.round(leftInset))
  }
  browserViewVisible = visible
  layoutBrowserView()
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
  const iconPath = resolveAppIconPath()
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'Sombr',
    backgroundColor: '#e8e8e8',
    titleBarStyle: 'hiddenInset',
    // Traffic lights sit in the outer chrome band beside the URL strip.
    trafficLightPosition: { x: 14, y: 16 },
    ...(iconPath ? { icon: iconPath } : {}),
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

function absoluteUrl(href: string, base: string): string {
  try {
    return new URL(href, base).href
  } catch {
    return ''
  }
}

async function loadCachedPreview(url: string): Promise<LinkPreview | null> {
  try {
    const raw = await readFile(previewMetaPath(url), 'utf8')
    const parsed = JSON.parse(raw) as LinkPreview
    if (!parsed?.url || !parsed.fetchedAt) return null
    const age = Date.now() - new Date(parsed.fetchedAt).getTime()
    if (Number.isFinite(age) && age > PREVIEW_TTL_MS) return null
    if (!parsed.screenshotDataUrl && existsSync(previewShotPath(url))) {
      const jpg = await readFile(previewShotPath(url))
      parsed.screenshotDataUrl = `data:image/jpeg;base64,${jpg.toString('base64')}`
    }
    return parsed
  } catch {
    return null
  }
}

async function savePreviewCache(preview: LinkPreview, shot?: Buffer | null): Promise<void> {
  await ensureUserDataDir()
  const toStore: LinkPreview = { ...preview, screenshotDataUrl: null }
  await writeFile(previewMetaPath(preview.url), JSON.stringify(toStore, null, 2), 'utf8')
  if (shot && shot.length) {
    await writeFile(previewShotPath(preview.url), shot)
  }
}

function parsePreviewHtml(
  html: string,
  pageUrl: string
): {
  title: string
  description: string
  imageUrl: string | null
  faviconUrl: string
  siteName: string
} {
  try {
    const { document } = parseHTML(html)
    const meta = (sel: string): string =>
      (document.querySelector(sel)?.getAttribute('content') || '').trim()
    const title =
      meta('meta[property="og:title"]') ||
      meta('meta[name="twitter:title"]') ||
      (document.querySelector('title')?.textContent || '').trim() ||
      labelForUrl(pageUrl)
    const description =
      meta('meta[property="og:description"]') ||
      meta('meta[name="description"]') ||
      meta('meta[name="twitter:description"]')
    const imageRaw =
      meta('meta[property="og:image"]') ||
      meta('meta[name="twitter:image"]') ||
      meta('meta[name="twitter:image:src"]')
    const imageUrl = imageRaw ? absoluteUrl(imageRaw, pageUrl) || null : null
    const siteName = meta('meta[property="og:site_name"]')
    const iconHref =
      document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href') ||
      document.querySelector('link[rel="icon"]')?.getAttribute('href') ||
      document.querySelector('link[rel="shortcut icon"]')?.getAttribute('href') ||
      ''
    const domain = hostOf(pageUrl)
    const faviconUrl = iconHref
      ? absoluteUrl(iconHref, pageUrl)
      : domain
        ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`
        : ''
    // Prefer a short readable excerpt if meta description is empty
    let excerpt = description
    if (!excerpt) {
      const article = parseArticle(html, pageUrl)
      excerpt = (article?.textContent || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 220)
    }
    return {
      title: title.slice(0, 160) || domain || 'Untitled',
      description: excerpt.slice(0, 280),
      imageUrl,
      faviconUrl,
      siteName
    }
  } catch {
    return {
      title: labelForUrl(pageUrl),
      description: '',
      imageUrl: null,
      faviconUrl: '',
      siteName: ''
    }
  }
}

async function captureUrlScreenshot(url: string): Promise<Buffer | null> {
  let shot: Buffer | null = null
  screenshotQueue = screenshotQueue.then(async () => {
    shot = await new Promise<Buffer | null>((resolve) => {
      let settled = false
      const finish = (buf: Buffer | null): void => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        try {
          if (!win.isDestroyed()) win.destroy()
        } catch {
          /* ignore */
        }
        resolve(buf)
      }
      const win = new BrowserWindow({
        show: false,
        width: 1280,
        height: 800,
        backgroundColor: '#ffffff',
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          javascript: true,
          images: true
        }
      })
      const timer = setTimeout(() => finish(null), 14000)
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      win.webContents.on('did-fail-load', () => finish(null))
      win.webContents.on('did-finish-load', () => {
        void (async () => {
          try {
            await new Promise((r) => setTimeout(r, 700))
            const image = await win.webContents.capturePage()
            const resized = image.resize({ width: 720 })
            finish(Buffer.from(resized.toJPEG(70)))
          } catch {
            finish(null)
          }
        })()
      })
      void win.loadURL(url).catch(() => finish(null))
    })
  })
  await screenshotQueue
  return shot
}

async function fetchLinkPreview(url: string, force = false): Promise<LinkPreview> {
  let normalized = url.trim()
  if (!/^https?:\/\//i.test(normalized)) normalized = `https://${normalized}`

  if (!force) {
    const cached = await loadCachedPreview(normalized)
    if (cached) return cached
  }

  const domain = hostOf(normalized)
  let html = ''
  try {
    const res = await fetch(normalized, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 SombrPreview/0.1',
        Accept: 'text/html,application/xhtml+xml'
      }
    })
    if (res.ok) {
      const ctype = res.headers.get('content-type') || ''
      if (/html|xml|text\//i.test(ctype) || !ctype) {
        html = await res.text()
      }
    }
  } catch {
    html = ''
  }

  const parsed = html
    ? parsePreviewHtml(html, normalized)
    : {
        title: labelForUrl(normalized),
        description: '',
        imageUrl: null as string | null,
        faviconUrl: domain
          ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`
          : '',
        siteName: ''
      }

  let screenshotDataUrl: string | null = null
  let shotBuf: Buffer | null = null
  let source: LinkPreview['source'] = parsed.imageUrl ? 'og' : parsed.description ? 'meta' : 'fallback'

  // Prefer a live page snippet when we don't already have a strong og:image,
  // or always try once so the dossier feels like Aside previews.
  if (!parsed.imageUrl || force) {
    shotBuf = await captureUrlScreenshot(normalized)
    if (shotBuf?.length) {
      screenshotDataUrl = `data:image/jpeg;base64,${shotBuf.toString('base64')}`
      source = 'screenshot'
    }
  }

  // If screenshot failed but og:image exists, keep og.
  if (!screenshotDataUrl && parsed.imageUrl) source = 'og'

  const preview: LinkPreview = {
    url: normalized,
    title: (parsed.siteName && parsed.title.includes(parsed.siteName)
      ? parsed.title
      : parsed.title) || domain || 'Untitled',
    domain: domain || 'link',
    description: parsed.description,
    faviconUrl: parsed.faviconUrl,
    imageUrl: parsed.imageUrl,
    screenshotDataUrl,
    source,
    fetchedAt: new Date().toISOString(),
    error: !html && !screenshotDataUrl && !parsed.imageUrl
      ? 'Could not load a preview for this URL.'
      : undefined
  }

  try {
    await savePreviewCache(preview, shotBuf)
  } catch {
    /* cache best-effort */
  }

  return preview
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
  mode: 'heuristic' | 'ai'
}

async function maybeAiRefineDigest(digest: PageDigest, textSample: string): Promise<PageDigest> {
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

  const result = await callAiChat(
    [
      { role: 'system', content: 'Reply with compact JSON only.' },
      { role: 'user', content: prompt }
    ],
    0.2
  )
  if ('error' in result || !result.text) return digest
  try {
    const jsonMatch = extractJsonObject(result.text)
    if (!jsonMatch) return digest
    const parsed = JSON.parse(jsonMatch) as {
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
      mode: 'ai'
    }
  } catch {
    return digest
  }
}

function buildHeuristicProfile(entity: Entity): EntityAiProfile {
  const typeBit =
    entity.type === 'person'
      ? 'Person'
      : entity.type === 'project'
        ? 'Project'
        : entity.type === 'area'
          ? 'Area'
          : 'Untyped entity'

  const desc = entity.description.trim()
  const primary = entity.links[0]
  const blurbParts: string[] = []
  blurbParts.push(`${entity.name} — ${typeBit.toLowerCase()}.`)
  if (desc) {
    // Strip presence-scan notes for cleaner blurb seed
    const cleanDesc = desc
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l && !/^Presence scan:/i.test(l))
      .join(' ')
      .slice(0, 360)
    if (cleanDesc) blurbParts.push(cleanDesc)
  } else if (primary) {
    blurbParts.push(`Captured from ${primary.label || labelForUrl(primary.url)} (${hostOf(primary.url) || primary.url}).`)
  } else {
    blurbParts.push('No capture digest yet — add links or configure AI in Settings to enrich this dossier.')
  }

  const facts: string[] = []
  facts.push(`Type: ${typeBit}`)
  if (primary) facts.push(`Primary link: ${primary.label || labelForUrl(primary.url)} — ${primary.url}`)
  if (entity.links.length > 1) facts.push(`${entity.links.length} links stored on this entity`)
  if (desc) {
    const firstLine = desc
      .split(/\n+/)
      .map((l) => l.trim())
      .find((l) => l && !/^Presence scan:/i.test(l))
    if (firstLine) facts.push(firstLine.slice(0, 180))
  }
  facts.push(`Created ${new Date(entity.createdAt).toLocaleDateString()}`)

  const presence = entity.links.map((l) => {
    const label = l.label || labelForUrl(l.url)
    return `${label}: ${l.url}`
  })

  return {
    blurb: blurbParts.join(' ').trim().slice(0, 600),
    facts: facts.slice(0, 8),
    presence,
    mode: 'heuristic',
    generatedAt: new Date().toISOString()
  }
}

async function generateEntityAiProfile(
  entity: Entity,
  forceRefresh: boolean
): Promise<{ profile: EntityAiProfile; aiConfigured: boolean }> {
  const configured = await aiConfigured()
  if (!forceRefresh && entity.aiProfile?.blurb) {
    return { profile: entity.aiProfile, aiConfigured: configured }
  }

  const heuristic = buildHeuristicProfile(entity)
  if (!configured) {
    return {
      profile: {
        ...heuristic,
        error: 'No AI API key — showing heuristic dossier from capture digest and links. Open Settings to add a key.'
      },
      aiConfigured: false
    }
  }

  const linksBlock = entity.links
    .map((l) => `- ${l.label || labelForUrl(l.url)}: ${l.url}`)
    .join('\n')
  const prompt = `You write a short dossier for a CRM-style entity library.
Return ONLY compact JSON with keys:
- blurb (string, 2-4 sentences, factual tone, no hype)
- facts (array of 3-6 short bullet strings)
- presence (array of short strings describing notable online presence: socials, writing, talks, apps, portfolio — only if inferable from the inputs; else empty array)

Entity name: ${entity.name}
Type: ${entity.type ?? 'unknown'}
Capture digest / description:
${entity.description || '(none)'}
Links:
${linksBlock || '(none)'}

Do not invent URLs. Prefer grounded claims from the digest and link hosts/labels.`

  const result = await callAiChat(
    [
      { role: 'system', content: 'Reply with compact JSON only.' },
      { role: 'user', content: prompt }
    ],
    0.25
  )
  if ('error' in result) {
    return {
      profile: { ...heuristic, error: result.error },
      aiConfigured: true
    }
  }
  try {
    const jsonMatch = extractJsonObject(result.text)
    if (!jsonMatch) {
      return {
        profile: { ...heuristic, error: 'AI returned no JSON — using heuristic dossier.' },
        aiConfigured: true
      }
    }
    const parsed = JSON.parse(jsonMatch) as {
      blurb?: string
      facts?: unknown
      presence?: unknown
    }
    const facts = Array.isArray(parsed.facts)
      ? parsed.facts.filter((f): f is string => typeof f === 'string').map((f) => f.trim()).filter(Boolean)
      : []
    const presence = Array.isArray(parsed.presence)
      ? parsed.presence.filter((f): f is string => typeof f === 'string').map((f) => f.trim()).filter(Boolean)
      : []
    const profile: EntityAiProfile = {
      blurb: (typeof parsed.blurb === 'string' ? parsed.blurb.trim() : '') || heuristic.blurb,
      facts: facts.length ? facts.slice(0, 8) : heuristic.facts,
      presence: presence.length ? presence.slice(0, 12) : heuristic.presence,
      mode: 'ai',
      generatedAt: new Date().toISOString()
    }
    return { profile, aiConfigured: true }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return {
      profile: { ...heuristic, error: `AI parse failed: ${msg}` },
      aiConfigured: true
    }
  }
}

function classifyLinkForCollect(link: EntityLink): CollectFindingKind {
  const host = hostOf(link.url)
  const label = (link.label || '').toLowerCase()
  const blob = `${label} ${host} ${link.url}`.toLowerCase()
  if (
    /(medium|substack|blog|writing|essay|article|newsletter)/i.test(blob) ||
    /\/(blog|posts|writing|essays)\b/i.test(link.url)
  ) {
    return 'created'
  }
  if (/(youtube|vimeo|talk|conference|speaker|keynote|podcast)/i.test(blob)) {
    return 'created'
  }
  if (/(github|gitlab|app|product|demo|docs\.|npmjs)/i.test(blob)) {
    return 'created'
  }
  if (/(portfolio|behance|dribbble|read\.cv|notion\.site)/i.test(blob)) {
    return 'created'
  }
  if (/(linkedin|twitter|x\.com|instagram|mastodon|bsky)/i.test(blob)) {
    return 'presence'
  }
  if (/(news|press|interview|feature|about|wikipedia)/i.test(blob)) {
    return 'about'
  }
  return 'presence'
}

function buildHeuristicManualCollect(entity: Entity): EntityManualCollect {
  const findings: CollectFinding[] = []
  const seen = new Set<string>()
  const now = new Date().toISOString()

  for (const link of entity.links) {
    const key = link.url.replace(/\/$/, '').toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const kind = classifyLinkForCollect(link)
    const host = hostOf(link.url)
    const label = link.label || labelForUrl(link.url)
    const title =
      kind === 'created'
        ? `Work / presence: ${label}`
        : kind === 'about'
          ? `Coverage: ${label}`
          : `Online presence: ${label}`
    const snippet =
      kind === 'created'
        ? `Linked ${host || 'site'} looks like something ${entity.name} created or maintains (${label}).`
        : kind === 'about'
          ? `Possible coverage or profile write-up about ${entity.name} on ${host || 'the web'}.`
          : `Known ${label} presence for ${entity.name}${host ? ` on ${host}` : ''}.`
    findings.push({
      id: crypto.randomUUID(),
      kind,
      title: title.slice(0, 160),
      url: link.url,
      snippet: snippet.slice(0, 420),
      foundAt: now
    })
  }

  const digestLines = entity.description
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l && !/^Presence scan:/i.test(l))
  for (const line of digestLines.slice(0, 3)) {
    findings.push({
      id: crypto.randomUUID(),
      kind: 'other',
      title: 'From capture digest',
      snippet: line.slice(0, 420),
      foundAt: now
    })
  }

  if (!findings.length) {
    findings.push({
      id: crypto.randomUUID(),
      kind: 'other',
      title: 'Nothing to collect yet',
      snippet: `Add links or a capture digest for ${entity.name}, then check for updates again. Open Settings to add an AI API key for richer findings.`,
      foundAt: now
    })
  }

  // Prefer a mix: created first, then about, then presence
  const order: CollectFindingKind[] = ['created', 'about', 'presence', 'other']
  findings.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))

  return {
    findings: findings.slice(0, 12),
    collectedAt: now,
    mode: 'heuristic',
    error: undefined
  }
}

async function runManualCollect(entity: Entity): Promise<EntityManualCollect> {
  const heuristic = buildHeuristicManualCollect(entity)
  const configured = await aiConfigured()
  if (!configured) {
    // Quiet fallback — Settings hint lives on the dossier masthead.
    return heuristic
  }

  const linksBlock = entity.links
    .map((l) => `- ${l.label || labelForUrl(l.url)}: ${l.url}`)
    .join('\n')
  const prompt = `You help maintain a lightweight CRM dossier.
One-shot collect for this entity. Return ONLY JSON:
{
  "findings": [
    {
      "kind": "created" | "about" | "presence" | "other",
      "title": string,
      "url": string | null,
      "snippet": string
    }
  ]
}

Rules:
- "created" = work they made (apps, writing, videos, talks, portfolio pieces)
- "about" = coverage / mentions published about them
- "presence" = social / profile hubs
- Prefer grounded items from the provided links + digest. You may suggest plausible search angles as findings WITHOUT inventing fake URLs (omit url or set null).
- 3–8 findings max. Concise titles and snippets.

Entity name: ${entity.name}
Type: ${entity.type ?? 'unknown'}
Digest:
${entity.description || '(none)'}
Links:
${linksBlock || '(none)'}`

  const result = await callAiChat(
    [
      { role: 'system', content: 'Reply with compact JSON only.' },
      { role: 'user', content: prompt }
    ],
    0.3
  )
  if ('error' in result) {
    // Keep digest/link findings; don't persist provider errors into the feed.
    return heuristic
  }
  try {
    const jsonMatch = extractJsonObject(result.text)
    if (!jsonMatch) {
      return heuristic
    }
    const parsed = JSON.parse(jsonMatch) as { findings?: unknown }
    const findings = Array.isArray(parsed.findings)
      ? parsed.findings
          .map((item) => {
            if (!item || typeof item !== 'object') return null
            const row = item as {
              kind?: string
              title?: string
              url?: string | null
              snippet?: string
            }
            const now = new Date().toISOString()
            return normalizeCollectFinding({
              id: crypto.randomUUID(),
              kind: row.kind,
              title: row.title,
              url: row.url || undefined,
              snippet: row.snippet,
              foundAt: now
            })
          })
          .filter((f): f is CollectFinding => Boolean(f))
      : []

    const merged: CollectFinding[] = [...findings]
    const seen = new Set(
      merged
        .map((f) => (f.url ? f.url.replace(/\/$/, '').toLowerCase() : ''))
        .filter(Boolean)
    )
    for (const h of heuristic.findings) {
      if (!h.url) continue
      const key = h.url.replace(/\/$/, '').toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      merged.push(h)
    }

    const collectedAt = new Date().toISOString()
    return {
      findings: merged.slice(0, 12).map((f) => ({
        ...f,
        foundAt: f.foundAt || collectedAt
      })),
      collectedAt,
      mode: 'ai'
    }
  } catch {
    return heuristic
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
  return maybeAiRefineDigest(base, textSample)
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
        pinnedFindingIds?: string[]
        aiProfile?: EntityAiProfile | null
        manualCollect?: EntityManualCollect | null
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
        pinnedFindingIds:
          payload.pinnedFindingIds !== undefined
            ? payload.pinnedFindingIds
            : prev.pinnedFindingIds,
        aiProfile: payload.aiProfile !== undefined ? payload.aiProfile : prev.aiProfile,
        manualCollect:
          payload.manualCollect !== undefined ? payload.manualCollect : prev.manualCollect,
        createdAt: prev.createdAt,
        updatedAt: new Date().toISOString()
      })
      store.entities[idx] = next
      await saveEntities(store)
      return store
    }
  )

  ipcMain.handle('entities:delete', async (_e, payload: { id: string }) => {
    const store = await loadEntities()
    const next = store.entities.filter((e) => e.id !== payload.id)
    if (next.length === store.entities.length) throw new Error('Entity not found')
    store.entities = next
    await saveEntities(store)
    return store
  })

  ipcMain.handle(
    'entities:profile',
    async (_e, payload: { entityId: string; force?: boolean }) => {
      const store = await loadEntities()
      const idx = store.entities.findIndex((e) => e.id === payload.entityId)
      if (idx === -1) throw new Error('Entity not found')
      const entity = store.entities[idx]
      const force = Boolean(payload.force)
      const { profile, aiConfigured: configured } = await generateEntityAiProfile(
        entity,
        force
      )
      const next = normalizeEntity({
        ...entity,
        aiProfile: profile,
        updatedAt: new Date().toISOString()
      })
      store.entities[idx] = next
      await saveEntities(store)
      return { store, profile, aiConfigured: configured }
    }
  )

  ipcMain.handle(
    'entities:manual-collect',
    async (_e, payload: { entityId: string }) => {
      const store = await loadEntities()
      const idx = store.entities.findIndex((e) => e.id === payload.entityId)
      if (idx === -1) throw new Error('Entity not found')
      const entity = store.entities[idx]
      const collect = await runManualCollect(entity)
      const next = normalizeEntity({
        ...entity,
        manualCollect: collect,
        updatedAt: new Date().toISOString()
      })
      store.entities[idx] = next
      await saveEntities(store)
      return {
        store,
        collect,
        aiConfigured: await aiConfigured()
      }
    }
  )

  ipcMain.handle('settings:get', async () => {
    const settings = await loadAiSettings()
    const config = await resolveAiConfig()
    return {
      apiKey: settings.apiKey,
      baseUrl: settings.baseUrl,
      model: settings.model,
      encryptionAvailable: safeStorage.isEncryptionAvailable(),
      configured: Boolean(config),
      activeSource: config?.source ?? null,
      activeModel: config?.model ?? null,
      activeBaseUrl: config?.baseUrl ?? null
    }
  })

  ipcMain.handle(
    'settings:save',
    async (_e, payload: { apiKey?: string; baseUrl?: string; model?: string }) => {
      const prev = await loadAiSettings()
      const saved = await saveAiSettings({
        apiKey: payload.apiKey !== undefined ? payload.apiKey : prev.apiKey,
        baseUrl: payload.baseUrl !== undefined ? payload.baseUrl : prev.baseUrl,
        model: payload.model !== undefined ? payload.model : prev.model
      })
      const config = await resolveAiConfig()
      return {
        ok: true as const,
        apiKey: saved.apiKey,
        baseUrl: saved.baseUrl,
        model: saved.model,
        encryptionAvailable: safeStorage.isEncryptionAvailable(),
        configured: Boolean(config),
        activeSource: config?.source ?? null,
        activeModel: config?.model ?? null,
        activeBaseUrl: config?.baseUrl ?? null
      }
    }
  )

  ipcMain.handle('ai:status', async () => {
    const config = await resolveAiConfig()
    return {
      configured: Boolean(config),
      model: config?.model ?? '',
      source: config?.source ?? null,
      baseUrl: config?.baseUrl ?? null
    }
  })

  // Back-compat alias for older renderer builds
  ipcMain.handle('gemini:status', async () => {
    const status = await resolveAiConfig()
    return {
      configured: Boolean(status),
      model: status?.model || ''
    }
  })

  ipcMain.handle(
    'browser:set-visible',
    async (
      _e,
      payload: boolean | { visible: boolean; leftInset?: number }
    ) => {
      if (typeof payload === 'boolean') {
        setBrowserViewVisible(payload)
      } else {
        setBrowserViewVisible(Boolean(payload?.visible), payload?.leftInset)
      }
      return { visible: browserViewVisible, leftInset: browserLeftInset }
    }
  )

  ipcMain.handle(
    'links:preview',
    async (_e, payload: { url: string; force?: boolean }) => {
      const url = String(payload?.url || '').trim()
      if (!url) throw new Error('URL required')
      return fetchLinkPreview(url, Boolean(payload?.force))
    }
  )

  ipcMain.handle('nav:go', async (_e, url: string) => {
    if (!browserView) return
    let target = url.trim()
    if (/^sombr:\/\//i.test(target)) {
      // Keep internal pages as-is (e.g. sombr://home).
    } else if (!/^https?:\/\//i.test(target)) {
      target = `https://${target}`
    }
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

function sendToFocusedWindow(channel: string): void {
  const win = BrowserWindow.getFocusedWindow() || mainWindow
  win?.webContents.send(channel)
}

function sombrPageName(requestUrl: string): string {
  try {
    const u = new URL(requestUrl)
    const host = u.hostname.toLowerCase()
    if (host) return host
    return u.pathname.replace(/^\//, '').split('/')[0]?.toLowerCase() || 'home'
  } catch {
    return 'home'
  }
}

function registerSombrProtocol(): void {
  protocol.handle('sombr', (request) => {
    const page = sombrPageName(request.url)
    if (page === 'home' || page === '') {
      return new Response(homeHtml, {
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-cache'
        }
      })
    }
    return new Response(`Unknown Sombr page: ${page}`, {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8' }
    })
  })
}

app.whenReady().then(() => {
  applyAppIcon()
  registerSombrProtocol()
  void loadAiSettings()
  const settingsItem = {
    label: 'Settings…',
    accelerator: 'CmdOrCtrl+,',
    click: () => sendToFocusedWindow('menu:open-settings')
  }

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(process.platform === 'darwin'
        ? [
            {
              label: app.name,
              submenu: [
                { role: 'about' as const },
                { type: 'separator' as const },
                settingsItem,
                { type: 'separator' as const },
                { role: 'services' as const },
                { type: 'separator' as const },
                { role: 'hide' as const },
                { role: 'hideOthers' as const },
                { role: 'unhide' as const },
                { type: 'separator' as const },
                { role: 'quit' as const }
              ]
            }
          ]
        : []),
      {
        label: 'File',
        submenu: [
          ...(process.platform === 'darwin' ? [] : [settingsItem, { type: 'separator' as const }]),
          {
            label: 'Open Archive…',
            accelerator: 'CmdOrCtrl+Shift+A',
            click: () => sendToFocusedWindow('menu:open-archive')
          },
          {
            label: 'Design System',
            accelerator: 'CmdOrCtrl+Shift+D',
            click: () => sendToFocusedWindow('menu:open-design-system')
          },
          { type: 'separator' as const },
          ...(process.platform === 'darwin'
            ? [{ role: 'close' as const }]
            : [{ role: 'quit' as const }])
        ]
      },
      { role: 'editMenu' },
      { role: 'viewMenu' },
      { role: 'windowMenu' }
    ])
  )
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
