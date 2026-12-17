#!/usr/bin/env bash
# ==============================================================================
# GliderPromptStudio — Remote SSH Server Update Script (Nexawaretech LLC)
# Default target: nexaadmin@192.168.0.128 (/home/nexaadmin/glider-prompt-studio)
#
# Usage:
#   ./deploy_remote_server.sh --owner <github-user-or-org> [--tag latest] [--sync-env] [--prune]
# ==============================================================================

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

LOCAL_ENV_FILE="$ROOT_DIR/.env.server"
if [[ ! -f "$LOCAL_ENV_FILE" ]]; then
  LOCAL_ENV_FILE="$ROOT_DIR/.env"
fi
if [[ -f "$LOCAL_ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$LOCAL_ENV_FILE"
  set +a
fi

SERVER_USER="${DEPLOY_SERVER_USER:-nexaadmin}"
SERVER_HOST="${DEPLOY_SERVER_HOST:-192.168.0.128}"
SSH_PORT="${DEPLOY_SERVER_SSH_PORT:-22}"
REMOTE_DIR="${DEPLOY_SERVER_DIR:-/srv/nexaware/apps/prompt_studio}"
SSH_KEY="${DEPLOY_SERVER_SSH_KEY:-}"

OWNER="${GHCR_OWNER:-santhoshsnairusa}"
IMAGE_NAME="${GHCR_IMAGE:-glider-prompt-studio}"
TAG="${GHCR_TAG:-latest}"
GHCR_USER_VAL="${GHCR_USER:-}"
TOKEN="${GHCR_TOKEN:-${GITHUB_TOKEN:-}}"
APP_PORT="${PORT:-4010}"
SYNC_ENV=false
SKIP_MONGO=false
PRUNE=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --server-user) SERVER_USER="${2:-}"; shift 2 ;;
    --server-host) SERVER_HOST="${2:-}"; shift 2 ;;
    --ssh-port) SSH_PORT="${2:-}"; shift 2 ;;
    --remote-dir) REMOTE_DIR="${2:-}"; shift 2 ;;
    --ssh-key) SSH_KEY="${2:-}"; shift 2 ;;
    --owner) OWNER="${2:-}"; shift 2 ;;
    --image) IMAGE_NAME="${2:-}"; shift 2 ;;
    --tag) TAG="${2:-}"; shift 2 ;;
    --user) GHCR_USER_VAL="${2:-}"; shift 2 ;;
    --token) TOKEN="${2:-}"; shift 2 ;;
    --port) APP_PORT="${2:-}"; shift 2 ;;
    --sync-env) SYNC_ENV=true; shift ;;
    --skip-mongo) SKIP_MONGO=true; shift ;;
    --prune) PRUNE=true; shift ;;
    *) echo "[ERROR] Unknown option: $1"; exit 1 ;;
  esac
done

if [[ -z "$OWNER" ]]; then
  echo "[ERROR] GHCR_OWNER is required. Pass --owner <github-user-or-org> or set GHCR_OWNER."
  exit 1
fi

OWNER="$(echo "$OWNER" | tr '[:upper:]' '[:lower:]')"
IMAGE_NAME="$(echo "$IMAGE_NAME" | tr '[:upper:]' '[:lower:]')"
GHCR_USER_VAL="${GHCR_USER_VAL:-$OWNER}"
SSH_TARGET="${SERVER_USER}@${SERVER_HOST}"

SSH_OPTS=(-p "$SSH_PORT")
SCP_OPTS=(-P "$SSH_PORT")
if [[ -n "$SSH_KEY" ]]; then
  SSH_OPTS+=(-i "$SSH_KEY")
  SCP_OPTS+=(-i "$SSH_KEY")
fi

echo "============================================================"
echo "  GliderPromptStudio - Remote Server Update (SSH + GHCR)"
echo "  Target: $SSH_TARGET ($REMOTE_DIR)"
echo "  A product of Nexawaretech LLC"
echo "============================================================"

echo ""
echo "==> 1/3 Uploading pull_deploy_server.sh to $SSH_TARGET..."
ssh "${SSH_OPTS[@]}" "$SSH_TARGET" "mkdir -p '$REMOTE_DIR'"
scp "${SCP_OPTS[@]}" \
  "$ROOT_DIR/pull_deploy_server.sh" \
  "$ROOT_DIR/docker-compose.prod.yml" \
  "$ROOT_DIR/.env.server.example" \
  "${SSH_TARGET}:${REMOTE_DIR}/"

echo ""
echo "==> 2/3 Checking server .env.server..."
if [[ "$SYNC_ENV" == "true" ]]; then
  scp "${SCP_OPTS[@]}" "$LOCAL_ENV_FILE" "${SSH_TARGET}:${REMOTE_DIR}/.env.server"
  ssh "${SSH_OPTS[@]}" "$SSH_TARGET" "chmod 600 '$REMOTE_DIR/.env.server'"
  echo "    [OK] Synced .env.server (chmod 600)"
else
  if ! ssh "${SSH_OPTS[@]}" "$SSH_TARGET" "test -f '$REMOTE_DIR/.env.server' || test -f '$REMOTE_DIR/.env'"; then
    echo "[ERROR] Missing ${REMOTE_DIR}/.env.server on ${SERVER_HOST}. Create it or re-run with --sync-env."
    exit 1
  fi
  echo "    [OK] Existing server env file verified on $SSH_TARGET"
fi

echo ""
echo "==> 3/3 Running pull_deploy_server.sh on $SSH_TARGET..."
FLAGS="--owner '$OWNER' --image '$IMAGE_NAME' --tag '$TAG' --user '$GHCR_USER_VAL' --port '$APP_PORT'"
[[ "$SKIP_MONGO" == "true" ]] && FLAGS+=" --skip-mongo"
[[ "$PRUNE" == "true" ]] && FLAGS+=" --prune"

if [[ -n "$TOKEN" ]]; then
  printf '%s\n' "$TOKEN" | ssh "${SSH_OPTS[@]}" "$SSH_TARGET" \
    "cd '$REMOTE_DIR' && chmod +x pull_deploy_server.sh && read -r GHCR_TOKEN; export GHCR_TOKEN; DEPLOY_SERVER_HOST='$SERVER_HOST' ./pull_deploy_server.sh $FLAGS"
else
  ssh "${SSH_OPTS[@]}" "$SSH_TARGET" \
    "cd '$REMOTE_DIR' && chmod +x pull_deploy_server.sh && DEPLOY_SERVER_HOST='$SERVER_HOST' ./pull_deploy_server.sh $FLAGS"
fi

echo ""
echo "============================================================"
echo "  REMOTE SERVER UPDATED SUCCESSFULLY ($SSH_TARGET)"
echo "============================================================"
echo "    [OK] Live URL: http://${SERVER_HOST}:${APP_PORT}"
