import type { Entity } from '../../../../preload/index'
import type { EntityDraft } from '@renderer/lib/entity-helpers'
import { typeLabel } from '@renderer/lib/entity-helpers'
import { Button, IconButton } from '@renderer/ui'
import { CaptureDraft } from '@renderer/features/capture-draft/CaptureDraft'
import type { RefObject } from 'react'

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
  renamingId: string | null
  renameDraft: string
  renameInputRef: RefObject<HTMLInputElement | null>
  draftNameRef: RefObject<HTMLInputElement | null>
  onCloseArchive: () => void
  onStartCapture: () => void
  onSelectEntity: (id: string) => void
  onBeginRename: (entity: Entity) => void
  onRenameDraft: (value: string) => void
  onCommitRename: (id: string) => void
  onCancelRename: (entity: Entity) => void
  onEntityDraftChange: (patch: Partial<EntityDraft>) => void
  onCancelDraft: () => void
  onConfirmDraft: () => void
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
    renamingId,
    renameDraft,
    renameInputRef,
    draftNameRef,
    onCloseArchive,
    onStartCapture,
    onSelectEntity,
    onBeginRename,
    onRenameDraft,
    onCommitRename,
    onCancelRename,
    onEntityDraftChange,
    onCancelDraft,
    onConfirmDraft
  } = props

  return (
    <aside className="entities-column">
      <header className="entities-header">
        {archiveOpen ? (
          <>
            <h2>Archive</h2>
            <Button variant="ghost" className="header-done" onClick={onCloseArchive}>
              Done
            </Button>
          </>
        ) : (
          <>
            <h2>Entities</h2>
            <IconButton
              disabled={busy || digesting}
              aria-label="Capture current tab as entity"
              title="Capture current tab"
              onClick={onStartCapture}
            >
              <svg
                className="icon-asterisk"
                width="14"
                height="14"
                viewBox="0 0 14 14"
                aria-hidden="true"
              >
                <g
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                >
                  <path d="M7.15 1.35 L6.9 4.85" />
                  <path d="M7.05 9.05 L6.8 12.55" />
                  <path d="M1.45 6.9 L4.95 7.2" />
                  <path d="M9.0 6.8 L12.5 7.15" />
                  <path d="M3.05 2.95 L5.35 5.45" />
                  <path d="M8.7 8.5 L11.15 11.2" />
                  <path d="M11.0 3.15 L8.45 5.35" />
                  <path d="M5.55 8.55 L2.9 10.95" />
                </g>
              </svg>
            </IconButton>
          </>
        )}
      </header>

      {archiveOpen && !draftOpen ? (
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

      {presenceStatus && !draftOpen ? (
        <p className="presence-status" aria-live="polite">
          {presenceStatus}
        </p>
      ) : null}

      <div className="entity-list">
        {visibleEntities.length === 0 && !draftOpen ? (
          <div className="empty">
            {archiveOpen
              ? 'Archive is empty. Archive an entity from its dossier page.'
              : 'Open a page, then press + to capture it as an entity.'}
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
    </aside>
  )
}
