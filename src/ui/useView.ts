import type { ViewConfig, ViewTab } from '../domain/schema'
import { useChar } from '../state/store'

/** The saved display setup of a tab, for the open character. */
export function useView(tab: ViewTab) {
  const { c, update } = useChar()
  const cfg = c.viewSettings[tab]
  const edit = (fn: (v: ViewConfig) => void) => update((x) => void fn(x.viewSettings[tab]))
  return { cfg, edit }
}
