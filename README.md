# EyeSpiraling

An overstimulating I-Spy roguelite built with TypeScript, Vite, Preact, and Canvas2D.

## Development

```sh
npm install
npm run dev
```

The game loads its checked-in OpenMoji catalog, starts a cult campaign, and runs the target field and scanner in Canvas2D. The standard campaign model has five rounds, Soul spending between rounds, Dud Boon/Hazard inventory, and a cult boss round. The first round starts with no shop, and the Dud items intentionally have no gameplay effect. The asset gallery previews the scene manifest and its OpenMoji compositions.

## Play and deploy

Run `npm install` and `npm run dev`, then open the local Vite address. Select a cult and click the scanner's target; ambient spirits cost Hearts, empty clicks are harmless, and the round ends when its timer expires. Excising targets earns Souls for the shop. The project is a static Vite app and can be deployed to Vercel with build command `npm run build` and output directory `dist`; it needs no server secrets.

## OpenMoji catalog

`npm run catalog` imports official OpenMoji **17.0.0** (pinned release tag) from the upstream repository when no local source tree is available. To use a supplied checkout or archive extraction, set `OPENMOJI_SOURCE_DIR=/path/to/openmoji` or pass `--source=/path/to/openmoji`. Required source files are `data/openmoji.json`, the color SVG tree (`color/svg/<hexcode>.svg`), and upstream `LICENSE.txt`. `npm run catalog -- --offline` skips the network and updates the review report with the missing source requirements. It preserves any existing catalog and writes an empty one only when no catalog exists yet.

Generated artifacts are `src/data/generated/emoji_catalog.json`, `emoji_review_report.json`, `emoji_category_summary.json`, and `color_cache.json`; the runtime copy is `public/data/emoji_catalog.json` and imported SVGs go to `public/assets/openmoji/`. Each emoji may have multiple primary and subcategory tags. Color tags combine visible SVG colors with explicit color words in the annotation and tags; multiple color tags also include `Multi-color`. Unresolved entries remain visible in the review report. The catalog is regenerated deterministically from the pinned release and mapping tables.

Available commands: `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run catalog`.
