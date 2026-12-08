# The Remotion template

Source of truth: `/root/stacklm-advert` — a finished 57.2 s, 1920×1080, 30 fps StackLM advert with
five compositions and a full component library. Copy it; do not re-derive it.

## Compositions

| Composition | Size | Use |
| --- | --- | --- |
| `StackLMAdvert` | 1920×1080 | Master, 30 fps |
| `StackLMVertical` | 1080×1920 | Reels / Shorts / TikTok |
| `StackLMSquare` | 1080×1080 | Feed / carousel cover |
| `StackLMCut30` | 1920×1080 | 30-second cut |
| `StackLMCut15` | 1920×1080 | 15-second cut |
| `StackLMSmoke` | 480×270 | Fast low-res QA |

All share one `Advert.tsx` timeline; only the composition size and the `variant` change, so an edit
propagates to every format.

## Timeline (master)

| # | Scene | File | Frames | Start |
| --- | --- | --- | --- | --- |
| 1 | Hook — "Your business deserves to grow" | `S01Hook` | 150 | 0 |
| 2 | Problem — scattered, unanswered leads | `S02Problem` | 180 | 138 |
| 3 | Get online — website + mobile | `S03GetOnline` | 210 | 306 |
| 4 | Get found — search, maps, rank | `S04GetFound` | 210 | 504 |
| 5 | Get leads — pipeline dashboard | `S05GetLeads` | 210 | 702 |
| 6 | Automate — AI assistant + workflow | `S06AutomateWork` | 300 | 900 |
| 7 | Big picture — one connected system | `S07BigPicture` | 270 | 1188 |
| 8 | Brand — lockup, tagline, URL | `S08Brand` | 270 | 1446 |

Total 1716 frames = 57.2 s. Scenes overlap by 12 frames (8 in cuts) for crossfades;
`MotionBlurTransition` runs on every non-first scene and a `GlitchTransition` bridges the
paper→ink cut (S05→S06).

## Project structure

```
src/
  index.ts            entry (registerRoot)
  Root.tsx            all compositions
  Advert.tsx          master timeline, crossfades, audio, variants
  theme.ts            colours (C), font stacks (F), FPS
  lib/
    anim.ts           clamp, ease, prog, ip, useSpringIn, springAt, seeded rand, lerp
    layout.ts         responsive scale derived from a 1920×1080 reference
    Fonts.tsx         @font-face + delayRender font gate
  components/
    Type.tsx          typography reveal family
    Backgrounds.tsx   paper, grain, vignette, grid, particles, light sweep, gradient
    Parallax.tsx      parallax layers, depth zoom, perspective tilt, float
    UI.tsx            browser/phone frames, cards, search, map, rank bars, dashboard
    Nodes.tsx         connected nodes + workflow diagram
    Transitions.tsx   motion blur, glitch, light leak, film grain, cinematic outro
    Logo.tsx          brand mark, wordmark, lockup
  scenes/
    S01Hook … S08Brand
public/
  shots/              real product screenshots
  fonts/              self-hosted font files
  audio/              music bed + whoosh + click
remotion.config.ts    h264, yuv420p, crf 18, jpeg 95, audio 320k
render-segments.sh    resumable 1080p renderer
render-all.sh         every deliverable
```

## Animation primitives (`src/lib/anim.ts`)

| Helper | Use |
| --- | --- |
| `prog(frame, start, dur, fn)` | normalised progress of an animation window |
| `ip(frame, input, output, fn)` | remap an input range to an output range |
| `ease` | `outCubic`, `inOutCubic`, `outExpo`, … |
| `useSpringIn(delay, config)` | spring entrance bound to a frame |
| `springAt(frame, fps, delay, config)` | deterministic spring value (no React state) |
| `rand(seed)` | seeded pseudo-random — safe inside a render |
| `clamp`, `lerp` | bounds and interpolation |

`useLayout()` returns the responsive scale (positions, sizes, type ramp) for the current
composition, so scenes stay identical in 16:9, 9:16 and 1:1.

## Customising for another brand

1. `src/theme.ts` — replace `C` (colours) and `F` (font stacks), keep `FPS`.
2. `public/fonts/` — drop the new font files and update `src/lib/Fonts.tsx` `@font-face` names and
   weights. The `delayRender` font gate matters: without it the first frames render with fallback
   fonts.
3. `public/shots/` — replace the product screenshots (same filenames, or update the `src` in the
   scenes).
4. `src/scenes/*` — replace the copy. Keep line counts close so reveals still fit.
5. `src/Advert.tsx` — adjust `FULL` / `CUT30` / `CUT15` durations; `computeTimeline()` recomputes
   every start and the total.
6. `public/audio/` — swap the music bed (`music.wav`) and accents.
7. `src/components/Logo.tsx` — replace the mark, wordmark and lockup.

## Environment notes

- Rendering uses system Chromium: `--browser-executable=/usr/bin/chromium`.
- The template symlinks `node_modules` to a shared Remotion install; run `npm install` to make a
  scaffolded project standalone.
- Under 2 GB free RAM: `CONCURRENCY=3 TIMEOUT=120000`.
- Keep output dimensions even for libx264 (1920×1080, 1080×1080, 1080×1920 are all even).
- Remotion is free for individuals and companies of up to three people; larger teams need a
  licence — check before commercial distribution.
