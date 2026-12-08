# Storyboard and copy

## Structure that works

| # | Scene | Job | Typical length |
| --- | --- | --- | --- |
| 1 | Hook | Stop the scroll with one true, sharp statement | 5 s |
| 2 | Problem | Show the cost of the status quo, in the viewer's words | 6 s |
| 3 | Get online | Prove the product exists and looks real | 7 s |
| 4 | Get found | Show discovery: search, maps, ads, profile | 7 s |
| 5 | Get leads | Show the enquiry → customer path | 7 s |
| 6 | Automate | The strongest sequence: the system working | 10 s |
| 7 | Big picture | Tie the pillars together | 9 s |
| 8 | Brand | Lockup, tagline, URL, invitation | 9 s |

Adapt the pillars to the brief. Keep the same rhythm: hook, problem, three proof movements, system,
brand.

## Copy rules

- One idea per scene. Two short lines maximum on screen at once.
- Every line is a claim the product can actually support. "Be there when customers are searching"
  is safe; "first page guaranteed" is not.
- Prefer the customer's language over the industry's. "Are you losing leads?" beats "lead
  generation inefficiency".
- Numbers come from the real business, attributed. No invented percentages.
- The CTA names the action and the destination: "LET'S BUILD YOUR BUSINESS FOR WHAT'S NEXT" +
  `stacklm.com.ng`.
- Keep line counts close to the template's so reveals still fit the scene duration.

## Cutdowns

| Cut | Approach |
| --- | --- |
| 30 s | Hook (5 s) + one proof movement (7 s) + Automate (10 s) + Brand (9 s) with 8-frame overlaps |
| 15 s | Hook (5 s) + Automate compressed (6 s) + Brand (4 s) |

The timeline is data: `Advert.tsx` holds `FULL`, `CUT30`, `CUT15` durations and
`computeTimeline()` derives the scene starts. Never rebuild the film for a shorter cut.

## Timing maths

- 30 fps throughout. One second = 30 frames.
- Scene overlap = 12 frames (8 in cuts) to create the crossfade.
- A type reveal takes 18–24 frames; a stagger of 3 frames per word/line reads as confident rather
  than frantic.
- Long copy needs longer scenes, not smaller type: below 32 px at 1920×1080 the text stops reading
  on a phone.

## Scene file contract

```tsx
export const S03GetOnline: React.FC<{ layout: Layout }> = ({ layout }) => {
  const frame = useCurrentFrame();
  const local = frame - START;           // scene-local time
  const p = prog(local, 0, 24);         // entrance window
  // every visual is a pure function of `local`
  return (/* ... */);
};
```

`START` comes from the timeline, never a literal in the scene. That is what keeps the cutdowns and
the aspect variants in sync.
