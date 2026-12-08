#!/usr/bin/env bash
# Cheap QA before a long render: one still per scene plus a sparse motion pass.
#
# Usage: bash qa-stills.sh <project-directory> [composition]
set -euo pipefail

PROJECT="${1:?usage: qa-stills.sh <project-directory> [composition]}"
COMPOSITION="${2:-StackLMAdvert}"
CHROME="${CHROME:-/usr/bin/chromium}"
BIN="${PROJECT}/node_modules/.bin/remotion"

if [ ! -x "${BIN}" ]; then
  echo "remotion is not installed in ${PROJECT} (run npm install there)" >&2
  exit 1
fi

cd "${PROJECT}"
mkdir -p out/qa

# Key frames: one late frame in each scene of the 1716-frame master.
FRAMES="${FRAMES:-1646,1580,1470,1290,1100,900,660,300,120}"

echo "rendering stills for ${FRAMES}"
"${BIN}" render src/index.ts "${COMPOSITION}" out/qa \
  --sequence --frames="${FRAMES}" \
  --image-format=png --browser-executable="${CHROME}"

echo "stills written to ${PROJECT}/out/qa"
echo "review them in batches of five with the vision skill:"
echo "  python3 /root/.config/opencode/skills/vision/scripts/analyze_image.py out/qa/<frame>.png \"clipped text, off-frame content, contrast, template feel\""
