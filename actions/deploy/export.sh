#!/bin/sh
# Writes the standalone pxxlspace/deploy-action repository (for the GitHub Marketplace) into $1.
set -eu
out="${1:?usage: export.sh <empty-dir>}"
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$out"
cp "$here/action.yml" "$here/index.mjs" "$out/"
cp "$here/LICENSE" "$out/LICENSE"
sed 's#pxxlspace/pxxlspace/actions/deploy@main#pxxlspace/deploy-action@v1#g; /^## Marketplace/,$d' "$here/README.md" > "$out/README.md"
echo "Wrote $out. Then: cd $out && git init && git add . && git commit -m 'Deploy to Pxxl v1' && git tag v1 && git push (to github.com/pxxlspace/deploy-action), and publish the release to the Marketplace."
