import type { AtriumshellApi } from '../../preload'

declare global {
  interface Window {
    api: AtriumshellApi
  }
}

export {}
