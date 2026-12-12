# Technical Spec v3 Milestone Checkpoint

Updated 2026-12-08.

## Milestones 1–8

| # | Checkpoint | Result |
|---|---|---|
| 1 | Scaffold | Vite, TypeScript, Canvas2D, Preact HUD, Vitest, ESLint, npm scripts, and keyed assets are in place. |
| 2 | Data pipeline | Pinned OpenMoji 17.0.0 catalog imports 4,233 emojis; runtime JSON and SVGs are checked in. Latest import reported zero taxonomy items needing review and zero color analysis failures. |
| 3 | Core engines | Timer, hitbox, seeded RNG, event bus, state machine, and centralized config are implemented and tested. |
| 4 | Base round | Playable round with Hearts, Souls, target queue, shrink, ambient spirits, catalog scanner, and Bad End. |
| 5 | Cult mechanics | Fecundity, Girly-Pop, OddOut, scanner clue/flash, Pinball scoring/drain, and e👁esp👁 corruption are implemented. Round effects compose; Fecundity + Girly-Pop is covered for Souls and shared expiry. |
| 6 | Campaign, shop, bosses | Five-round cult campaign, one shared banked-Soul wallet, Dud-only shop, grouped modifier stacks, intruder-bound temporary hazards, persistent run hazards, and boss encounter timing are reachable from the app. Cthulhu coral is Phase 2 only; emoji tentacles refresh every second and bind to a clearable Heart marker. |
| 7 | Gauntlet & Azathoth | Final Stage is reachable after a cult boss. Cult effects stack across six rounds; Azathoth has three timed phases and True Ending gates. |
| 8 | Art manifest & endings | Manifest includes cult/boss/protagonist compositions, all specified ending compositions, UI, and marked FX placeholders. Debug gallery and registry swap/coverage checks are available. |

## Explicit content limits

- Dud Boon and Dud Hazard are deliberately inert. No authored Boon/Hazard catalog or dialogue was added.
- The pinned OpenMoji catalog does not contain `1F9D1-200D-1F91D` (the listed People Holding Hands component). The manifest preserves it as an unresolved placeholder rather than substituting another asset.
- Some boss mechanics and final-stage transitions are represented by hooks/state models rather than bespoke board effects or polished scenes.
- Ambient spirit density remains the O-06 playtest value in `GameConfig`; it is configurable.
- Milestone 9 owner triage and authored content are outside the requested range.

## Verification

Latest verification: `npm run build`, `npm run typecheck`, and `npm test` pass. The suite has 87 tests.
