import type { AgentDeckApi } from '../../preload'

declare global {
  interface Window {
    api: AgentDeckApi
  }
}

export {}
