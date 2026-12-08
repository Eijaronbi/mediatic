# QA and rendering

Full renders are expensive; review cheaply and precisely.

## Render strategy

1. **Smoke composition** (`StackLMSmoke`, 480×270) — seconds per iteration, catches layout
   breakage.
2. **Single stills** at one late frame per scene — the fastest quality signal:

```bash
./node_modules/.bin/remotion still src/index.ts StackLMAdvert out/still.png \
  --frame=1646 --browser-executable=/usr/bin/chromium
```

3. **Batch stills** in one bundling pass:

```bash
./node_modules/.bin/remotion render src/index.ts StackLMAdvert out/qa \
  --sequence --frames=100,240,476,882,1160,1428 \
  --image-format=png --browser-executable=/usr/bin/chromium
```

4. **Sparse motion pass** across the whole timeline:

```bash
./node_modules/.bin/remotion render src/index.ts StackLMAdvert out/sparse.mp4 \
  --every-nth-frame=95 --browser-executable=/usr/bin/chromium
```

5. **Resumable master** on low-RAM machines:

```bash
bash render-segments.sh     # nine fixed segments, marker per finished segment
bash concat-segments.sh     # concatenate into the master mp4
```

Tune with `CONCURRENCY` (default 4) and `TIMEOUT` (default 90000). `--timeout` is the per-frame
`delayRender` budget; on a memory-starved machine the first font-load frames exceed the 30 s
default, so raise it to 120000.

6. **Other formats** render from the same timeline:

```bash
./node_modules/.bin/remotion render src/index.ts StackLMVertical out/advert-9x16.mp4 \
  --codec=h264 --browser-executable=/usr/bin/chromium --concurrency=4 --timeout=90000 \
  --image-format=jpeg --jpeg-quality=95
```

Keep output dimensions even for libx264.

## Vision review

Use the vision skill to inspect the rendered frames — it can read text and spot layout problems in
the image itself:

```bash
python3 /root/.config/opencode/skills/vision/scripts/analyze_image.py out/still.png \
  "Check for clipped text, content pushed off-frame, unmotivated grey bands, contrast problems, and anything that looks like a template rather than a designed frame."
```

Batch no more than five stills per review step so nothing is missed and the context stays focused.

## What to look for

- Text clipped at the frame edge or overflowing its box.
- Cards cut off by the frame boundary, especially in 9:16.
- Content pushed off-frame in the vertical or square variants.
- Unmotivated grey or veil bands on light scenes (usually a missing `PaperTexture` or a stray
  overlay).
- Contrast failures: light type on a light layer, thin type at small sizes.
- Timing: a reveal that finishes late leaves a static frame; a transition that fires early feels
  like a jump cut.
- Brand accuracy: wrong colour, wrong logo, invented copy.
- Audio sync: the accent should land on the impact frame.

## Sound

- Music bed under everything, ducked under narration.
- Whooshes on scene transitions, impacts on major typography reveals, UI ticks on interface
  moments — never louder than the voice.
- Keep the mix template in `public/audio/` and align accents to scene starts.

## Licensing

- Remotion: free for individuals and companies of up to three people; larger teams need a licence.
- Stock footage and music must come from licensed sources (Pexels, Pixabay, or a paid library).
  Record the source URL next to the file.
- Self-hosted fonts need their own licence check (SIL/OFL fonts are fine; check the terms).
- Client logos, product screenshots and case-study material belong to the client and are used under
  their engagement.
