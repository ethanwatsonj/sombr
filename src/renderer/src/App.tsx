import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import type {
  EntityLink,
  EntityType,
  EntitiesStore,
  NavState
} from '../../preload/index'
import {
  draftFromDigest,
  emptyDraft,
  normalizeUrl,
  type EntityDraft,
  type ProfileUiState,
  type ReaderState
} from '@renderer/lib/entity-helpers'
import { NavRail, type AppMode } from '@renderer/features/nav-rail/NavRail'
import { EntitiesSidebar } from '@renderer/features/entities-sidebar/EntitiesSidebar'
import { BrowserChrome } from '@renderer/features/browser-chrome/BrowserChrome'
import { EntityPage } from '@renderer/features/entity-page/EntityPage'
import { DesignSystemPage } from '@renderer/features/design-system/DesignSystemPage'
import { SettingsModal } from '@renderer/features/settings/SettingsModal'

const ICON_RAIL_WIDTH = 52
const ENTITIES_SIDEBAR_WIDTH = 240
/** Matches renderer `--pane-inset` — BrowserView left edge clears the shell margin. */
const PANE_INSET = 8

export default function App(): React.JSX.Element {
  const [nav, setNav] = useState<NavState>({
    url: 'https://example.com/',
    canGoBack: false,
    canGoForward: false,
    isLoading: false
  })
  const [urlDraft, setUrlDraft] = useState(nav.url)
  const [appMode, setAppMode] = useState<AppMode>('browser')
  const [entitiesStore, setEntitiesStore] = useState<EntitiesStore>({ entities: [] })
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [draftOpen, setDraftOpen] = useState(false)
  const [entityDraft, setEntityDraft] = useState<EntityDraft>(emptyDraft)
  const [digestError, setDigestError] = useState<string | null>(null)
  const [digesting, setDigesting] = useState(false)
  const [presenceStatus, setPresenceStatus] = useState<string | null>(null)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkLabel, setLinkLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [readerOpen, setReaderOpen] = useState(false)
  const [reader, setReader] = useState<ReaderState>(null)
  const [profileUi, setProfileUi] = useState<ProfileUiState>({ status: 'idle' })
  const [aiConfigured, setAiConfigured] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [designSystemOpen, setDesignSystemOpen] = useState(false)
  const renameInputRef = useRef<HTMLInputElement>(null)
  const draftNameRef = useRef<HTMLInputElement>(null)
  const profileRequestRef = useRef(0)

  const entityPageOpen =
    appMode === 'entity' && Boolean(selectedEntityId) && !draftOpen && !designSystemOpen
  const entityEmptyOpen =
    appMode === 'entity' && !selectedEntityId && !draftOpen && !designSystemOpen
  const mainPaneOverlay = entityPageOpen || entityEmptyOpen || designSystemOpen
  const showEntitiesSidebar = appMode === 'entity'
  const browserLeftInset =
    PANE_INSET +
    ICON_RAIL_WIDTH +
    (showEntitiesSidebar ? ENTITIES_SIDEBAR_WIDTH : 0)

  useEffect(() => {
    void window.browserNotes.entitiesLoad().then(setEntitiesStore)
    void window.browserNotes.navGetState().then((s) => {
      setNav(s)
      setUrlDraft(s.url)
    })
    void window.browserNotes.aiStatus().then((s) => setAiConfigured(s.configured))
    const offNav = window.browserNotes.onNavState((s) => {
      setNav(s)
      setUrlDraft(s.url)
    })
    const offArchive = window.browserNotes.onOpenArchive(() => {
      setDraftOpen(false)
      setDigestError(null)
      setPresenceStatus(null)
      setArchiveOpen(true)
      setSelectedEntityId(null)
      setDesignSystemOpen(false)
      setAppMode('entity')
      setProfileUi({ status: 'idle' })
    })
    const offSettings = window.browserNotes.onOpenSettings(() => {
      setSettingsOpen(true)
    })
    const offDesignSystem = window.browserNotes.onOpenDesignSystem(() => {
      setDraftOpen(false)
      setReaderOpen(false)
      setReader(null)
      setSelectedEntityId(null)
      setProfileUi({ status: 'idle' })
      setDesignSystemOpen(true)
    })
    return () => {
      offNav()
      offArchive()
      offSettings()
      offDesignSystem()
    }
  }, [])

  useEffect(() => {
    if (renamingId) renameInputRef.current?.focus()
  }, [renamingId])

  useEffect(() => {
    if (draftOpen && !digesting) {
      requestAnimationFrame(() => {
        draftNameRef.current?.focus()
        draftNameRef.current?.select()
      })
    }
  }, [draftOpen, digesting])

  useEffect(() => {
    void window.browserNotes.browserSetVisible(!mainPaneOverlay, browserLeftInset)
    return () => {
      void window.browserNotes.browserSetVisible(true, PANE_INSET + ICON_RAIL_WIDTH)
    }
  }, [mainPaneOverlay, browserLeftInset])

  const visibleEntities = useMemo(
    () =>
      entitiesStore.entities.filter((e) => (archiveOpen ? e.archived : !e.archived)),
    [entitiesStore.entities, archiveOpen]
  )

  const archivedCount = useMemo(
    () => entitiesStore.entities.filter((e) => e.archived).length,
    [entitiesStore.entities]
  )

  const selectedEntity =
    entitiesStore.entities.find((e) => e.id === selectedEntityId) ?? null

  function closeArchive(): void {
    setArchiveOpen(false)
    const stillArchived = entitiesStore.entities.find(
      (e) => e.id === selectedEntityId && e.archived
    )
    if (stillArchived) {
      setSelectedEntityId(null)
      setProfileUi({ status: 'idle' })
    }
  }

  async function loadEntityProfile(entityId: string, force = false): Promise<void> {
    const req = ++profileRequestRef.current
    setProfileUi({ status: 'loading' })
    try {
      const result = await window.browserNotes.entitiesProfile({ entityId, force })
      if (req !== profileRequestRef.current) return
      setEntitiesStore(result.store)
      setAiConfigured(result.aiConfigured)
      setProfileUi({
        status: 'ready',
        profile: result.profile,
        aiConfigured: result.aiConfigured
      })
    } catch (err) {
      if (req !== profileRequestRef.current) return
      const msg = err instanceof Error ? err.message : String(err)
      const cached =
        entitiesStore.entities.find((e) => e.id === entityId)?.aiProfile ?? null
      setProfileUi({ status: 'error', message: msg, profile: cached })
    }
  }

  useEffect(() => {
    if (!selectedEntityId || draftOpen || designSystemOpen || appMode !== 'entity') {
      setProfileUi({ status: 'idle' })
      return
    }
    const entity = entitiesStore.entities.find((e) => e.id === selectedEntityId)
    if (!entity) return
    if (entity.aiProfile?.blurb) {
      setProfileUi({
        status: 'ready',
        profile: entity.aiProfile,
        aiConfigured
      })
      return
    }
    void loadEntityProfile(selectedEntityId, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEntityId, draftOpen, designSystemOpen, appMode])

  function goToBrowser(): void {
    setAppMode('browser')
    setSelectedEntityId(null)
    setDesignSystemOpen(false)
    setArchiveOpen(false)
    setProfileUi({ status: 'idle' })
  }

  function goToEntity(): void {
    setAppMode('entity')
    setDesignSystemOpen(false)
    setReaderOpen(false)
    setReader(null)
  }

  function handleModeChange(mode: AppMode): void {
    if (mode === 'browser') goToBrowser()
    else goToEntity()
  }

  async function submitUrl(e: FormEvent): Promise<void> {
    e.preventDefault()
    goToBrowser()
    setReaderOpen(false)
    setReader(null)
    await window.browserNotes.browserSetVisible(true, PANE_INSET + ICON_RAIL_WIDTH)
    await window.browserNotes.navGo(urlDraft)
  }

  async function toggleReader(): Promise<void> {
    if (mainPaneOverlay) goToBrowser()
    if (readerOpen) {
      setReaderOpen(false)
      return
    }
    setBusy(true)
    try {
      const result = await window.browserNotes.pageReader()
      if (!result.ok) {
        setReader({ error: result.error, title: result.title, url: result.url })
      } else {
        setReader({
          title: result.title,
          byline: result.byline,
          contentHtml: DOMPurify.sanitize(result.content),
          url: result.url
        })
      }
      setReaderOpen(true)
    } finally {
      setBusy(false)
    }
  }

  async function startCaptureFromTab(): Promise<void> {
    setArchiveOpen(false)
    setSelectedEntityId(null)
    setDesignSystemOpen(false)
    setAppMode('entity')
    setDigestError(null)
    setPresenceStatus(null)
    setDraftOpen(true)
    setDigesting(true)
    setEntityDraft(emptyDraft())
    setBusy(true)
    try {
      const result = await window.browserNotes.pageDigest()
      if (!result.ok) {
        setDigestError(result.error || 'Could not read the current tab.')
        setEntityDraft({
          ...emptyDraft(),
          name: 'Untitled',
          linkUrl: nav.url,
          pageTitle: nav.url
        })
        return
      }
      setEntityDraft(draftFromDigest(result.digest))
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setDigestError(msg)
      setEntityDraft({
        ...emptyDraft(),
        linkUrl: nav.url,
        pageTitle: nav.url
      })
    } finally {
      setDigesting(false)
      setBusy(false)
    }
  }

  async function confirmEntityDraft(): Promise<void> {
    const name = entityDraft.name.trim() || 'Untitled'
    const seedUrl = entityDraft.linkUrl.trim()
      ? normalizeUrl(entityDraft.linkUrl.trim())
      : ''
    setBusy(true)
    setPresenceStatus(null)
    try {
      const links: EntityLink[] = seedUrl
        ? [
            {
              id: crypto.randomUUID(),
              url: seedUrl,
              label: entityDraft.linkLabel.trim() || 'Captured page'
            }
          ]
        : []
      const next = await window.browserNotes.entitiesCreate({
        name,
        type: entityDraft.type,
        description: entityDraft.summary.trim(),
        links
      })
      setEntitiesStore(next)
      const created = next.entities[0]
      setDraftOpen(false)
      setEntityDraft(emptyDraft())
      if (!created) return
      setAppMode('entity')
      setSelectedEntityId(created.id)

      setPresenceStatus('Scanning for online presence…')
      try {
        const presence = await window.browserNotes.entitiesCollectPresence({
          entityId: created.id,
          seedUrl: seedUrl || undefined
        })
        setEntitiesStore(presence.store)
        if (presence.added.length) {
          setPresenceStatus(
            `Added ${presence.added.length} presence link${presence.added.length === 1 ? '' : 's'}: ${presence.added.map((a) => a.label).join(', ')}.`
          )
        } else {
          setPresenceStatus('Presence scan done — no extra links found on the page.')
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        setPresenceStatus(`Presence scan skipped: ${msg}`)
      }
      await loadEntityProfile(created.id, true)
    } finally {
      setBusy(false)
    }
  }

  async function commitRename(id: string): Promise<void> {
    const next = renameDraft.trim() || 'Untitled'
    setRenamingId(null)
    const entity = entitiesStore.entities.find((e) => e.id === id)
    if (!entity || next === entity.name) return
    setBusy(true)
    try {
      setEntitiesStore(await window.browserNotes.entitiesUpdate({ id, name: next }))
    } finally {
      setBusy(false)
    }
  }

  async function patchEntity(
    id: string,
    patch: {
      name?: string
      type?: EntityType | null
      description?: string
      links?: EntityLink[]
      archived?: boolean
      pinnedFindingIds?: string[]
    }
  ): Promise<void> {
    setBusy(true)
    try {
      const next = await window.browserNotes.entitiesUpdate({ id, ...patch })
      setEntitiesStore(next)
    } finally {
      setBusy(false)
    }
  }

  async function addLink(): Promise<void> {
    if (!selectedEntity) return
    const url = linkUrl.trim()
    if (!url) return
    const links: EntityLink[] = [
      ...selectedEntity.links,
      {
        id: crypto.randomUUID(),
        url: normalizeUrl(url) || url,
        label: linkLabel.trim()
      }
    ]
    await patchEntity(selectedEntity.id, { links })
    setLinkUrl('')
    setLinkLabel('')
  }

  async function removeLink(linkId: string): Promise<void> {
    if (!selectedEntity) return
    await patchEntity(selectedEntity.id, {
      links: selectedEntity.links.filter((l) => l.id !== linkId)
    })
  }

  async function runManualCollect(entityId: string): Promise<void> {
    setBusy(true)
    try {
      const result = await window.browserNotes.entitiesManualCollect({ entityId })
      setEntitiesStore(result.store)
      setAiConfigured(result.aiConfigured)
    } finally {
      setBusy(false)
    }
  }

  function selectEntity(id: string): void {
    setDraftOpen(false)
    setReaderOpen(false)
    setReader(null)
    setDesignSystemOpen(false)
    setAppMode('entity')
    setSelectedEntityId(id)
  }

  return (
    <div className={`app mode-${appMode}`}>
      <div className="app-shell">
        <NavRail mode={appMode} onModeChange={handleModeChange} />

        {showEntitiesSidebar ? (
          <EntitiesSidebar
            archiveOpen={archiveOpen}
            archivedCount={archivedCount}
            busy={busy}
            digesting={digesting}
            draftOpen={draftOpen}
            digestError={digestError}
            entityDraft={entityDraft}
            presenceStatus={presenceStatus}
            visibleEntities={visibleEntities}
            selectedEntityId={selectedEntityId}
            renamingId={renamingId}
            renameDraft={renameDraft}
            renameInputRef={renameInputRef}
            draftNameRef={draftNameRef}
            onCloseArchive={closeArchive}
            onStartCapture={() => void startCaptureFromTab()}
            onSelectEntity={selectEntity}
            onBeginRename={(entity) => {
              setRenamingId(entity.id)
              setRenameDraft(entity.name)
            }}
            onRenameDraft={setRenameDraft}
            onCommitRename={(id) => void commitRename(id)}
            onCancelRename={(entity) => {
              setRenamingId(null)
              setRenameDraft(entity.name)
            }}
            onEntityDraftChange={(patch) =>
              setEntityDraft((d) => ({ ...d, ...patch }))
            }
            onCancelDraft={() => {
              setDraftOpen(false)
              setEntityDraft(emptyDraft())
              setDigestError(null)
            }}
            onConfirmDraft={() => void confirmEntityDraft()}
          />
        ) : null}

        <BrowserChrome
          entityPageOpen={entityPageOpen}
          entityEmptyOpen={entityEmptyOpen}
          designSystemOpen={designSystemOpen}
          entityName={selectedEntity?.name}
          busy={busy}
          profileUi={profileUi}
          nav={nav}
          urlDraft={urlDraft}
          readerOpen={readerOpen}
          reader={reader}
          onUrlDraft={setUrlDraft}
          onSubmitUrl={(e) => void submitUrl(e)}
          onRefreshProfile={() => {
            if (selectedEntity) void loadEntityProfile(selectedEntity.id, true)
          }}
          onToggleReader={() => void toggleReader()}
        >
          {designSystemOpen ? (
            <DesignSystemPage onBack={goToBrowser} />
          ) : entityPageOpen && selectedEntity ? (
            <EntityPage
              entity={selectedEntity}
              busy={busy}
              profileUi={profileUi}
              aiConfigured={aiConfigured}
              linkUrl={linkUrl}
              linkLabel={linkLabel}
              onLinkUrl={setLinkUrl}
              onLinkLabel={setLinkLabel}
              onRename={(name) => void patchEntity(selectedEntity.id, { name })}
              onType={(type) => void patchEntity(selectedEntity.id, { type })}
              onDescription={(description) =>
                void patchEntity(selectedEntity.id, { description })
              }
              onAddLink={() => void addLink()}
              onRemoveLink={(id) => void removeLink(id)}
              onOpenLink={(url) => {
                goToBrowser()
                void window.browserNotes.navGo(url)
              }}
              onArchive={() => {
                const wasArchived = selectedEntity.archived
                void patchEntity(selectedEntity.id, {
                  archived: !selectedEntity.archived
                }).then(() => {
                  if (!wasArchived) {
                    setSelectedEntityId(null)
                    setProfileUi({ status: 'idle' })
                  } else {
                    setArchiveOpen(false)
                  }
                })
              }}
              onRefresh={() => void loadEntityProfile(selectedEntity.id, true)}
              onManualCollect={() => runManualCollect(selectedEntity.id)}
              onPinFinding={(findingId) => {
                const pinned = selectedEntity.pinnedFindingIds ?? []
                if (pinned.includes(findingId) || pinned.length >= 3) return
                void patchEntity(selectedEntity.id, {
                  pinnedFindingIds: [...pinned, findingId].slice(0, 3)
                })
              }}
              onUnpinFinding={(findingId) => {
                const pinned = selectedEntity.pinnedFindingIds ?? []
                void patchEntity(selectedEntity.id, {
                  pinnedFindingIds: pinned.filter((id) => id !== findingId)
                })
              }}
            />
          ) : entityEmptyOpen ? (
            <div className="entity-empty">
              <strong>Entities</strong>
              <p>Select an entity from the list, or capture the current tab.</p>
            </div>
          ) : null}
        </BrowserChrome>
      </div>

      {settingsOpen ? (
        <SettingsModal
          onClose={() => setSettingsOpen(false)}
          onSaved={(configured) => setAiConfigured(configured)}
        />
      ) : null}
    </div>
  )
}
