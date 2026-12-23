import { useEffect, useState } from 'react'
import type { TerminalConfig } from '../../../shared/types'
import { FolderOpen } from 'lucide-react'
import { COLORS, PRESETS } from '../constants'
import { ICON_NAMES, IconTile, TERMINAL_ICONS } from '../icons'

interface Props {
  mode: 'new' | 'edit'
  initial: TerminalConfig
  onSave: (config: TerminalConfig, restart: boolean) => void
  onCancel: () => void
}

export default function EditDialog({ mode, initial, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState<TerminalConfig>(initial)
  const set = <K extends keyof TerminalConfig>(k: K, v: TerminalConfig[K]): void =>
    setDraft((d) => ({ ...d, [k]: v }))

  const launchChanged = draft.cwd !== initial.cwd || draft.command !== initial.command

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const browse = async (): Promise<void> => {
    const dir = await window.api.pickFolder(draft.cwd)
    if (dir) set('cwd', dir)
  }

  const submit = (restart: boolean): void => {
    if (!draft.name.trim()) return
    onSave({ ...draft, name: draft.name.trim(), command: draft.command.trim() }, restart)
  }

  return (
    <div className="modal-backdrop" onMouseDown={onCancel}>
      <form
        className="modal"
        style={{ '--accent': draft.color } as React.CSSProperties}
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          submit(mode === 'edit' && launchChanged)
        }}
      >
        <div className="modal-preview">
          <IconTile icon={draft.icon} color={draft.color} size="lg" />
          <div className="preview-text">
            <span className="preview-name">{draft.name || 'Untitled'}</span>
            <span className="preview-sub">{mode === 'new' ? 'New terminal' : 'Edit terminal'}</span>
          </div>
        </div>

        {mode === 'new' && (
          <div className="field">
            <label>Start from</label>
            <div className="presets">
              {PRESETS.map((p) => (
                <button
                  type="button"
                  key={p.label}
                  className={draft.command === p.command ? 'selected' : ''}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      icon: p.icon,
                      color: p.color,
                      name: p.name,
                      command: p.command
                    }))
                  }
                >
                  <IconTile icon={p.icon} color={p.color} size="sm" />
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="f-name">Name</label>
          <input
            id="f-name"
            autoFocus
            value={draft.name}
            placeholder="e.g. Claude · Project X"
            onChange={(e) => set('name', e.target.value)}
          />
        </div>

        <div className="field">
          <label>Color</label>
          <div className="swatches">
            {COLORS.map((c) => (
              <button
                type="button"
                key={c}
                className={'swatch' + (draft.color === c ? ' selected' : '')}
                style={{ background: c }}
                onClick={() => set('color', c)}
                aria-label={c}
              />
            ))}
          </div>
        </div>

        <div className="field">
          <label>Icon</label>
          <div className="icons">
            {ICON_NAMES.map((name) => {
              const Icon = TERMINAL_ICONS[name]
              return (
                <button
                  type="button"
                  key={name}
                  title={name}
                  className={draft.icon === name ? 'selected' : ''}
                  onClick={() => set('icon', name)}
                >
                  <Icon size={17} />
                </button>
              )
            })}
          </div>
        </div>

        <div className="field">
          <label htmlFor="f-cwd">Folder</label>
          <div className="row">
            <input id="f-cwd" value={draft.cwd} onChange={(e) => set('cwd', e.target.value)} />
            <button type="button" className="secondary" onClick={browse}>
              <FolderOpen size={15} /> Browse
            </button>
          </div>
        </div>

        <div className="field">
          <label htmlFor="f-cmd">Startup command</label>
          <input
            id="f-cmd"
            value={draft.command}
            placeholder="Leave empty for a plain shell, e.g. claude or npm run dev"
            onChange={(e) => set('command', e.target.value)}
          />
        </div>

        {mode === 'edit' && launchChanged && (
          <p className="hint">Folder and command changes take effect when the terminal restarts.</p>
        )}

        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onCancel}>
            Cancel
          </button>
          {mode === 'edit' && launchChanged && (
            <button type="button" className="secondary" onClick={() => submit(false)}>
              Save, restart later
            </button>
          )}
          <button type="submit" className="primary">
            {mode === 'new' ? 'Create' : launchChanged ? 'Save & restart' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  )
}
