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

## 25. 12. 2026 (later)
- Renamed to Ring the Bells (Petr's choice). Note: an older puzzle app "Ring the Bell" (ball and tiles, App Store/Play) exists; store pages should say "domino" in the subtitle.
- Antialiasing fixed (the composer had no MSAA), camera framing centred.
- Rewards: coins only in full on the first win (new stars +10, replays +5); chest every 5 levels, world chest every 20 with skins at 20, 60, 100, 140, 200; shop with 7 domino and 5 bell skins; daily table from the 20 levels before the frontier with a streak; double coins by rewarded ad; midgame ad every third win (portal builds only).
- Platform adapters copied from Chop Stack.
- All designer elements in except the later list: marble run (world 7), raised deck with ramp (world 9), two coloured starts with coloured bells (world 10), plus switch and barrier, tied bells and the giant domino. Each is post-hoc on the solver's row and proved by topple; logic tests cover each rule.
