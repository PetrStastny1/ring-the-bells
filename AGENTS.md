# Topple Town (prototype)

Use the user's development rules. Standalone TypeScript + Vite + three.js HTML5 logic game for CrazyGames and Poki, no backend, accounts or database. Concept: /mnt/user-data/outputs/10-novych-her.md, section 4.3. Drag a finger from a domino to stand a row, tap the start domino (or Push) and the chain must ring every bell; fewer dominoes, more stars. State: docs/STATUS.md.

## Structure

- `src/game/logic/`: pure deterministic rules. `board.ts` (placement, strokes, collisions, stars), `topple.ts` (the fall worked out in advance: who falls when, which bells ring), `levels.ts`, `solutions.ts` (reference solutions; the tests prove every level). No DOM, no time, no randomness.
- `src/render/scene.ts`: three.js table, dominoes, bells, books, effects. Reads the board, never changes it.
- `src/ui/app.ts`: screens, HUD, input and game state. `src/ui/icons.ts`: Lucide (ISC) inlined.
- `src/audio.ts`: synthesised Web Audio. `src/save.ts`: versioned localStorage save.
- `src/i18n/en.json`, `cs.json`: player-facing text, English default.
- `src/styles/tokens.css`: the only source of colours, type, spacing and motion.
- `tools/shots.ts`: stills of a level being solved.

Run npm run lint, npm run typecheck, npm test, npm run build and npm run test:e2e before handoff. E2E port from `E2E_PORT` (default 43671), Chrome from `CHROME_PATH`. Stop your own vite dev server first.
