#!/usr/bin/env bash
# Publish the demo as a GitHub Pages project site.
# Public paths are read from git/gh, nothing secret is echoed.
set -euo pipefail

REPO_NAME="avatar-lipsync"
OWNER="$(gh api user --jq .login)"
PROJECT_DIR="/opt/data/profiles/coder/projects/avatar-lipsync-demo"

cd "$PROJECT_DIR"

echo "== owner: $OWNER, repo: $REPO_NAME"

if gh repo view "$OWNER/$REPO_NAME" >/dev/null 2>&1; then
  echo "== repo already exists"
  gh repo set-default "$OWNER/$REPO_NAME" >/dev/null 2>&1 || true
else
  echo "== creating repo"
  gh repo create "$OWNER/$REPO_NAME" --public \
    --description "Clay avatar with audio-driven lip sync in the browser (MFCC, no server)" >/dev/null
fi

gh auth setup-git

if [ ! -d .git ]; then
  git init -q -b main
fi

git config user.name "Meziane Ourdani"
git config user.email "m.ourdani@mailbox.org"

cat > .git/info/exclude <<'EOF'
node_modules/
dist/
shots/
EOF

git remote remove origin 2>/dev/null || true
git remote add origin "https://github.com/$OWNER/$REPO_NAME.git"

git add -A
if git diff --cached --quiet; then
  echo "== nothing new to commit"
else
  git commit -q -m "Clay avatar with audio-driven lip sync (browser, no server)"
fi

git branch -M main
git push -q -u origin main
echo "== source pushed"

# ---- build for the Pages subpath and publish dist on gh-pages ---------------
BASE_PATH="/$REPO_NAME/" npm run build >/dev/null
echo "== built with base /$REPO_NAME/"

rm -rf /tmp/pages-deploy
mkdir -p /tmp/pages-deploy
cp -R dist/. /tmp/pages-deploy/
# keep a copy of the screenshots out of the site bundle
rm -rf /tmp/pages-deploy/models   # VRM sample is optional; keeps the site ~1 MB

cd /tmp/pages-deploy
git init -q -b gh-pages
git config user.name "Meziane Ourdani"
git config user.email "m.ourdani@mailbox.org"
git add -A
git commit -q -m "deploy: clay avatar lip-sync demo"
git push -q -f "https://github.com/$OWNER/$REPO_NAME.git" gh-pages
echo "== gh-pages pushed"

# ---- enable Pages -----------------------------------------------------------
if gh api "repos/$OWNER/$REPO_NAME/pages" >/dev/null 2>&1; then
  echo "== pages already configured"
else
  gh api -X POST "repos/$OWNER/$REPO_NAME/pages" \
    -f "source[branch]=gh-pages" -f "source[path]=/" >/dev/null
  echo "== pages enabled"
fi

echo "== url: https://$OWNER.github.io/$REPO_NAME/"
