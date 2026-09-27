import { useEffect, useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Button, Input } from '@renderer/ui'

export function SettingsModal(props: {
  onClose: () => void
  onSaved: (configured: boolean) => void
}): React.JSX.Element {
  const { onClose, onSaved } = props
  const [apiKey, setApiKey] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [model, setModel] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [encryptionAvailable, setEncryptionAvailable] = useState(false)
  const [activeHint, setActiveHint] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void window.browserNotes
      .settingsGet()
      .then((s) => {
        if (cancelled) return
        setApiKey(s.apiKey)
        setBaseUrl(s.baseUrl)
        setModel(s.model)
        setEncryptionAvailable(s.encryptionAvailable)
        if (s.activeSource === 'env' && !s.apiKey) {
          setActiveHint(
            `Using env fallback (${s.activeModel || 'model'} @ ${s.activeBaseUrl || 'default'}). Saving a key here takes priority.`
          )
        } else if (s.configured && s.activeSource === 'settings') {
          setActiveHint(`Active: ${s.activeModel || 'model'} @ ${s.activeBaseUrl || 'default'}`)
        } else {
          setActiveHint(null)
        }
        setLoading(false)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : String(err))
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function save(): Promise<void> {
    setSaving(true)
    setError(null)
    try {
      const saved = await window.browserNotes.settingsSave({
        apiKey,
        baseUrl,
        model
      })
      onSaved(saved.configured)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="settings-overlay" />
        <Dialog.Popup className="settings-modal" aria-label="Settings">
          <header className="settings-modal-header">
            <Dialog.Title className="settings-modal-title">Settings</Dialog.Title>
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
          </header>

          <Dialog.Description className="settings-lead">
            Provider-agnostic AI credentials (OpenAI-compatible). Works with OpenAI, Gemini
            OpenAI-compat proxies, LM Studio, Ollama, and similar gateways.
          </Dialog.Description>

          {loading ? (
            <p className="field-hint">Loading…</p>
          ) : (
            <div className="settings-fields">
              <label className="field">
                <span>API key</span>
                <div className="settings-key-row">
                  <Input
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="sk-…, AQ.…, or AIza…"
                    disabled={saving}
                    className="h-8"
                  />
                  <Button
                    variant="ghost"
                    onClick={() => setShowKey((v) => !v)}
                    disabled={saving}
                  >
                    {showKey ? 'Hide' : 'Show'}
                  </Button>
                </div>
              </label>

              <label className="field">
                <span>Base URL (optional)</span>
                <Input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  spellCheck={false}
                  placeholder="https://api.openai.com/v1"
                  disabled={saving}
                  className="h-8"
                />
                <span className="field-hint">
                  Google AI Studio keys are auto-routed to Gemini. Leave Base URL blank or set a
                  custom OpenAI-compatible URL.
                </span>
              </label>

              <label className="field">
                <span>Model (optional)</span>
                <Input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  spellCheck={false}
                  placeholder="gpt-4o-mini or gemini-2.0-flash"
                  disabled={saving}
                  className="h-8"
                />
              </label>

              <p className="field-hint">
                {encryptionAvailable
                  ? 'API key is stored encrypted with the OS keychain (safeStorage).'
                  : 'OS encryption unavailable — key is stored in local settings JSON.'}
              </p>
              {activeHint ? <p className="field-hint">{activeHint}</p> : null}
              {error ? <p className="draft-error">{error}</p> : null}
            </div>
          )}

          <footer className="settings-modal-footer">
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              variant="submit"
              disabled={loading || saving}
              onClick={() => void save()}
            >
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </footer>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
