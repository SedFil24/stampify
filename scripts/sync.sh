#!/bin/bash
TARGET_DIR=$(ls -d /Volumes/*stampify* 2>/dev/null | head -n 1)

if [ -z "$TARGET_DIR" ]; then
  echo "Chyba: Svazek stampify.cz neni v /Volumes pripojen!"
  exit 1
fi

echo "Kopiruji do: $TARGET_DIR"
rm -rf "$TARGET_DIR/.TheUnarchiverTemp0" "$TARGET_DIR/build_upload.zip"

# Vytvorime adresarovou strukturu predem, aby WebDAV nehazel I/O error
find src public -type d | while read dir; do
  mkdir -p "$TARGET_DIR/$dir"
done

# Kopirujeme bez ukladani unixovych prav, casovych znamek a metadat (-rlt misto -a)
rsync -rltv --no-p --no-o --no-g --modify-window=2 \
  --exclude="node_modules" \
  --exclude=".next" \
  --exclude=".git" \
  --exclude=".env.local" \
  --exclude="*.zip" \
  --exclude=".DS_Store" \
  src public package.json package-lock.json next.config.ts tsconfig.json postcss.config.mjs "$TARGET_DIR/"

echo "Hotovo! Vsechny soubory jsou v poradku na serveru."
