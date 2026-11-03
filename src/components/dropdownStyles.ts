/** Shared popover panel under a `relative` trigger — keep all custom selects consistent. */
export const DROPDOWN_PANEL =
  'absolute top-full left-0 z-50 mt-1 max-h-60 w-full min-w-[120px] overflow-y-auto rounded-xl border border-[#d4d4cf]/50 bg-white py-1 shadow-md scrollbar-hide'

/** Narrow trigger (e.g. currency code) — left-aligned, intrinsic width. */
export const DROPDOWN_PANEL_COMPACT =
  'absolute top-full left-0 z-50 mt-1 max-h-60 min-w-[120px] overflow-y-auto rounded-xl border border-[#d4d4cf]/50 bg-white py-1 shadow-md scrollbar-hide'

/** Prefer right edge when the field sits on the trailing side of a row. */
export const DROPDOWN_PANEL_END =
  'absolute top-full right-0 left-auto z-50 mt-1 max-h-60 w-full min-w-[120px] overflow-y-auto rounded-xl border border-[#d4d4cf]/50 bg-white py-1 shadow-md scrollbar-hide'
