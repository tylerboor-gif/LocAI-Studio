# Browser evidence — fixture data, owner acceptance pending

Real Chromium screenshots of the actual LocAI app/components. `index.json`
records surface, theme, width, page errors and overflow observations. Data and
capture/voice operations are explicit fixtures; screenshots prove browser layout,
not macOS microphones, MLX, voice quality, power use or owner acceptance.

Run only against the dedicated fixture launcher (no real voice data):

1. `node docs/build-contract/v6.8.6.1/screens/fixture-launcher.mjs`
2. In another terminal, `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5179 --strictPort`
3. With Playwright available outside the app dependencies:
   `NODE_PATH=<tools>/node_modules node docs/build-contract/v6.8.6.1/screens/capture.cjs http://127.0.0.1:5179`
   Chromium defaults to `/usr/bin/chromium`; override `CHROMIUM_PATH` if needed.
4. Stop both servers afterwards. No test infrastructure or app dependencies change.

The capture script refuses a non-fixture TTS service before seeding/clearing its
throwaway fixture voices. It uses a scripted scribe transport and fixed meeting
text, and creates minutes through the production project/delivery path. Popovers,
Full/Mini composer strips and studio/settings sections are the real app controls.
Images crop to the visible part of a scroll surface; the last smoke row is also
captured separately. Studio sections are individual captures rather than a tall
image of offscreen content clipped by a scroll container.

Both themes and 1440/800/390 widths are covered, plus reduced motion. Long voice
names truncate with full titles. The new studio temporarily reclaims the left
navigation column only below 600px while it is open; returning to TAI Companion
restores that column. This keeps the new controls usable without horizontal page
or studio overflow. Other app surfaces retain the existing narrow-shell layout.

This cloud Chromium sometimes takes the existing still-network fallback after
its four-second WebGL first-frame timeout. Such captures are explicitly browser
fallback evidence; distinct animated scribing state/power and actual Metal/audio
remain checks 6/10 on the owner's Mac. No fallback capture is acoustic or renderer
acceptance. Gate S remains pending regardless of these screenshots.
