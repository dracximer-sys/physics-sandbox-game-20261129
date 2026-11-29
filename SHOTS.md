# SHOTS.md — Screenshots of GRAVITY YARD

All screenshots are real renders of the game running in desktop Chrome
(headless), viewport **1280×720**, served locally (`node serve.ts`).
Each URL uses a `?shot=` mode that plays a scripted, seeded autopilot
and freezes one frame — so every screenshot reproduces exactly from
the same URL.

| File | URL | State shown |
| --- | --- | --- |
| `1-cover.jpg` | `http://localhost:8080/?shot=cover&seed=7` | **Cover.** The yard alive — the wrecker let go mid-swing toward the tower, the star on its shelf, the cart rolling, the full toolbar and HUD. |
| `2-collapse.jpg` | `http://localhost:8080/?shot=collapse&seed=7` | **Mid-collapse.** The crane's ball pulled back and released, swinging through the tower — crates flying. |
| `3-vehicle.jpg` | `http://localhost:8080/?shot=vehicle&seed=7` | **The cart mid-crossing.** The bridge scene: the cart rolls over the pinned-plank bridge across the gap, tower and crane behind it. |
| `4-build.jpg` | `http://localhost:8080/?shot=build&seed=7` | **Building.** Half a bridge laid and pinned, a crate mid-drop — the build toolbar and the yard at work. |

Notes:

- The first file by name (`1-cover.jpg`) is the cover.
- Each file must be ≤ 256 KiB, long side ≤ 1280 px, short side ≥ 480 px.
- Screenshots are saved as JPEG quality ~85 so they fit the size cap;
  they are never edited, cropped or composited.
- The `collapse` shot is earned, not staged: the crane's ball is pulled
  back and released by the game's own demo mode and the frame is taken
  200 steps later, mid-swing through the tower — the tower really is
  falling in that frame.
