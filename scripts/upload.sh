#!/usr/bin/env bash
set -euo pipefail

ARCHIVE="build_upload.zip"
UPLOAD_URL="${HFS_UPLOAD_URL:-https://cloud.kutilguta.cz/stampify.cz/}"
UPLOAD_USER="${HFS_UPLOAD_USER:-f1_fnl}"
UPLOAD_PASS="${HFS_UPLOAD_PASS:-gdfp3byt7}"

rm -f "$ARCHIVE"

echo "Balím projekt do $ARCHIVE..."
zip -r "$ARCHIVE" \
  src \
  public \
  package.json \
  package-lock.json \
  next.config.ts \
  tsconfig.json \
  postcss.config.mjs \
  supabase-migration.sql \
  -x "node_modules/*" ".next/*" ".git/*" ".env.local" "**/.DS_Store"

echo "Nahrávám $ARCHIVE na $UPLOAD_URL..."
HTTP_CODE=$(curl -4 -sS -o /tmp/hfs_upload_resp.txt -w "%{http_code}" \
  -u "$UPLOAD_USER:$UPLOAD_PASS" \
  -F "file=@$ARCHIVE" \
  "$UPLOAD_URL")

if [[ "$HTTP_CODE" -ge 200 && "$HTTP_CODE" -lt 400 ]]; then
  rm -f "$ARCHIVE"
  echo "Hotovo! Archiv úspěšně nahrán (HTTP $HTTP_CODE) a lokální $ARCHIVE byl smazán."
else
  echo "Chyba při nahrávání (HTTP $HTTP_CODE):"
  head -c 400 /tmp/hfs_upload_resp.txt || true
  echo ""
  exit 1
fi
