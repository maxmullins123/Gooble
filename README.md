# Gooble — Hoop Club lobby and online team modes

## Run locally
Requires Node.js 18 or later. No third-party npm packages are required.

```sh
npm test
npm start
```

Open http://localhost:3000 on the computer running the server and select Hoop Club. The black lobby contains a player preview, saved builds, customization, game modes and private-room invites. Create a room, copy its code and have friends on the same running server join through Invite Friends. Matches start automatically when all slots are connected. Teams alternate by join order (slots 1, 3, 5 versus 2, 4, 6). Builds and appearance are saved in browser local storage, not a cloud account.

## Modes
- 1v1 AI: solo practice.
- 1v1 PVP: 2 players.
- 2v2 PVP: 4 players.
- 3v3 PVP: 6 players.

## Controls
Offense: WASD move, J crossover, double-tap J between the legs, K stepback, hold/release H to shoot, I directional pass. Passing chooses the closest teammate within a 60-degree cone of the held movement direction; if no movement keys are held, the player's facing direction is used. If no teammate is in that cone, the closest teammate overall is selected. No pass is available in 1v1. Pass accuracy and the Floor General badge influence pass speed. Defenders can intercept passes.
Defense: WASD move, H guard, J steal, K rebound, Space block.

## Online hosting and testing
This version uses a continuously running Node.js HTTP server, server-sent events and an in-memory server-authoritative simulation. Static-only hosting is insufficient. All players must connect to the same running server instance. Rooms expire and disappear on server restarts. No accounts, public matchmaking, text chat or voice chat are included. The project has not been publicly deployed. Internet latency and Chromebook FPS remain untested.

Unit tests cover movement, contest windows, scoring, ankle breakers, build validation and directional passes. Local 4- and 6-client HTTP integration tests verified room creation, state streaming, appearance synchronization and passing. Chromium in-memory HTML tests verified lobby rendering, creating builds, selecting appearance and starting CPU practice; direct browser navigation to the local server was blocked by an environment policy, so end-to-end multiplayer browser testing remains outstanding.

## Sprint, dunks, screens and rankings
- Hold Shift while moving with WASD to sprint (1.38× ordinary movement speed; not while guarding or charging a shot).
- Hold Shift and hold/release H near the basket (within 2.4 court units) to attempt a dunk. Requires at least 65 driving dunk and 50 vertical. Timing and defensive pressure still matter. Customize and preview two-hand, one-hand or tomahawk dunk poses in the Customization tab.
- Hold O while off-ball on the team in possession in 2v2/3v3 to set a screen. Standing screens briefly slow an opponent who contacts the screener; strength affects the duration. Hold O while moving with WASD to reposition a screen slowly; contact while moving causes a turnover. Screens are unavailable in solo/1v1 because there is no teammate to screen for.
- Select Ranked private match before creating a PVP room. The server records completed ranked matches only and adjusts each team's members using an Elo-style team rating. All profiles start at 800 RP. Rankings tab shows personal rating, wins/losses and the top 50 players with completed matches. Bronze <850, Silver 850–999, Gold 1000–1199, Diamond 1200–1399, Elite 1400–1599, Legend 1600+. Casual and AI matches do not affect ranking.
- Rankings are persisted to `rank-data.json` (or `RANK_FILE` environment variable) on the running server. The profile token is kept in browser local storage. This is not a full account system; clearing local storage loses access, and private-room win trading is not prevented. Public matchmaking, cross-server rankings and production anti-abuse controls are not implemented. Hosting needs a long-running server and persistent writable storage. No deployment has been performed.
- Verification: Node unit tests, 4/6-client local HTTP room tests, ranking API and rank persistence tests, Chromium in-memory lobby customization/dunk preview and solo sprint/dunk test passed. Full live browser multiplayer and Chromebook FPS remain unverified.

### Chasedown blocks
Sprint toward the hoop from behind an opponent using Shift + WASD, then press Space while their close-range shot is in the air. A chasedown requires 55+ Block, 50+ Vertical, sufficient running speed and a trailing approach. Block, Vertical, height and Rim Protector affect the reachable ball area; the jump must intersect the ball during its active timing window. This produces a separate running, one-arm block pose and a loose ball. Poster contests retain their own timing mechanic. Local AI may attempt chasedowns too. The server simulation controls online outcomes.

## Badge balance update
Active badge tiers now provide larger, cumulative boosts to shot timing, contested finishing, dribble moves, ball security, passing, contests, steals, block reach, poster defense and rebounding. Each tier adds 0.012 to the base shooting half-window and 2.5 percentage points to the non-green shot probability before other modifiers and caps. Free Throw Specialist and Post Footwork remain reserved for future modes. The builder describes the effect of every badge.

## Low-latency multiplayer update
- The authoritative simulation runs at 60 ticks per second, with 30 state updates per second.
- Input requests no longer wait for previous responses; the server orders and deduplicates input sequences.
- The local player uses bounded predictive movement with server corrections, and the HUD displays smoothed input request round-trip time.
- Run `PORT=3000 node test-network.js` while the local server is running for an input ordering test.
- Internet latency and browser performance still require live testing. Production requires a persistent Node.js process, streaming connections and durable storage for the rank data file. Use a nearby region and a single server instance unless a shared-state design is implemented.
