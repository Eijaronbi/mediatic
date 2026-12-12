#!/bin/sh
# entrypoint-web.sh
# mediatic — renders the runtime configuration for the web container.
#
# The public configuration is written to /usr/share/nginx/html/config.json at
# start-up so the same image can be promoted between environments without a
# rebuild. Only public values are exposed: the API origin the browser calls
# and the identity provider the browser authenticates against.

set -eu

TARGET="/usr/share/nginx/html/config.json"

API_BASE_URL="${PUBLIC_API_BASE_URL:-/api}"
SUPABASE_URL="${PUBLIC_SUPABASE_URL:-}"
SUPABASE_ANON_KEY="${PUBLIC_SUPABASE_ANON_KEY:-}"
CLERK_PUBLISHABLE_KEY="${PUBLIC_CLERK_PUBLISHABLE_KEY:-}"
DEMO_EMAIL="${PUBLIC_DEMO_ACCOUNT_EMAIL:-}"
DEMO_PASSWORD="${PUBLIC_DEMO_ACCOUNT_PASSWORD:-}"

# A demo account is published only when the deployment names one. A production
# deployment leaves both values empty and the sign-in screen shows nothing.
if [ -n "$DEMO_EMAIL" ] && [ -n "$DEMO_PASSWORD" ]; then
  DEMO_BLOCK="\"demoAccount\": { \"email\": \"${DEMO_EMAIL}\", \"password\": \"${DEMO_PASSWORD}\" }"
else
  DEMO_BLOCK="\"demoAccount\": null"
fi

cat > "$TARGET" <<EOF
{
  "apiBaseUrl": "${API_BASE_URL}",
  "supabaseUrl": "${SUPABASE_URL}",
  "supabaseAnonKey": "${SUPABASE_ANON_KEY}",
  "clerkPublishableKey": "${CLERK_PUBLISHABLE_KEY}",
  "theme": "system",
  ${DEMO_BLOCK}
}
EOF

chmod 644 "$TARGET"

exec nginx -g "daemon off;"
