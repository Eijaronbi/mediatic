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

cat > "$TARGET" <<EOF
{
  "apiBaseUrl": "${API_BASE_URL}",
  "supabaseUrl": "${SUPABASE_URL}",
  "supabaseAnonKey": "${SUPABASE_ANON_KEY}",
  "clerkPublishableKey": "${CLERK_PUBLISHABLE_KEY}",
  "theme": "system",
  "demoAccount": null
}
EOF

chmod 644 "$TARGET"

exec nginx -g "daemon off;"
