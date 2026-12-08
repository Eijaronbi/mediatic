#!/usr/bin/env bash
# Creates a new Remotion advert project from the working StackLM template.
#
# Usage: bash scaffold-advert.sh <target-directory> [brand-name]
set -euo pipefail

TEMPLATE="${MEDIATIC_ADVERT_TEMPLATE:-/root/stacklm-advert}"
TARGET="${1:?usage: scaffold-advert.sh <target-directory> [brand-name]}"
BRAND="${2:-$(basename "${TARGET}")}"

if [ ! -d "${TEMPLATE}" ]; then
  echo "template not found: ${TEMPLATE}" >&2
  echo "set MEDIATIC_ADVERT_TEMPLATE to a Remotion project with the same component library" >&2
  exit 1
fi

if [ -e "${TARGET}" ]; then
  echo "target already exists: ${TARGET}" >&2
  exit 1
fi

mkdir -p "${TARGET}"
cp -r "${TEMPLATE}/src" "${TARGET}/src"
cp -r "${TEMPLATE}/public" "${TARGET}/public"
cp "${TEMPLATE}/remotion.config.ts" "${TEMPLATE}/tsconfig.json" "${TEMPLATE}/package.json" "${TARGET}/"

for script in render-segments.sh concat-segments.sh render-all.sh; do
  if [ -f "${TEMPLATE}/${script}" ]; then
    cp "${TEMPLATE}/${script}" "${TARGET}/${script}"
    chmod +x "${TARGET}/${script}"
  fi
done

cat > "${TARGET}/BRAND.md" <<EOF
# ${BRAND} advert — working notes

- Positioning line:
- Tagline:
- Master duration / fps:
- Aspect ratios: 1920x1080, 1080x1920, 1080x1080, 30s cut, 15s cut
- Real screenshots captured (public/shots/):
- Fonts (public/fonts/):
- Music bed (public/audio/):
- Never claim: anything not verifiable from the real business
EOF

echo "scaffolded ${TARGET} from ${TEMPLATE}"
echo "next: replace public/shots, public/fonts and public/brand, then edit src/theme.ts and src/scenes/*"
