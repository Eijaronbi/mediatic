# Effects library

The template implements every effect a cinematic brief asks for. Map the brief's requirement to the
component before writing a scene.

## Mapping

| Brief effect | Implementation |
| --- | --- |
| KineticTypography | `components/Type.tsx` → `KineticTypography` |
| SplitTextReveal | `components/Type.tsx` → `SplitTextReveal` |
| CharacterByCharacterReveal | `components/Type.tsx` → `CharacterReveal` |
| WordStagger | `components/Type.tsx` → `WordStagger` |
| BlurReveal | `components/Type.tsx` → `BlurReveal` |
| ScaleReveal | `components/Type.tsx` → `ScaleReveal` |
| MaskReveal | `components/Type.tsx` → `MaskReveal` |
| ParallaxLayers | `components/Parallax.tsx` → `ParallaxLayers` + `ParallaxItem` |
| ThreeDCardEntrance | `components/Parallax.tsx` → `PerspectiveTilt` + scale/rotate entrance |
| DepthZoom | `components/Parallax.tsx` → `DepthZoom` |
| PerspectiveTilt | `components/Parallax.tsx` → `PerspectiveTilt` |
| MotionBlurTransition | `components/Transitions.tsx` → `MotionBlurTransition` |
| HorizontalTextMarquee | `components/Type.tsx` → `Marquee` |
| AnimatedGrid | `components/Backgrounds.tsx` → `AnimatedGrid` |
| ParticleField | `components/Backgrounds.tsx` → `Particles` |
| FloatingElements | `components/Parallax.tsx` → `FloatY` |
| LightSweep | `components/Backgrounds.tsx` → `LightSweep` |
| GradientMovement | `components/Backgrounds.tsx` → `GradientMovement` |
| GlitchTransition | `components/Transitions.tsx` → `GlitchTransition` |
| WebsiteShowcase | `S03GetOnline` — layered `BrowserFrame` + `PhoneFrame` |
| BrowserWindowAnimation | `components/UI.tsx` → `BrowserFrame` |
| AnimatedDashboard | `components/UI.tsx` → `AnimatedDashboard` |
| WorkflowVisualization | `components/Nodes.tsx` → `Workflow` |
| ConnectedNodes | `components/Nodes.tsx` → `ConnectedNodes` |
| CinematicOutro | `components/Transitions.tsx` → `CinematicOutro` |

Supporting components: `PaperTexture`, `Grain`, `Vignette`, `LightLeakFlash`, `FilmGrain`,
`Pill`, `NotificationCard`, `ChatBubble`, `SearchBar`, `MapPin`, `RankBar`, `DotTile`,
`StackLMMark`, `Wordmark`, `Lockup`.

## Combining effects

A scene should have its own identity. Combine two or three primitives, not six:

- **Effect 0 — plain scale**: `ScaleReveal` on `PaperTexture`, no background motion. Used for a
  single sentence on an empty field.
- **Effect 1 — words from different directions**: `SplitTextReveal` with per-word offsets over
  `AnimatedGrid`.
- **Effect 2 — text over moving depth**: `ParallaxLayers` (background grid slow, foreground copy
  fast) + `KineticTypography`.
- **Effect 3 — website in 3D**: `BrowserFrame` + `PerspectiveTilt` while supporting copy animates
  independently with `WordStagger`.
- **Effect 4 — everything at once**: `BlurReveal` → `DepthZoom` → `KineticTypography` →
  `LightSweep` → camera zoom. Reserve for the money shot.
- **Effect 5 — system diagram**: `ConnectedNodes` with animated links over a `GradientMovement`
  background on a different speed.

Rules for combination:

1. One dominant effect per scene; the others support it.
2. Every animation must serve a message. If it can be deleted without losing meaning, delete it.
3. Transitions belong between scenes, not inside them: `MotionBlurTransition` for continuity,
   `GlitchTransition` for a deliberate tone break, `LightLeakFlash` for a highlight beat.
4. No random transitions: the same visual grammar repeats across the film.

## Determinism rules

- Use `rand(seed)` from `lib/anim.ts`, never `Math.random()`.
- Drive everything from `useCurrentFrame()`; no `setTimeout`, no `Date.now()`.
- Use `springAt(frame, fps, delay, config)` when you need a spring without React state.
- Keep `delayRender` for font loading (see `lib/Fonts.tsx`).
