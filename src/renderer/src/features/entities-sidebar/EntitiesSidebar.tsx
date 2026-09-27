import { useEffect, useRef, useState, type RefObject } from 'react'
import type {
  Entity,
  EntityAiProfile,
  EntityType
} from '../../../../preload/index'
import type { EntityDraft } from '@renderer/lib/entity-helpers'
import { typeLabel } from '@renderer/lib/entity-helpers'
import { Button } from '@renderer/ui'
import { CaptureDraft } from '@renderer/features/capture-draft/CaptureDraft'
import { EntityEditPanel } from './EntityEditPanel'

type EntityContextMenu = {
  entityId: string
  archived: boolean
  x: number
  y: number
}

export type EntitiesSidebarProps = {
  archiveOpen: boolean
  archivedCount: number
  busy: boolean
  digesting: boolean
  draftOpen: boolean
  digestError: string | null
  entityDraft: EntityDraft
  presenceStatus: string | null
  visibleEntities: Entity[]
  selectedEntityId: string | null
  editingEntity: Entity | null
  editingProfile: EntityAiProfile | null | undefined
  linkUrl: string
  linkLabel: string
  renamingId: string | null
  renameDraft: string
  renameInputRef: RefObject<HTMLInputElement | null>
  draftNameRef: RefObject<HTMLInputElement | null>
  onCloseArchive: () => void
  onSelectEntity: (id: string) => void
  onBeginRename: (entity: Entity) => void
  onRenameDraft: (value: string) => void
  onCommitRename: (id: string) => void
  onCancelRename: (entity: Entity) => void
  onEntityDraftChange: (patch: Partial<EntityDraft>) => void
  onCancelDraft: () => void
  onConfirmDraft: () => void
  onArchiveEntity: (id: string) => void
  onDeleteEntity: (id: string) => void
  onCheckForUpdates: (id: string) => void
  onEditEntity: (id: string) => void
  onCloseEdit: () => void
  onLinkUrl: (v: string) => void
  onLinkLabel: (v: string) => void
  onType: (type: EntityType | null) => void
  onDescription: (description: string) => void
  onAddLink: () => void
  onRemoveLink: (id: string) => void
  onOpenLink: (url: string) => void
}

export function EntitiesSidebar(props: EntitiesSidebarProps): React.JSX.Element {
  const {
    archiveOpen,
    archivedCount,
    busy,
    digesting,
    draftOpen,
    digestError,
    entityDraft,
    presenceStatus,
    visibleEntities,
    selectedEntityId,
    editingEntity,
    editingProfile,
    linkUrl,
    linkLabel,
    renamingId,
    renameDraft,
    renameInputRef,
    draftNameRef,
    onCloseArchive,
    onSelectEntity,
    onBeginRename,
    onRenameDraft,
    onCommitRename,
    onCancelRename,
    onEntityDraftChange,
    onCancelDraft,
    onConfirmDraft,
    onArchiveEntity,
    onDeleteEntity,
    onCheckForUpdates,
    onEditEntity,
    onCloseEdit,
    onLinkUrl,
    onLinkLabel,
    onType,
    onDescription,
    onAddLink,
    onRemoveLink,
    onOpenLink
  } = props

  const [contextMenu, setContextMenu] = useState<EntityContextMenu | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!contextMenu || !menuRef.current) return
    const el = menuRef.current
    const rect = el.getBoundingClientRect()
    const pad = 8
    let x = contextMenu.x
    let y = contextMenu.y
    if (x + rect.width > window.innerWidth - pad) {
      x = Math.max(pad, window.innerWidth - rect.width - pad)
    }
    if (y + rect.height > window.innerHeight - pad) {
      y = Math.max(pad, window.innerHeight - rect.height - pad)
    }
    if (x !== contextMenu.x || y !== contextMenu.y) {
      el.style.left = `${x}px`
      el.style.top = `${y}px`
    }
  }, [contextMenu])

  useEffect(() => {
    if (!contextMenu) return

    function close(): void {
      setContextMenu(null)
    }

    function onPointerDown(e: PointerEvent): void {
      if (menuRef.current?.contains(e.target as Node)) return
      close()
    }

    function onKeyDown(e: KeyboardEvent): void {
      if (e.key === 'Escape') close()
    }

    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [contextMenu])

  return (
    <aside className="entities-column">
      {archiveOpen ? (
        <header className="entities-header">
          <h2>Archive</h2>
          <Button variant="ghost" className="header-done" onClick={onCloseArchive}>
            Done
          </Button>
        </header>
      ) : null}

      {archiveOpen && !draftOpen && !editingEntity ? (
        <p className="archive-banner" aria-live="polite">
          {archivedCount === 0
            ? 'No archived entities.'
            : `${archivedCount} archived entit${archivedCount === 1 ? 'y' : 'ies'}.`}
        </p>
      ) : null}

      {draftOpen ? (
        <CaptureDraft
          busy={busy}
          digesting={digesting}
          digestError={digestError}
          entityDraft={entityDraft}
          draftNameRef={draftNameRef}
          onEntityDraftChange={onEntityDraftChange}
          onCancelDraft={onCancelDraft}
          onConfirmDraft={onConfirmDraft}
        />
      ) : null}

      {!draftOpen && editingEntity ? (
        <EntityEditPanel
          entity={editingEntity}
          profile={editingProfile}
          busy={busy}
          linkUrl={linkUrl}
          linkLabel={linkLabel}
          onLinkUrl={onLinkUrl}
          onLinkLabel={onLinkLabel}
          onType={onType}
          onDescription={onDescription}
          onAddLink={onAddLink}
          onRemoveLink={onRemoveLink}
          onOpenLink={onOpenLink}
          onDone={onCloseEdit}
        />
      ) : null}

      {presenceStatus && !draftOpen && !editingEntity ? (
        <p className="presence-status" aria-live="polite">
          {presenceStatus}
        </p>
      ) : null}

      <div className="entity-list">
        {visibleEntities.length === 0 && !draftOpen ? (
          <div className="empty">
            {archiveOpen
              ? 'Archive is empty. Right-click an entity to archive it.'
              : 'Select an entity, or capture a tab from browser mode.'}
          </div>
        ) : (
          visibleEntities.map((entity) => {
            const isRenaming = renamingId === entity.id
            return (
              <div
                key={entity.id}
                className={`entity-row${selectedEntityId === entity.id ? ' selected' : ''}`}
                onClick={() => {
                  if (!isRenaming) onSelectEntity(entity.id)
                }}
                onDoubleClick={() => onBeginRename(entity)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  setContextMenu({
                    entityId: entity.id,
                    archived: entity.archived,
                    x: e.clientX,
                    y: e.clientY
                  })
                }}
              >
                {isRenaming ? (
                  <input
                    ref={renameInputRef}
                    className="entity-rename"
                    value={renameDraft}
                    onChange={(e) => onRenameDraft(e.target.value)}
                    onBlur={() => onCommitRename(entity.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        onCommitRename(entity.id)
                      }
                      if (e.key === 'Escape') {
                        onCancelRename(entity)
                      }
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <>
                    <span className="entity-row-name">{entity.name}</span>
                    {entity.type ? (
                      <span className="entity-row-type">{typeLabel(entity.type)}</span>
                    ) : null}
                  </>
                )}
              </div>
            )
          })
        )}
      </div>

      {contextMenu ? (
        <div
          ref={menuRef}
          className="entity-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          role="menu"
        >
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => {
              onEditEntity(contextMenu.entityId)
              setContextMenu(null)
            }}
          >
            Edit
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => {
              onCheckForUpdates(contextMenu.entityId)
              setContextMenu(null)
            }}
          >
            Check for updates
          </button>
          <div className="entity-context-menu-sep" role="separator" />
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => {
              onArchiveEntity(contextMenu.entityId)
              setContextMenu(null)
            }}
          >
            {contextMenu.archived ? 'Unarchive' : 'Archive'}
          </button>
          <button
            type="button"
            role="menuitem"
            className="danger"
            disabled={busy}
            onClick={() => {
              onDeleteEntity(contextMenu.entityId)
              setContextMenu(null)
            }}
          >
            Delete
          </button>
        </div>
      ) : null}
    </aside>
  )
}
