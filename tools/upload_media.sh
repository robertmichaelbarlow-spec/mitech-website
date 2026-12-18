#!/bin/sh
# Put every photo from dist/media into the R2 bucket the worker reads (binding MEDIA).
# Run after python3 build.py. Add --local as the first argument to fill the local dev bucket instead.
# Usage: sh tools/upload_media.sh [--local] [-c wrangler.local.toml]
set -e
cd "$(dirname "$0")/.."
WHERE="--remote"; [ "$1" = "--local" ] && { WHERE="--local"; shift; }
find dist/media -type f | sort | while read -r f; do
  key="${f#dist/media/}"
  case "$f" in *.webp) ct=image/webp;; *.jpg|*.jpeg) ct=image/jpeg;; *.png) ct=image/png;; *) ct=application/octet-stream;; esac
  echo "$key"
  npx wrangler r2 object put "mitech-gates-media/$key" --file "$f" --content-type "$ct" $WHERE "$@" >/dev/null
done
echo "done: $(find dist/media -type f | wc -l) photos"
