# Status

24. 12. 2026: prototype of three tables.

- Done: drawing a row by finger (turns round off on their own, a branch can leave any domino), limited dominoes, push by tapping the start domino or the Push button, the worked-out fall with clacks, brass bells that swing, glow and spark, stars by par, coins, confetti; title with level tiles, pause (resume, restart, settings, main menu), settings (sound, language), undo, restart, keyboard (Z, R, Space, Esc); tutorial hand on table 1.
- Levels: 1 straight to one bell, 2 needs a fork for two bells round a box, 3 three bells round two piles of books.
- Next if Petr likes it: new elements per world (bridges, stairs, timed gates, lamps), a level generator proved by a solver, 150 levels, daily chain, domino skins, CrazyGames/Poki adapters.

24. 12. 2026 (later): Petr rejected the top-down look; he likes the 3D form of Domino Architect 3D (App Store). Rebuilt the look as a 3D toy town: oak table, felt mat with a ribbon, wooden houses and trees around, lacquered rainbow dominoes, toys as targets (bell, street lamp, windmill), orbit and pinch, a follow camera with slow motion at each toy, replay from the result card, a realistic collapse (each domino comes to rest on the next). Competitors noted: Domino Architect 3D (App Store), Clickety Clack (three.js, own website).

25. 12. 2026: Petr rejected the toy town too ("far from Domino Architect 3D"); last chance. Rebuilt as a photoreal table: Poly Haven Cayley Interior HDRI as room and light, Oak Veneer 01 table, painted matte dominoes with contact shadows, brass desk bells, books, depth of field, levels 1.6x larger.

## 25. 12. 2026
- Campaign: 200 generated, solver-proved levels in 10 worlds (docs/campaign-plan.json → tools/levels.ts → src/content/levels.json).
- Each world has its own AI room backdrop and Poly Haven table; elements: fixed pieces, glass, numbered bells, gong.
- Portrait camera lower (pitch 0.56) so the room shows; fixed pieces now charcoal.
- `tools/worlds.ts`: one still per world. All checks pass (lint, typecheck, test 8/8, build, e2e 2/2).
- Waiting: Petr's approval of the world looks; name; later the bigger elements (switches, marble run, ramps).
