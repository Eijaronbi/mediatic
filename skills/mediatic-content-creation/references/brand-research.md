# Brand research with Playwright

Everything visible in the advert must be true to the brand. Research the live product first; only
then design.

## Capture procedure

1. Open the site: `browser_navigate` to the brand URL, then `browser_snapshot` to read the real
   copy and structure (never paraphrase from memory).
2. Check every page the brief names — homepage, services, about, contact, and each service page.
3. Extract the design system from the live DOM:

```js
() => {
  const style = getComputedStyle(document.body);
  const headings = [...document.querySelectorAll('h1,h2,h3')].slice(0, 12).map((h) => ({
    text: h.textContent.trim(),
    family: getComputedStyle(h).fontFamily,
    weight: getComputedStyle(h).fontWeight,
    size: getComputedStyle(h).fontSize,
    color: getComputedStyle(h).color,
  }));
  const palette = [...document.querySelectorAll('body *')]
    .map((el) => getComputedStyle(el).color)
    .filter(Boolean);
  const backgrounds = [...document.querySelectorAll('body *')]
    .map((el) => getComputedStyle(el).backgroundColor)
    .filter((c) => c && c !== 'rgba(0, 0, 0, 0)');
  return {
    body: { family: style.fontFamily, color: style.color, background: style.backgroundColor },
    headings,
    colors: [...new Set([...palette, ...backgrounds])].slice(0, 24),
    logo: document.querySelector('header img, header svg, .logo img')?.getAttribute('src') ?? null,
  };
}
```

4. Screenshot the sections that will appear in the film: hero, each service block, the contact
   section, and the mobile view (`browser_resize` to 390×844). Save them into
   `public/shots/` with stable names (`hero.png`, `services-web-design.png`, `mobile-hero.png`).
5. Capture at least 2× the display resolution of the final frame (1920 wide → 3840 px wide) so the
   screenshot survives a 3D perspective transform without softening.

## Turning screenshots into cinematic elements

Never paste a screenshot flat into a frame. Transform it:

| Effect | How |
| --- | --- |
| Browser window in 3D | `BrowserFrame` + `PerspectiveTilt` + scale entrance |
| Camera moves into a section | `DepthZoom` with a masked crop of the screenshot |
| Screenshot sliding with depth | `ParallaxLayers` with the shot on a slower layer |
| Floating monitor | `BrowserFrame` on a `FloatY` layer with a shadow |
| Mobile in the foreground | `PhoneFrame` scaled up over a desktop `BrowserFrame` |
| Screenshot fills the frame | Scale to fill + `MotionBlurTransition` into the next scene |
| Layered cards | Three cropped shots offset in depth with `ParallaxItem` |

Keep the screenshot authentic: real copy, real layout, real logo. Do not composite a fake product
interface and present it as the client's product.

## Asset rules

1. Use the real logo (SVG paths or a transparent PNG at high resolution).
2. Take the brand colours from the site, not from a guess; keep one accent and one ink.
3. Prefer authentic African business environments when people appear.
4. Generate abstract backgrounds, particles, grids and interface chrome programmatically (CSS/SVG)
   — they are cleaner than stock and free of licensing risk.
5. Use image assets as parallax layers, not as flat video frames.
6. Keep every asset in `public/` with its source and licence recorded next to it.

## Where the assets go

```
public/
  shots/      product screenshots (web + mobile)
  brand/      logo, wordmark, favicon source
  fonts/      self-hosted font files
  audio/      music bed, whoosh, click
```

The `fonts/` directory must be self-hosted: Google Fonts at render time makes the output depend on
network availability and can silently swap typefaces mid-render.
