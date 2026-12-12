# EyeSpiraling — Agent Instructions

## What this is
EyeSpiraling is an overstimulating I-Spy roguelite with round timers. Stack: TypeScript 5 + Vite, Canvas2D for the target field, React/Preact for HUD, deterministic FSM or XState for game state.

## Source of truth
- `docs/GAME_DESIGN_BIBLE.md` — gameplay rules, rule values, lore, endings. Wins on any gameplay conflict.
- `docs/TECHNICAL_SPEC.md` — architecture, interfaces, data pipeline, composition order, tests, milestones.
- `eyespiraling_boons_and_blights_spec_v3.md` — canonical Boon/Blight roster, names, scopes, tiers, prices, stack caps, and exact modifier mechanics; it governs modifier-specific conflicts in attached specs.
- Definitive owner answers in `docs/OPEN_QUESTIONS.md` override older provisional defaults and resolve the named questions.
- If neither doc settles a question, do NOT guess. Add it to `docs/OPEN_QUESTIONS.md`, use the provisional default from the spec's Appendix A, and mark the code `// OPEN-QUESTION O-xx`.

## Hard constraints
- Art: OpenMoji only (SVG/PNG). No custom sprites or generated art. All visuals go through `AssetRegistry` keys.
- Do not invent Boons or Hazards. Use only `IBoonModifier`, `IHazardModifier`, `IShopDraftStub`, `IModifierRegistry`. Fake modifiers live in test files only.
- Do not change the 9 x 26 x 12 taxonomy or add categories.
- Do not fabricate assets or metadata. If OpenMoji cannot be fetched, build the pipeline and report what the owner must supply.
- Preserve OpenMoji license/attribution (CC BY-SA 4.0) in `THIRD_PARTY_NOTICES.md`.
- Never silently classify ambiguous emoji; put them in the review report.
- Dialogue marked TODO stays a TODO stub.
- Code identifiers use `Nyarlathotep` spelling.

## Architecture rules
- Timers are decoupled from rendering. Round, shrink, physics, and minigame timers halt during shop, draft, and reset phases.
- Intruder refresh freezes only the round timer and that slot's shrink timer.
- Hitboxes stay at spawn size while visuals shrink. Targets have highest raycast priority.
- The grace buffer ABSORBS clicks (click absorbers); it never lets clicks fall through.
- All HUD minigames implement `IMinigameDrain`.
- Cult mechanics, boss behaviors, and overdrives are `IRoundEffect`s composed by `EffectStack`.
- All randomness goes through `ISeededRng`.
- All tunable values live in `GameConfig`.
- Gameplay code is free of rendering code and asset identifiers.

## Workflow
- One milestone at a time (spec Section 10). Do not start the next.
- Every rule with a number gets a unit test.
- Commands: `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run catalog`. All must pass before reporting done.
- End each milestone with a report: what changed, what is tested, what is not, open questions.
