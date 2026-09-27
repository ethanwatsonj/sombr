import { useEffect, useState } from 'react'
import type { Entity, EntityAiProfile, EntityType } from '../../../../preload/index'
import { Button, Input, Textarea } from '@renderer/ui'

export type EntityEditPanelProps = {
  entity: Entity
  profile: EntityAiProfile | null | undefined
  busy: boolean
  linkUrl: string
  linkLabel: string
  onLinkUrl: (v: string) => void
  onLinkLabel: (v: string) => void
  onType: (type: EntityType | null) => void
  onDescription: (description: string) => void
  onAddLink: () => void
  onRemoveLink: (id: string) => void
  onOpenLink: (url: string) => void
  onDone: () => void
}

export function EntityEditPanel(props: EntityEditPanelProps): React.JSX.Element {
  const {
    entity,
    profile,
    busy,
    linkUrl,
    linkLabel,
    onLinkUrl,
    onLinkLabel,
    onType,
    onDescription,
    onAddLink,
    onRemoveLink,
    onOpenLink,
    onDone
  } = props

  const [descDraft, setDescDraft] = useState(entity.description)

  useEffect(() => {
    setDescDraft(entity.description)
  }, [entity.id, entity.description])

  return (
    <div className="entity-draft entity-sidebar-edit">
      <div className="entity-draft-title">Edit · {entity.name}</div>

      <label className="field">
        <span>Type</span>
        <select
          value={entity.type ?? ''}
          onChange={(e) => {
            const v = e.target.value
            onType(v === '' ? null : (v as EntityType))
          }}
          disabled={busy}
        >
          <option value="">No type</option>
          <option value="person">Person</option>
          <option value="project">Project</option>
          <option value="area">Area</option>
        </select>
      </label>

      <label className="field">
        <span>Capture digest</span>
        <Textarea
          className="entity-digest-input"
          value={descDraft}
          onChange={(e) => setDescDraft(e.target.value)}
          onBlur={() => {
            if (descDraft !== entity.description) onDescription(descDraft)
          }}
          rows={4}
          disabled={busy}
          placeholder="Digest from + capture — used as AI input…"
        />
      </label>

      {profile?.facts && profile.facts.length > 0 ? (
        <div className="field">
          <span>Facts</span>
          <ul className="entity-facts">
            {profile.facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {profile?.presence && profile.presence.length > 0 ? (
        <div className="field">
          <span>Notable presence</span>
          <ul className="entity-facts">
            {profile.presence.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="field">
        <span>Links</span>
        {entity.links.length === 0 ? (
          <p className="field-hint">No links yet.</p>
        ) : (
          <ul className="link-list entity-page-links">
            {entity.links.map((link) => (
              <li key={link.id}>
                <div className="link-meta">
                  <span className="link-label">{link.label || 'Link'}</span>
                  <button
                    type="button"
                    className="link-url"
                    title={link.url}
                    onClick={() => onOpenLink(link.url)}
                  >
                    {link.url}
                  </button>
                </div>
                <button
                  type="button"
                  className="ghost"
                  disabled={busy}
                  onClick={() => onRemoveLink(link.id)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="link-add">
          <Input
            value={linkLabel}
            onChange={(e) => onLinkLabel(e.target.value)}
            placeholder="Label (optional)"
            disabled={busy}
          />
          <Input
            value={linkUrl}
            onChange={(e) => onLinkUrl(e.target.value)}
            placeholder="https://…"
            disabled={busy}
          />
          <Button
            variant="outline"
            disabled={busy || !linkUrl.trim()}
            onClick={onAddLink}
          >
            Add link
          </Button>
        </div>
      </div>

      <div className="entity-draft-actions">
        <Button variant="ghost" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  )
}
