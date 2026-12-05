
#!/bin/bash

set -Eeuo pipefail

PROJECT_DIR="/var/www/Taskflow"
BRANCH="main"
SERVICE="taskflow"
EXPECTED_REPO="git@github.com:Veyronixx/Taskora.git"

cd "$PROJECT_DIR"

echo "=========================================="
echo "       TASKFLOW AUTO DEPLOY"
echo "=========================================="

echo "[1/5] Verify repository..."

CURRENT_REPO=$(git remote get-url origin)

if [[ "$CURRENT_REPO" != "$EXPECTED_REPO" ]]; then
    echo "ERROR: Incorrect Git repository!"
    echo "Expected: $EXPECTED_REPO"
    echo "Current:  $CURRENT_REPO"
    exit 1
fi

echo "[2/5] Pull latest code..."

git pull --ff-only origin "$BRANCH"

echo "[3/5] Install dependencies..."

npm ci

echo "[4/5] Build Astro project..."

npm run build

echo "[5/5] Restart application..."

sudo -n /usr/bin/systemctl restart "$SERVICE"

echo "Verifying service..."

sleep 2

if ! systemctl is-active --quiet "$SERVICE"; then
    echo "ERROR: Taskflow service is not active!"
    systemctl status "$SERVICE" --no-pager || true
    exit 1
fi

echo "=========================================="
echo "       DEPLOYMENT SUCCESSFUL"
echo "=========================================="
