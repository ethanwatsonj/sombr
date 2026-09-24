import type { BrowserNotesApi } from './index'

declare global {
  interface Window {
    browserNotes: BrowserNotesApi
  }
}

export {}
