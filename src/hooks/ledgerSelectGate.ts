/** Lets App back-handler cancel ledger multi-select before leaving the tab. */

let cancelSelect: (() => void) | null = null

export function registerLedgerSelectCancel(fn: (() => void) | null) {
  cancelSelect = fn
}

/** @returns true if select mode was active and cancelled */
export function tryCancelLedgerSelect(): boolean {
  if (!cancelSelect) return false
  cancelSelect()
  return true
}
