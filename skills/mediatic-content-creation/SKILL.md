---
name: mediatic-content-creation
description: Produce brand-accurate video adverts and social content from a brief — research the real brand, capture the real site with Playwright, build deterministic Remotion scenes from a reusable effects library, render multi-aspect masters with resumable segments, QC the frames with vision, then publish through the mediatic platform. Use for "make an advert/video for <brand>", "turn the site into a video", "storyboard and render", "content creation pipeline", or when driving mediatic's content, design and publisher agents.
---

# Content creation (video adverts and social content)

One repeatable pipeline from a written brief to a rendered, QC'd, publishable asset. It is built
on two real codebases:

- `/root/stacklm-advert` — a finished 57-second cinematic Remotion advert (StackLM) with a
  reusable component library, responsive layout system, resumable renderer and multi-aspect
  compositions. This is the **template**, not an example to copy blindly.
- `/mnt/sdcard/twitter/mediatic` — the mediatic platform: agent registry with editable system
  prompts, approval gates, tenant-scoped integrations and n8n automations that publish content to
  the connected channels.

## When to activate

- "Make an advert / video / reel for \<brand\>", "turn our website into a video", "storyboard and
  render it".
- Producing social assets (posters, carousels, ad creatives, cutdowns) for a tenant's channels.
- Wiring an agent's content brief into the mediatic publishing pipeline.
- Auditing an existing advert render before it ships.

## Tool routing

| Job | Tool | Notes |
| --- | --- | --- |
| Read the real brand site, capture screenshots, extract colours/fonts | **Playwright MCP** (`browser_navigate`, `browser_snapshot`, `browser_take_screenshot`, `browser_evaluate`) | Screenshots land in `public/shots/`; colours and fonts come from the live DOM, never from memory |
| Source licensed stock footage, music, images | **agent-reach** skill (Pexels/Pixabay paths) | Check licensing; prefer real product shots over stock |
| Generate abstract backgrounds, particles, textures, missing visuals | **nano-banana** skill (`image`) | Programmatic CSS/SVG first, generated art only when it earns its place |
| Produce a video asset that is not a Remotion render (UGC-style, product demo) | **video** skill (Veo 3.1) | Keep brand tokens; hand off back into the Remotion timeline if it must composite |
| Inspect renders, catch clipped text, off-frame cards, contrast failures | **vision** skill script | Batch 5 stills at a time; see `references/qa-and-render.md` |
| Render, segment, concat | **bash** + Remotion CLI | System Chromium at `/usr/bin/chromium` |
| Publish to the tenant's channels | **mediatic API** (`/v1/tenants/:id/agents/publisher/runs`) plus the n8n pipeline | Everything that reaches a customer still needs approval |

## The pipeline

1. **Read the brief.** Extract positioning line, tagline, scene count, duration, aspect ratios and
   the required animation components. Do not invent statistics, guarantees or testimonials.
2. **Research the real brand** with Playwright MCP: exact colours, font families and weights, logo
   as SVG, real headlines and service copy, real product screenshots. Everything on screen must be
   true to the brand.
3. **Lock the design system.** Colours and font stacks in `theme.ts`; one `useLayout()` scale so
   every composition derives from a 1920×1080 reference.
4. **Build the component library before the scenes.** Reveal, background, parallax, UI and
   transition primitives first; scenes then become composition. Keep every animation deterministic
   (seeded `rand`, frame-driven, no wall clock, no `Math.random()` at render time).
5. **Compose scenes as pure functions of the frame.** Each scene reads `useCurrentFrame()` and
   renders its state — no local timers. That keeps scenes seek-safe and every aspect in sync.
6. **Assemble one timeline.** `Advert.tsx` holds durations, overlaps, audio and variants;
   `computeTimeline()` derives starts and total length. 16:9, 9:16, 1:1, 30 s and 15 s cutdowns
   come from the same timeline.
7. **QA cheaply, then render.** Stills at one late frame per scene → sparse motion pass → segmented
   render → concat → variants. Full-quality review beats re-rendering.
8. **Publish through mediatic.** Hand the rendered asset and the brief to the platform: the design
   agent creates the asset, the publisher agent schedules it, and the approval gate decides when it
   goes live. Use `references/mediatic-publishing.md`.

## Hard rules

1. No fabricated testimonials, metrics, case studies, rankings or client logos.
2. Real screenshots of the real product — never a mock-up presented as the real thing.
3. "Visibility, not guarantees": never promise first-page rankings or revenue.
4. Deterministic animation only: seeded randomness, frame-driven, no render-time `Date.now()`.
5. One timeline drives every aspect ratio and cutdown; do not rebuild the video per format.
6. Every generated or sourced asset is licensed and stored under `public/` with its source noted.
7. Do not stop at a storyboard. Implement, preview, QC, refine, render.
8. Nothing publishes without the mediatic approval gate.

## Quick start

```bash
# scaffold a new advert project from the working template
bash skills/mediatic-content-creation/scripts/scaffold-advert.sh /root/<brand>-advert

# cheap QA before committing to a long render
bash skills/mediatic-content-creation/scripts/qa-stills.sh /root/<brand>-advert

# render the master in resumable segments, then the other formats
bash /root/<brand>-advert/render-segments.sh
bash /root/<brand>-advert/concat-segments.sh
bash /root/<brand>-advert/render-all.sh
```

## References

| File | Use it for |
| --- | --- |
| `references/remotion-template.md` | Anatomy of the template project, timeline maths, customising it for another brand |
| `references/brand-research.md` | Playwright capture procedure, brand token extraction, turning screenshots into cinematic elements |
| `references/effects-library.md` | The 25 required effects and how each maps to a component, plus how to combine them |
| `references/storyboard.md` | Narrative structure, copy rules, scene timing and cutdown maths |
| `references/qa-and-render.md` | Render strategy on low-RAM machines, still/sparse-motion QA, vision review checklist, licensing |
| `references/mediatic-publishing.md` | mediatic API cheatsheet, agent roles and prompts, the two n8n workflows, publishing path |
