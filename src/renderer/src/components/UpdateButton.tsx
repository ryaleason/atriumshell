import { useEffect, useState } from 'react'
import { ArrowDownToLine, RotateCw } from 'lucide-react'
import type { UpdateStatus } from '../../../shared/types'

/** Shows up in the title bar only when a newer version is out. */
export default function UpdateButton(): React.JSX.Element | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null)

  useEffect(() => {
    window.api.updateStatus().then((s) => s && setStatus(s))
    return window.api.onUpdateStatus(setStatus)
  }, [])

  if (!status || status.state === 'downloading') return null

  const ready = status.state === 'ready'
  return (
    <button
      className="update-btn"
      title={
        ready
          ? `Version ${status.version} is downloaded. Restart Atriumshell to use it; your terminals come back.`
          : `Version ${status.version} is out. Open the download page.`
      }
      onClick={() => window.api.installUpdate()}
    >
      {ready ? <RotateCw size={13} /> : <ArrowDownToLine size={13} />}
      {ready ? `Restart to update` : `Update ${status.version}`}
    </button>
  )
}
