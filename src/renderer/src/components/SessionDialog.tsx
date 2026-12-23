import { useEffect, useState } from 'react'
import { Check, FileLock2, Save } from 'lucide-react'

type Props =
  | {
      mode: 'save'
      onConfirm: (password: string | undefined) => void
      onCancel: () => void
    }
  | {
      mode: 'password'
      fileName: string
      wrongPassword: boolean
      onConfirm: (password: string) => void
      onCancel: () => void
    }

/** Asks how to save a session file, or the password to open a protected one. */
export default function SessionDialog(props: Props) {
  const [protect, setProtect] = useState(false)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') props.onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [props])

  const saveBlocked = props.mode === 'save' && protect && (!password || password !== repeat)

  const submit = (): void => {
    if (props.mode === 'save') {
      if (saveBlocked) return
      props.onConfirm(protect ? password : undefined)
    } else if (password) {
      props.onConfirm(password)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={props.onCancel}>
      <form
        className="modal narrow"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="modal-preview">
          {props.mode === 'save' ? <Save size={22} /> : <FileLock2 size={22} />}
          <div className="preview-text">
            <span className="preview-name">
              {props.mode === 'save' ? 'Save session' : 'Password needed'}
            </span>
            <span className="preview-sub">
              {props.mode === 'save'
                ? 'Terminals, settings, output and running programs, in one .agentdeck file.'
                : props.fileName}
            </span>
          </div>
        </div>

        {props.mode === 'save' ? (
          <>
            <label className="check">
              <input type="checkbox" checked={protect} onChange={(e) => setProtect(e.target.checked)} />
              <span className="check-box">
                <Check size={12} strokeWidth={3} />
              </span>
              Protect with a password (encrypts the file)
            </label>
            {protect && (
              <>
                <div className="field">
                  <label htmlFor="s-pass">Password</label>
                  <input
                    id="s-pass"
                    type="password"
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="s-pass2">Repeat password</label>
                  <input
                    id="s-pass2"
                    type="password"
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value)}
                  />
                </div>
                <p className="hint">
                  {repeat && password !== repeat
                    ? 'The passwords are different.'
                    : 'There is no way to open the file without this password.'}
                </p>
              </>
            )}
            {!protect && (
              <p className="hint">
                Terminal output can contain tokens or passwords. Protect the file if you will share it
                or keep it in the cloud.
              </p>
            )}
          </>
        ) : (
          <div className="field">
            <label htmlFor="o-pass">Password</label>
            <input
              id="o-pass"
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {props.wrongPassword && <p className="hint">Wrong password, try again.</p>}
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="secondary" onClick={props.onCancel}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={saveBlocked}>
            {props.mode === 'save' ? 'Choose where to save' : 'Open'}
          </button>
        </div>
      </form>
    </div>
  )
}
