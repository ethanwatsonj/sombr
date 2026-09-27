import { contextBridge, ipcRenderer } from 'electron'

export type NoteKind = 'user' | 'clip' | 'agent'

export interface NoteMessage {
  id: string
  kind: NoteKind
  body: string
  title?: string
  url?: string
  createdAt: string
}

export interface NotesStore {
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
  mode: 'ai' | 'heuristic' | 'gemini'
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
  mode: 'ai' | 'heuristic' | 'gemini'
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

export interface EntitiesStore {
  entities: Entity[]
}

export interface NavState {
  url: string
  canGoBack: boolean
  canGoForward: boolean
  isLoading: boolean
}

export interface PresenceLink {
  url: string
  label: string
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
  mode: 'heuristic' | 'ai' | 'gemini'
}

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

export interface AiSettingsView {
  apiKey: string
  baseUrl: string
  model: string
  encryptionAvailable: boolean
  configured: boolean
  activeSource: 'settings' | 'env' | null
  activeModel: string | null
  activeBaseUrl: string | null
}

const api = {
  notesLoad: (): Promise<NotesStore> => ipcRenderer.invoke('notes:load'),
  notesAdd: (
    message: Omit<NoteMessage, 'id' | 'createdAt'> &
      Partial<Pick<NoteMessage, 'id' | 'createdAt'>>
  ): Promise<NotesStore> => ipcRenderer.invoke('notes:add', message),
  entitiesLoad: (): Promise<EntitiesStore> => ipcRenderer.invoke('entities:load'),
  entitiesCreate: (payload: {
    name: string
    type?: EntityType | null
    description?: string
    links?: EntityLink[]
  }): Promise<EntitiesStore> => ipcRenderer.invoke('entities:create', payload),
  entitiesUpdate: (payload: {
    id: string
    name?: string
    type?: EntityType | null
    description?: string
    links?: EntityLink[]
    archived?: boolean
    pinnedFindingIds?: string[]
    aiProfile?: EntityAiProfile | null
    manualCollect?: EntityManualCollect | null
  }): Promise<EntitiesStore> => ipcRenderer.invoke('entities:update', payload),
  entitiesCollectPresence: (payload: {
    entityId: string
    seedUrl?: string
  }): Promise<{
    store: EntitiesStore
    added: PresenceLink[]
    scannedUrl: string
  }> => ipcRenderer.invoke('entities:collect-presence', payload),
  entitiesProfile: (payload: {
    entityId: string
    force?: boolean
  }): Promise<{
    store: EntitiesStore
    profile: EntityAiProfile
    aiConfigured: boolean
  }> => ipcRenderer.invoke('entities:profile', payload),
  entitiesManualCollect: (payload: {
    entityId: string
  }): Promise<{
    store: EntitiesStore
    collect: EntityManualCollect
    aiConfigured: boolean
  }> => ipcRenderer.invoke('entities:manual-collect', payload),
  settingsGet: (): Promise<AiSettingsView> => ipcRenderer.invoke('settings:get'),
  settingsSave: (payload: {
    apiKey?: string
    baseUrl?: string
    model?: string
  }): Promise<AiSettingsView & { ok: true }> =>
    ipcRenderer.invoke('settings:save', payload),
  aiStatus: (): Promise<{
    configured: boolean
    model: string
    source: 'settings' | 'env' | null
    baseUrl: string | null
  }> => ipcRenderer.invoke('ai:status'),
  browserSetVisible: (
    visible: boolean,
    leftInset?: number
  ): Promise<{ visible: boolean; leftInset: number }> =>
    ipcRenderer.invoke('browser:set-visible', { visible, leftInset }),
  linksPreview: (payload: {
    url: string
    force?: boolean
  }): Promise<LinkPreview> => ipcRenderer.invoke('links:preview', payload),
  navGo: (url: string): Promise<void> => ipcRenderer.invoke('nav:go', url),
  navBack: (): Promise<void> => ipcRenderer.invoke('nav:back'),
  navForward: (): Promise<void> => ipcRenderer.invoke('nav:forward'),
  navReload: (): Promise<void> => ipcRenderer.invoke('nav:reload'),
  navGetState: (): Promise<NavState> => ipcRenderer.invoke('nav:get-state'),
  onNavState: (cb: (state: NavState) => void): (() => void) => {
    const listener = (_: Electron.IpcRendererEvent, state: NavState): void => cb(state)
    ipcRenderer.on('nav:state', listener)
    return () => ipcRenderer.removeListener('nav:state', listener)
  },
  onOpenArchive: (cb: () => void): (() => void) => {
    const listener = (): void => cb()
    ipcRenderer.on('menu:open-archive', listener)
    return () => ipcRenderer.removeListener('menu:open-archive', listener)
  },
  onOpenSettings: (cb: () => void): (() => void) => {
    const listener = (): void => cb()
    ipcRenderer.on('menu:open-settings', listener)
    return () => ipcRenderer.removeListener('menu:open-settings', listener)
  },
  onOpenDesignSystem: (cb: () => void): (() => void) => {
    const listener = (): void => cb()
    ipcRenderer.on('menu:open-design-system', listener)
    return () => ipcRenderer.removeListener('menu:open-design-system', listener)
  },
  pageReader: (): Promise<
    | {
        ok: true
        title: string
        byline: string
        content: string
        textContent: string
        url: string
      }
    | { ok: false; error: string; title: string; url: string }
  > => ipcRenderer.invoke('page:reader'),
  pageDigest: (): Promise<
    { ok: true; digest: PageDigest } | { ok: false; error: string }
  > => ipcRenderer.invoke('page:digest'),
  pageCapture: (mode: 'page' | 'selection'): Promise<NotesStore> =>
    ipcRenderer.invoke('page:capture', mode),
  agentRun: (payload: {
    mode: 'summarize' | 'outline' | 'draft'
    prompt?: string
  }): Promise<{ store: NotesStore; agentMode: string }> =>
    ipcRenderer.invoke('agent:run', payload),
  agentStatus: (): Promise<{ mode: string }> => ipcRenderer.invoke('agent:status')
}

contextBridge.exposeInMainWorld('browserNotes', api)

export type BrowserNotesApi = typeof api
