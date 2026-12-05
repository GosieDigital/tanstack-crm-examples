// UI SDK registers `--available-height` and `--available-width` with
// `CSS.registerProperty({ inherits: false })` the first time one of its
// popups mounts. The registration covers the whole page and is permanent.
// Base UI sets these variables on its Positioner, and the shadcn Select and
// DropdownMenu popups read them by inheritance (`max-h-(--available-height)`).
// Without inheritance those popups lose their max-height.
//
// The installed UI SDK docs prescribe this fix (Combobox › Styling ›
// ComboboxContent, `--available-height`): "A page that needs them to inherit
// calls it first, with `inherits: true`." A registration cannot be changed
// later, so this module must run before any UI SDK part mounts. `__root.tsx`
// imports it first. UI SDK content sets the variables on itself, so it does
// not need them to be uninherited.

const NAMES = ["--available-height", "--available-width"] as const

if (typeof CSS !== "undefined" && "registerProperty" in CSS) {
  for (const name of NAMES) {
    try {
      CSS.registerProperty({ name, syntax: "*", inherits: true })
    } catch {
      // Already registered (module re-evaluated, e.g. by HMR).
    }
  }
}

export {}
