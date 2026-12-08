#!/usr/bin/env bash
# DEV ONLY, LOCAL STACK ONLY. Never run against prod.
#
# Uploads a tiny placeholder JPEG to the 6 object paths that
# supabase/seed/dev-accounts.sql registers as rows (profile_photos /
# listing_photos / storage.objects) for the seeker.test@wg-swiper.local and
# host.test@wg-swiper.local accounts, so their photos actually render in the
# app instead of being metadata-only rows. `supabase db reset` does not wipe
# the storage volume, but a brand new stack or a wiped storage volume needs
# this re-run (it's idempotent: x-upsert overwrites any existing object at
# the same path, so re-running after dev-accounts.sql is always safe).
#
# Usage (from the repo root, after dev-accounts.sql has been applied):
#   bash supabase/seed/upload-dev-photos.sh
#
# Reads the local stack's API URL and service-role key from `supabase
# status` (never hardcoded/committed) via the Supabase CLI, so this only
# ever targets whichever local stack is currently running.

set -euo pipefail

STATUS_JSON=$(npx supabase status -o json 2>/dev/null || npx supabase status 2>/dev/null | grep -o '{.*}')
# sed, not grep -o '"KEY":"value"': newer Supabase CLI versions pretty-print this JSON
# ("KEY": "value", with a space after the colon), which the old no-space grep pattern
# silently never matched, so API_URL/SERVICE_ROLE_KEY came back empty. Tolerating
# optional whitespace around the colon works for either compact or pretty-printed output.
API_URL=$(printf '%s' "$STATUS_JSON" | sed -n 's/.*"API_URL"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')
SERVICE_ROLE_KEY=$(printf '%s' "$STATUS_JSON" | sed -n 's/.*"SERVICE_ROLE_KEY"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')

if [ -z "$API_URL" ] || [ -z "$SERVICE_ROLE_KEY" ]; then
  echo "Could not read API_URL / SERVICE_ROLE_KEY from 'supabase status'. Is the local stack running?" >&2
  exit 1
fi

# 64x64 solid-color JPEG, same placeholder reused for every path below.
PLACEHOLDER_B64='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwC3RRRXccoUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQB//9k='

TMP_JPG="$(mktemp -t wgswiper-dev-photo.XXXXXX.jpg)"
trap 'rm -f "$TMP_JPG"' EXIT
printf '%s' "$PLACEHOLDER_B64" | base64 -d > "$TMP_JPG"

PATHS=(
  "profile-photos/081f6002-5590-4de7-8e62-99e0a48a5ff9/0.jpg"
  "profile-photos/081f6002-5590-4de7-8e62-99e0a48a5ff9/1.jpg"
  "profile-photos/af475940-c1aa-4d61-acc6-f39a9e2afe3f/0.jpg"
  "profile-photos/af475940-c1aa-4d61-acc6-f39a9e2afe3f/1.jpg"
  "listing-photos/905cadd0-cf02-4b71-b5ce-ad96c27eaf66/0.jpg"
  "listing-photos/905cadd0-cf02-4b71-b5ce-ad96c27eaf66/1.jpg"
)

for object_path in "${PATHS[@]}"; do
  echo "Uploading -> $object_path"
  curl -sS -o /dev/null -w "  HTTP %{http_code}\n" -X POST "$API_URL/storage/v1/object/$object_path" \
    -H "Authorization: Bearer $SERVICE_ROLE_KEY" \
    -H "apikey: $SERVICE_ROLE_KEY" \
    -H "Content-Type: image/jpeg" \
    -H "x-upsert: true" \
    --data-binary "@$TMP_JPG"
done
