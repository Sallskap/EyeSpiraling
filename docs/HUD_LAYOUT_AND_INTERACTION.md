# HUD layout and interaction

## Position model

- HUD measurements use CSS pixels. The renderer uses `devicePixelRatio` only to scale the Ritual Canvas backing bitmap; it does not scale panel coordinates or sizes. Earlier visual differences came from mixed `vh` limits on the field and scanner cards, layered responsive rules, and two drag implementations (page transforms and scanner transforms) that resolved anchors differently.
- Page HUD panels (header, Ritual Chamber, Vital Signs, Contract, Patron, Pinball, and footer) use document coordinates and `position:absolute` relative to `.game-shell`. Each panel has a hidden placeholder in its original layout slot; moving an anchor changes only that panel and does not pull siblings with it. The panel moves with document scrolling.
- Scanner cards and the menu use viewport coordinates and `position:fixed`. Scanner keys use the target's stable entity id, so a card can be removed and later restored at its previous location. Scanner 1 renders as a root-level fixed panel so its layer is independent of Scanner 2+; Scanner 2+ stay in their own scanner stack. Scanners sit above page HUD panels during play and underneath the menu backdrop while it is open.
- Default anchors are measured from the responsive initial layout once, using CSS-pixel bounds. Panel typography and card widths use fixed CSS-pixel values with a narrow-viewport cap; the Ritual Chamber and Pinball board use fixed CSS-pixel heights by breakpoint. Scanner cards cap at 420 CSS pixels and share available vertical space only when multiple rows are needed. Ordinary laptop and desktop heights therefore do not stretch or shrink HUD cards through `vh` scaling.
- Each panel persists its anchor under a versioned key. Removing a panel does not remove its saved position. On re-add or reload, the saved coordinate is restored and clamped to the current document or viewport. Page panels keep their document anchor through phase updates; scanners keep their viewport anchor through scroll and target changes. Resize clamps only when the current bounds require it.

## Dragging, snapping, and collisions

- Dragging starts only on the panel's grip. Pointer movement for page panels is converted to document coordinates (`client + scroll`); scanner and menu movement stays in viewport coordinates. The active panel's actual `left` and `top` anchor is updated on every move, with no transient translate/transform layer.
- Release within 12 CSS pixels of an edge, or release after pushing past it, snaps that edge flush. An interior release retains the dropped point. All axes clamp to the relevant document or viewport bounds.
- The menu's **HUD COLLISION** checkbox is persisted in local storage and defaults to enabled. When enabled, a moved page HUD pushes overlapping page HUDs to the nearest free side; scanners and other viewport panels push within their own viewport group. Page and viewport groups never push one another. When disabled, panels in the same group may overlap freely.
- Collision resolution runs only after a panel is moved, so turning it on does not unexpectedly rearrange an existing layout. Pushed panels are independently anchored and saved, so removing and restoring one does not lose its location.
- The menu and full-screen dialogs use a blocking blurred backdrop above the ordinary scanner and page-HUD layers. Vital Signs is raised to layer 10001 above the backdrop, clear and interactive during the pause. Hovering or keyboard-focusing a Boon or Blight gives Scanner 1 that same layer; when the inspection ends it returns to layer 200 below the menu. Scanner 1 is rendered outside the Scanner 2+ stack so no parent stacking context can trap its inspection layer.
- Boon and Blight descriptions share one hover/focus preview path across Vital Signs and shop offers. The preview is available with the menu open or closed; menu state only determines whether Vital Signs itself is raised above the backdrop.
- During the TECH scanner flash window, forced category mode uses twice the image-mode duration after flash bonuses; Static Flicker's update delay remains separate from the flash duration.

## Regression coverage

`src/ui/useDraggableDock.test.ts` covers fixed CSS-pixel defaults, edge snap versus interior drop, clamping, page/viewport storage namespaces, re-add persistence, and collision push/overlap modes. `src/ui/BottomScanner.test.ts` covers scanner bounds across heights and target counts. `src/ui/hudLayering.test.ts` checks menu layering, Vital Signs visibility, and the collision setting wiring.

## TEST ritual setup shop

Selecting TEST initializes the round snapshot and Vital Signs, then displays **TEST · Shop** in the Contract panel before initial target/ambient spawning. The ritual timer stays frozen until **START RITUAL**. This panel replaces the ordinary offer/reroll/pick UI with single-copy free Boon/Blight add/remove controls and checkboxes for zero, one, or multiple active cult mechanics. TEST can reopen the same shop while its ritual is paused; continuing resumes the initialized field. The Patron Signal keeps TEST below Homecoming.

Homecoming setup uses a 0–100% elapsed-time slider instead of a last-50-seconds checkbox. Its readout updates remaining seconds against the full 100-second duration; the chosen timestamp initializes the timer and boss phase.

Chester's chess board and Paul's pool table use the shared dock system: drag the grip in each card header to reposition, snap, or separate the panel from overlapping HUD cards. Both cards use the standard dark HUD surface, border, label typography, and status text. Chess uses a compact square board with square cells and centered King/Queen symbols. Pool uses a triangular rack; its cue stick stays aligned to the aim line and moves backward as drag power rises. Pool aiming and shot input are handled on the table widget, including captured pointer movement during a drag.

When a selected cult or owned Boon/Blight adds a widget, its panel appears as a draggable preview before the first ritual or next round. The preview is the same mounted panel and saved dock position used during play, preventing a second instance at transition. TEST between-rounds return directly to the same slot-free TEST setup editor; Continue is immediately available and starts the next numbered round without a required-pick gate. The round counter shows `X / 5` for normal cults, `X / 6` for Homecoming, and `X / ∞` for TEST.
