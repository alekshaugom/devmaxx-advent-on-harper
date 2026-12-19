# Chimney Drop

Run the combined hub with `npm run dev` and open
[Day 19](http://localhost:10426/day/19/). [Play on Fabric](https://2026.devmaxx-advent.harperfabric.com/day/19/).

Choose a village, set a public nickname, and press Play. Tap the game, click Drop gift,
or press Space. A gift retains the sleigh’s horizontal velocity and accelerates downward.
Release just before the chimney reaches the sleigh. Tap or hold the right arrow to accelerate
and the left arrow to brake. The selected pace stays at ×1, ×1.2, ×1.4 or ×1.6.
The pace advances the simulation clock and multiplies the reward at release.
A delivery earns 100 points (150 for the center) × streak (up to 5) × speed (up to 1.6).
Each empty chimney breaks the streak and costs one life and 50 points, down to zero.
A missed gift and its empty chimney count once. The fifth empty chimney ends the run.

| Village | Speed (px/s) | Opening (px) | Average spacing (px) |
| --- | ---: | ---: | ---: |
| Snowy Suburbs | 73 | 40 | 124 |
| London | 96 | 30 | 80 |
| Shirakawa-go | 121 | 22 | 101 |

## Live scores

- The browser and Harper share the deterministic roof generator and drop calculation in
  `lib/game.js`. The server issues a seed and replays speed changes and checks ordered drop times against a 650 ms game-time cooldown.
  It calculates each score from scratch for the new drops and ignores client totals.
  This limits impossible scores but cannot prevent automated timing.
- Each browser keeps a random player key. A public hash identifies one player per village.
  A new run replaces that browser’s active run. The board shows current scores during play
  and personal bests afterward. Ties favor the earlier start.
- A single locked record in `advent_day19` bounds the demo to 50 active players and
  50 saved scores per village. Each connection receives a public snapshot after subscribing
  and again when the record changes. No drop times, seeds or credentials are streamed.
- A heartbeat every 12 seconds keeps an idle run active. After 40 seconds without an
  update, viewers stop showing the player as live. The next write settles the score.
  This design prioritizes a small consistent board and is not a large-scale ranking service.

Run `npm test` and `npm run test:integration` against the local hub. The Day 19
integration check uses two WebSocket observers and one reusable local test identity.

Press Start 2P and Space Grotesk are bundled under their respective SIL Open Font Licenses.
