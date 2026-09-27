import type { ComponentType } from 'react'
import { ButtonPage } from './pages/ButtonPage'
import { ColorsPage } from './pages/ColorsPage'
import { ExplodedAsteriskPage } from './pages/ExplodedAsteriskPage'
import { GettingStartedPage } from './pages/GettingStartedPage'
import { IconButtonPage } from './pages/IconButtonPage'
import { InputPage } from './pages/InputPage'
import { KitchenSinkPage } from './pages/KitchenSinkPage'
import { SurfacePage } from './pages/SurfacePage'
import { TextPage } from './pages/TextPage'
import { TextareaPage } from './pages/TextareaPage'
import { TypographyPage } from './pages/TypographyPage'

export type DsPageId =
  | 'kitchen-sink'
  | 'getting-started'
  | 'colors'
  | 'typography'
  | 'button'
  | 'icon-button'
  | 'input'
  | 'textarea'
  | 'surface'
  | 'text'
  | 'exploded-asterisk'

export type DsNavGroup = 'foundations' | 'components'

export type DsNavItem = {
  id: DsPageId
  label: string
  group?: DsNavGroup
  Page: ComponentType
}

export const DS_NAV: DsNavItem[] = [
  { id: 'kitchen-sink', label: 'Kitchen Sink', Page: KitchenSinkPage },
  { id: 'getting-started', label: 'Getting started', Page: GettingStartedPage },
  { id: 'colors', label: 'Colors', group: 'foundations', Page: ColorsPage },
  { id: 'typography', label: 'Typography', group: 'foundations', Page: TypographyPage },
  { id: 'button', label: 'Button', group: 'components', Page: ButtonPage },
  { id: 'icon-button', label: 'IconButton', group: 'components', Page: IconButtonPage },
  { id: 'input', label: 'Input', group: 'components', Page: InputPage },
  { id: 'textarea', label: 'Textarea', group: 'components', Page: TextareaPage },
  { id: 'surface', label: 'Surface', group: 'components', Page: SurfacePage },
  { id: 'text', label: 'Text', group: 'components', Page: TextPage },
  {
    id: 'exploded-asterisk',
    label: 'ExplodedAsterisk',
    group: 'components',
    Page: ExplodedAsteriskPage
  }
]

export const DEFAULT_DS_PAGE: DsPageId = 'kitchen-sink'

const BY_ID = Object.fromEntries(DS_NAV.map((item) => [item.id, item])) as Record<
  DsPageId,
  DsNavItem
>

export function getDsPage(id: DsPageId): DsNavItem {
  return BY_ID[id] ?? BY_ID[DEFAULT_DS_PAGE]
}

export const DS_GROUP_LABELS: Record<DsNavGroup, string> = {
  foundations: 'Foundations',
  components: 'Components'
}
