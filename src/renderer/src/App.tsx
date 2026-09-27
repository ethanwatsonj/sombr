import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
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
  type ProfileUiState
} from '@renderer/lib/entity-helpers'
import { NavRail, type AppMode } from '@renderer/features/nav-rail/NavRail'
import { EntitiesSidebar } from '@renderer/features/entities-sidebar/EntitiesSidebar'
import { TabsSidebar } from '@renderer/features/tabs-sidebar/TabsSidebar'
import {
  BrowserChrome,
  WindowChrome
} from '@renderer/features/browser-chrome/BrowserChrome'
import { EntityPage } from '@renderer/features/entity-page/EntityPage'
import { DesignSystemPage } from '@renderer/features/design-system/DesignSystemPage'
import { DesignSystemSidebar } from '@renderer/features/design-system/DesignSystemSidebar'
import {
  DEFAULT_DS_PAGE,
  type DsPageId
} from '@renderer/features/design-system/registry'
import { SettingsModal } from '@renderer/features/settings/SettingsModal'

const ICON_RAIL_WIDTH = 52
const ENTITIES_SIDEBAR_WIDTH = 240

export default function App(): React.JSX.Element {
  const [nav, setNav] = useState<NavState>({
    url: 'sombr://home',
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
  const [profileUi, setProfileUi] = useState<ProfileUiState>({ status: 'idle' })
  const [aiConfigured, setAiConfigured] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [editingEntityId, setEditingEntityId] = useState<string | null>(null)
  const [dsPageId, setDsPageId] = useState<DsPageId>(DEFAULT_DS_PAGE)
  const renameInputRef = useRef<HTMLInputElement>(null)
  const draftNameRef = useRef<HTMLInputElement>(null)
  const profileRequestRef = useRef(0)

  const designSystemOpen = appMode === 'design-system'
  const entityPageOpen =
    appMode === 'entity' && Boolean(selectedEntityId) && !draftOpen
  const entityEmptyOpen =
    appMode === 'entity' && !selectedEntityId && !draftOpen
  const mainPaneOverlay =
    entityPageOpen || entityEmptyOpen || designSystemOpen || settingsOpen
  const showEntitiesSidebar = appMode === 'entity'
  const showTabsSidebar = appMode === 'browser'
  const showDesignSystemSidebar = appMode === 'design-system'
  const shellHasSidebar =
    showEntitiesSidebar || showTabsSidebar || showDesignSystemSidebar
  const browserLeftInset =
    ICON_RAIL_WIDTH + (shellHasSidebar ? ENTITIES_SIDEBAR_WIDTH : 0)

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
      setEditingEntityId(null)
      setAppMode('entity')
      setProfileUi({ status: 'idle' })
    })
    const offSettings = window.browserNotes.onOpenSettings(() => {
      setSettingsOpen(true)
    })
    const offDesignSystem = window.browserNotes.onOpenDesignSystem(() => {
      setDraftOpen(false)
      setSelectedEntityId(null)
      setEditingEntityId(null)
      setProfileUi({ status: 'idle' })
      setDsPageId(DEFAULT_DS_PAGE)
      setAppMode('design-system')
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
      void window.browserNotes.browserSetVisible(
        true,
        ICON_RAIL_WIDTH + ENTITIES_SIDEBAR_WIDTH
      )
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
  const editingEntity =
    entitiesStore.entities.find((e) => e.id === editingEntityId) ?? null
  const editingProfile =
    editingEntity && editingEntity.id === selectedEntityId
      ? profileUi.status === 'ready' || profileUi.status === 'error'
        ? profileUi.profile
        : editingEntity.aiProfile
      : editingEntity?.aiProfile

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
    setArchiveOpen(false)
    setProfileUi({ status: 'idle' })
  }

  function goToEntity(): void {
    setAppMode('entity')
  }

  function goToDesignSystem(): void {
    setDraftOpen(false)
    setSelectedEntityId(null)
    setEditingEntityId(null)
    setArchiveOpen(false)
    setProfileUi({ status: 'idle' })
    setDsPageId(DEFAULT_DS_PAGE)
    setAppMode('design-system')
  }

  function handleModeChange(mode: AppMode): void {
    if (mode === 'browser') goToBrowser()
    else if (mode === 'entity') goToEntity()
    else goToDesignSystem()
  }

  async function submitUrl(e: FormEvent): Promise<void> {
    e.preventDefault()
    goToBrowser()
    await window.browserNotes.browserSetVisible(
      true,
      ICON_RAIL_WIDTH + ENTITIES_SIDEBAR_WIDTH
    )
    await window.browserNotes.navGo(urlDraft)
  }

  async function startCaptureFromTab(): Promise<void> {
    setArchiveOpen(false)
    setSelectedEntityId(null)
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
    const target = editingEntity ?? selectedEntity
    if (!target) return
    const url = linkUrl.trim()
    if (!url) return
    const links: EntityLink[] = [
      ...target.links,
      {
        id: crypto.randomUUID(),
        url: normalizeUrl(url) || url,
        label: linkLabel.trim()
      }
    ]
    await patchEntity(target.id, { links })
    setLinkUrl('')
    setLinkLabel('')
  }

  async function removeLink(linkId: string): Promise<void> {
    const target = editingEntity ?? selectedEntity
    if (!target) return
    await patchEntity(target.id, {
      links: target.links.filter((l) => l.id !== linkId)
    })
  }

  async function checkForUpdates(entityId: string): Promise<void> {
    setBusy(true)
    try {
      const result = await window.browserNotes.entitiesManualCollect({ entityId })
      setEntitiesStore(result.store)
      setAiConfigured(result.aiConfigured)
      await loadEntityProfile(entityId, true)
    } finally {
      setBusy(false)
    }
  }

  function selectEntity(id: string): void {
    setDraftOpen(false)
    setAppMode('entity')
    setSelectedEntityId(id)
    if (editingEntityId !== id) setEditingEntityId(null)
  }

  function openEntityEdit(id: string): void {
    setDraftOpen(false)
    setDigestError(null)
    setAppMode('entity')
    setSelectedEntityId(id)
    setEditingEntityId(id)
  }

  function closeEntityEdit(): void {
    setEditingEntityId(null)
  }

  const windowChromeTitle = designSystemOpen
    ? 'Design System'
    : entityPageOpen
      ? selectedEntity?.name || 'Entity'
      : 'Entities'
  const canCheckForUpdates =
    entityPageOpen && Boolean(selectedEntity) && profileUi.status !== 'loading'
  const checkBusy = busy || profileUi.status === 'loading'

  return (
    <div className={`app mode-${appMode}`}>
      <WindowChrome
        mode={appMode}
        nav={nav}
        urlDraft={urlDraft}
        onUrlDraft={setUrlDraft}
        onSubmitUrl={(e) => void submitUrl(e)}
        title={windowChromeTitle}
        canCheckForUpdates={canCheckForUpdates}
        checkBusy={checkBusy}
        onCheckForUpdates={() => {
          if (selectedEntity) void checkForUpdates(selectedEntity.id)
        }}
        captureBusy={busy || digesting}
        onStartCapture={() => {
          setEditingEntityId(null)
          void startCaptureFromTab()
        }}
      />

      <div className="app-body">
        <NavRail mode={appMode} onModeChange={handleModeChange} />

        <div className={`app-shell${shellHasSidebar ? ' has-sidebar' : ''}`}>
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
              editingEntity={editingEntity}
              editingProfile={editingProfile}
              linkUrl={linkUrl}
              linkLabel={linkLabel}
              renamingId={renamingId}
              renameDraft={renameDraft}
              renameInputRef={renameInputRef}
              draftNameRef={draftNameRef}
              onCloseArchive={closeArchive}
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
              onArchiveEntity={(id) => {
                const entity = entitiesStore.entities.find((e) => e.id === id)
                if (!entity) return
                const wasArchived = entity.archived
                void patchEntity(id, { archived: !entity.archived }).then(() => {
                  if (!wasArchived) {
                    if (selectedEntityId === id) {
                      setSelectedEntityId(null)
                      setProfileUi({ status: 'idle' })
                    }
                    if (editingEntityId === id) setEditingEntityId(null)
                  } else {
                    setArchiveOpen(false)
                  }
                })
              }}
              onDeleteEntity={(id) => {
                const entity = entitiesStore.entities.find((e) => e.id === id)
                if (!entity) return
                if (!window.confirm(`Delete “${entity.name}”? This cannot be undone.`)) {
                  return
                }
                setBusy(true)
                void window.browserNotes
                  .entitiesDelete({ id })
                  .then((store) => {
                    setEntitiesStore(store)
                    if (selectedEntityId === id) {
                      setSelectedEntityId(null)
                      setProfileUi({ status: 'idle' })
                    }
                    if (renamingId === id) setRenamingId(null)
                    if (editingEntityId === id) setEditingEntityId(null)
                  })
                  .finally(() => setBusy(false))
              }}
              onCheckForUpdates={(id) => {
                setSelectedEntityId(id)
                setDraftOpen(false)
                setAppMode('entity')
                void checkForUpdates(id)
              }}
              onEditEntity={openEntityEdit}
              onCloseEdit={closeEntityEdit}
              onLinkUrl={setLinkUrl}
              onLinkLabel={setLinkLabel}
              onType={(type) => {
                if (editingEntity) void patchEntity(editingEntity.id, { type })
              }}
              onDescription={(description) => {
                if (editingEntity) void patchEntity(editingEntity.id, { description })
              }}
              onAddLink={() => void addLink()}
              onRemoveLink={(id) => void removeLink(id)}
              onOpenLink={(url) => {
                goToBrowser()
                void window.browserNotes.navGo(url)
              }}
            />
          ) : showTabsSidebar ? (
            <TabsSidebar nav={nav} />
          ) : showDesignSystemSidebar ? (
            <DesignSystemSidebar activeId={dsPageId} onSelect={setDsPageId} />
          ) : null}

          <BrowserChrome
            showBrowserSlot={!entityPageOpen && !entityEmptyOpen && !designSystemOpen}
            nav={nav}
          >
            {designSystemOpen ? (
              <DesignSystemPage activeId={dsPageId} />
            ) : entityPageOpen && selectedEntity ? (
              <EntityPage
                entity={selectedEntity}
                busy={busy}
                profileUi={profileUi}
                aiConfigured={aiConfigured}
                onRename={(name) => void patchEntity(selectedEntity.id, { name })}
                onOpenLink={(url) => {
                  goToBrowser()
                  void window.browserNotes.navGo(url)
                }}
                onCheckForUpdates={() => checkForUpdates(selectedEntity.id)}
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
