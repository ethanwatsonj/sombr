import type { CollectFinding, Entity, EntityAiProfile, EntityLink, EntityType, PageDigest } from '../../../preload/index'

export type ReaderState =
  | null
  | {
      title: string
      byline: string
      contentHtml: string
      url: string
    }
  | { error: string; title: string; url: string }

export type EntityDraft = {
  name: string
  type: EntityType | null
  summary: string
  linkUrl: string
  linkLabel: string
  pageTitle: string
  digestMode: 'heuristic' | 'ai' | 'gemini' | null
  candidateCount: number
}

export type ProfileUiState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; profile: EntityAiProfile; aiConfigured: boolean }
  | { status: 'error'; message: string; profile?: EntityAiProfile | null }

export type QuickLinkKind =
  | 'linkedin'
  | 'youtube'
  | 'x'
  | 'github'
  | 'substack'
  | 'portfolio'
  | 'other'

export const QUICK_LINK_ORDER: QuickLinkKind[] = [
  'linkedin',
  'youtube',
  'x',
  'github',
  'substack',
  'portfolio',
  'other'
]

export const QUICK_LINK_LABELS: Record<QuickLinkKind, string> = {
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  x: 'X',
  github: 'GitHub',
  substack: 'Substack',
  portfolio: 'Portfolio',
  other: 'Link'
}

export function typeLabel(type: EntityType | null): string {
  if (type === 'person') return 'Person'
  if (type === 'project') return 'Project'
  if (type === 'area') return 'Area'
  return 'Untyped'
}

export function classifyLink(url: string): QuickLinkKind {
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    host = url.toLowerCase()
  }
  if (/(^|\.)linkedin\.com$/.test(host)) return 'linkedin'
  if (/(^|\.)youtube\.com$/.test(host) || /(^|\.)youtu\.be$/.test(host)) return 'youtube'
  if (/(^|\.)x\.com$/.test(host) || /(^|\.)twitter\.com$/.test(host)) return 'x'
  if (/(^|\.)github\.com$/.test(host)) return 'github'
  if (/(^|\.)substack\.com$/.test(host)) return 'substack'
  if (
    /portfolio|read\.cv|notion\.site|about\.me|carrd\.co|behance\.net|dribbble\.com/i.test(
      host
    ) ||
    /\/(portfolio|about|work|projects)\b/i.test(url)
  ) {
    return 'portfolio'
  }
  return 'other'
}

export function wireKicker(kind: CollectFinding['kind']): string {
  if (kind === 'created') return 'New work'
  if (kind === 'about') return 'About them'
  if (kind === 'presence') return 'On the internet'
  return 'Note'
}

export function deckFromEntity(
  entity: Entity,
  profile: EntityAiProfile | null | undefined
): string {
  const blurb = profile?.blurb?.trim()
  if (blurb) return blurb
  const desc = entity.description.trim()
  if (!desc) return ''
  const first = desc.split(/\n+/).map((l) => l.trim()).find(Boolean) || ''
  return first.length > 220 ? `${first.slice(0, 217)}…` : first
}

export function sortQuickLinks(links: EntityLink[]): EntityLink[] {
  return [...links].sort((a, b) => {
    const ka = QUICK_LINK_ORDER.indexOf(classifyLink(a.url))
    const kb = QUICK_LINK_ORDER.indexOf(classifyLink(b.url))
    return ka - kb
  })
}

export function normalizeUrl(raw: string): string {
  const t = raw.trim()
  if (!t) return ''
  if (/^https?:\/\//i.test(t)) return t
  if (/^www\./i.test(t)) return `https://${t}`
  return `https://${t}`
}

export function draftFromDigest(digest: PageDigest): EntityDraft {
  return {
    name: digest.name || digest.title || 'Untitled',
    type: digest.type,
    summary: digest.summary,
    linkUrl: digest.linkUrl || digest.url,
    linkLabel: digest.linkLabel || '',
    pageTitle: digest.title,
    digestMode: digest.mode,
    candidateCount: digest.candidateLinks?.length ?? 0
  }
}

export const emptyDraft = (): EntityDraft => ({
  name: 'Untitled',
  type: null,
  summary: '',
  linkUrl: '',
  linkLabel: '',
  pageTitle: '',
  digestMode: null,
  candidateCount: 0
})

export function formatGeneratedAt(iso: string): string {
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
