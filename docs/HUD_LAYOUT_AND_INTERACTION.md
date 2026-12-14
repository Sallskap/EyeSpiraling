# HUD layout and interaction

## Current DOM and positioning

- The Ritual Chamber is `.field-column`, a direct grid item inside `.game-layout`. Its drag grip is in `.field-meta`; the drag ref is on the whole field column. `RitualCanvas` captures pointers for gameplay, but it does not invoke the dock drag handler. Dragging the grip applies CSS `translate` to only the field column. Because translate is visual and does not reflow the grid, its original grid slot remains reserved; the field column is not a parent of Vital Signs, Contract, Patron, or the footer.
- Other page HUD panels are normal-flow children of `.game-shell`, `.game-layout`, or `.side-panel`; the dock hook makes statically positioned panels relative and translates them. These panels naturally follow document scrolling.
- Single scanner cards use fixed positioning; multi-target cards are relative children of the fixed `.scanner-stack`. Scanner panels are therefore viewport anchored and stay above the page HUD. The menu is inside a fixed backdrop and uses viewport coordinates too.
- The prior dock hook used viewport measurements for every panel. Its mutation observer tried to preserve a fixed viewport point whenever a panel moved after a DOM mutation. That conflicted with normal document scrolling and could clamp page panels to viewport bounds. This coordinate mismatch caused the scroll locking/jumping symptom; there was no CSS sticky rule or parent drag coupling between the Chamber and other HUD panels.
- Page HUDs were still grid/flex flow items (`position: relative`), so dragging only applied the CSS individual `translate` property while leaving the original layout slot behind. The slot reservation is intentional so sibling panels do not reflow, but it made the visual drag depend on a separate CSS transform property and left page pointer movement calculated by combining client deltas with scroll deltas. Dragging now uses document pointer coordinates on every event and applies an explicit `translate3d(...)` transform to the panel itself; its siblings keep their own anchors and layout positions.
- The existing global keyboard listener handled Pinball flippers only, and returned immediately when Pinball was absent. No Escape handler opened or closed the menu.

## Current behavior

- Page HUD drag, edge snapping, clamping, and saved positions use document coordinates. Scroll does not change a panel's document position, so panels move naturally with the page; phase/layout reflow preserves the document anchor.
- Scanners and the menu overlay use viewport coordinates. Scanner drag remains independent of page scroll, and scanner z-index remains above HUD panels.
- Dock positions are stored under versioned keys, restored against the current document or viewport bounds, and clamped before applying. Prior saved viewport positions are migrated safely.
- Page panels use their own drag translation and active-drag z-index, above sibling HUD panels while remaining below the scanner layer. On release, proximity to a visible viewport edge is converted into the corresponding document-space edge position; other releases retain their document position within document bounds.
- The menu and other full-screen menu dialogs use a fixed, pointer-blocking backdrop at z-index 10000. This sits above page HUDs, scanners, and fixed notices, and blurs the covered UI with a backdrop filter. The scanner layer remains at z-index 200 during normal play, above page HUDs but below modal backdrops.
- Dragging starts only on each panel's grip. Touch-action suppression applies during the drag; the Chamber canvas keeps its gameplay pointer capture and remains outside the dock drag handler.
- Escape opens or closes the menu, closes the Gallery/Homecoming setup first when those overlays are open, and leaves Escape behavior intact for text entry controls and required Vault Lock selection.
