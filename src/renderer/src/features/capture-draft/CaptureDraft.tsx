import type { RefObject } from 'react'
import type { EntityType } from '../../../../preload/index'
import type { EntityDraft } from '@renderer/lib/entity-helpers'
import { Button, Input, Textarea } from '@renderer/ui'

export type CaptureDraftProps = {
  busy: boolean
  digesting: boolean
  digestError: string | null
  entityDraft: EntityDraft
  draftNameRef: RefObject<HTMLInputElement | null>
  onEntityDraftChange: (patch: Partial<EntityDraft>) => void
  onCancelDraft: () => void
  onConfirmDraft: () => void
}

export function CaptureDraft(props: CaptureDraftProps): React.JSX.Element {
  const {
    busy,
    digesting,
    digestError,
    entityDraft,
    draftNameRef,
    onEntityDraftChange,
    onCancelDraft,
    onConfirmDraft
  } = props

  return (
    <div className="entity-draft">
      <div className="entity-draft-title">Capture draft</div>
      {digesting ? <p className="field-hint">Reading current tab…</p> : null}
      {digestError ? <p className="draft-error">{digestError}</p> : null}
      {!digesting && entityDraft.pageTitle ? (
        <p className="field-hint draft-source">
          From: {entityDraft.pageTitle}
          {entityDraft.digestMode
            ? ` · ${entityDraft.digestMode === 'heuristic' ? 'heuristic' : 'AI'}`
            : ''}
        </p>
      ) : null}
      <label className="field">
        <span>Name</span>
        <Input
          ref={draftNameRef}
          value={entityDraft.name}
          onChange={(e) => onEntityDraftChange({ name: e.target.value })}
          disabled={busy || digesting}
        />
      </label>
      <label className="field">
        <span>Type</span>
        <select
          value={entityDraft.type ?? ''}
          onChange={(e) => {
            const v = e.target.value
            onEntityDraftChange({
              type: v === '' ? null : (v as EntityType)
            })
          }}
          disabled={busy || digesting}
        >
          <option value="">No type</option>
          <option value="person">Person</option>
          <option value="project">Project</option>
          <option value="area">Area</option>
        </select>
      </label>
      <label className="field">
        <span>Link (capture hook)</span>
        <Input
          value={entityDraft.linkUrl}
          onChange={(e) => onEntityDraftChange({ linkUrl: e.target.value })}
          disabled={busy || digesting}
          placeholder="https://…"
        />
      </label>
      <label className="field">
        <span>Breakdown</span>
        <Textarea
          value={entityDraft.summary}
          onChange={(e) => onEntityDraftChange({ summary: e.target.value })}
          rows={4}
          disabled={busy || digesting}
          placeholder="What this page appears to be…"
        />
      </label>
      {entityDraft.candidateCount > 0 ? (
        <p className="field-hint">
          {entityDraft.candidateCount} presence link
          {entityDraft.candidateCount === 1 ? '' : 's'} spotted — will scan on confirm.
        </p>
      ) : null}
      <div className="entity-draft-actions">
        <Button variant="ghost" disabled={busy || digesting} onClick={onCancelDraft}>
          Cancel
        </Button>
        <Button
          variant="submit"
          disabled={busy || digesting || !entityDraft.name.trim()}
          onClick={onConfirmDraft}
        >
          Confirm
        </Button>
      </div>
    </div>
  )
}
