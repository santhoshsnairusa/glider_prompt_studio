#!/usr/bin/env bash
# ==============================================================================
# GliderPromptStudio — Pull from GHCR & Deploy on Server (Nexawaretech LLC)
# Runs standalone on any Linux server with Docker + .env (no Node.js/source needed).
#
# Usage:
#   ./pull_deploy_server.sh --owner <github-user-or-org> [--image glider-prompt-studio] [--tag latest] [--port 4010] [--env-file .env] [--skip-mongo] [--prune]
#
# Optional environment variables (or values in .env):
#   GHCR_OWNER, GHCR_IMAGE, GHCR_TAG, GHCR_USER, GHCR_TOKEN (PAT with read:packages)
# ==============================================================================

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

ENV_FILE=""
OWNER=""
IMAGE_NAME=""
TAG=""
USERNAME=""
TOKEN=""
PORT_OVERRIDE=""
SKIP_MONGO=false
PRUNE=false

CONTAINER_NAME="glider-prompt-studio"
MONGO_CONTAINER="glider-mongo"
DOCKER_NETWORK="glider-net"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --owner) OWNER="${2:-}"; shift 2 ;;
    --image) IMAGE_NAME="${2:-}"; shift 2 ;;
    --tag) TAG="${2:-}"; shift 2 ;;
    --user) USERNAME="${2:-}"; shift 2 ;;
    --token) TOKEN="${2:-}"; shift 2 ;;
    --port) PORT_OVERRIDE="${2:-}"; shift 2 ;;
    --env-file) ENV_FILE="${2:-}"; shift 2 ;;
    --skip-mongo) SKIP_MONGO=true; shift ;;
    --prune) PRUNE=true; shift ;;
    *) echo "[ERROR] Unknown option: $1"; exit 1 ;;
  esac
done

echo "============================================================"
echo "  GliderPromptStudio - Pull GHCR & Deploy Server"
echo "  A product of Nexawaretech LLC"
echo "============================================================"

# 1. Check Docker (automatically uses sudo docker if current user is not in the docker group)
echo ""
echo "==> 1/6 Checking Docker prerequisites..."
command -v docker >/dev/null 2>&1 || { echo "[ERROR] Docker is required on the server."; exit 1; }
DOCKER_CMD=(docker)
if ! docker info >/dev/null 2>&1; then
  if command -v sudo >/dev/null 2>&1 && sudo -n docker info >/dev/null 2>&1; then
    DOCKER_CMD=(sudo docker)
    echo "    [OK] Docker daemon reachable via sudo docker"
  else
    echo "[ERROR] Docker daemon is not running or user '$(whoami)' lacks docker permission."
    echo "        Run: sudo usermod -aG docker $(whoami) && newgrp docker"
    exit 1
  fi
else
  echo "    [OK] Docker daemon is running"
fi

# 2. Validate .env.server (or fallback to .env)
echo ""
echo "==> 2/6 Validating server environment configuration..."
if [[ -z "$ENV_FILE" ]]; then
  if [[ -f "$ROOT_DIR/.env.server" ]]; then
    ENV_FILE="$ROOT_DIR/.env.server"
  else
    ENV_FILE="$ROOT_DIR/.env"
  fi
fi
if [[ ! -f "$ENV_FILE" ]]; then
  echo "[ERROR] Missing env file: $ROOT_DIR/.env.server (or .env)"
  echo "        Copy .env.server to $ROOT_DIR/.env.server with AUTH_SECRET, MONGODB_URI, CLIENT_ORIGIN, and SMTP settings."
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

OWNER="${OWNER:-${GHCR_OWNER:-santhoshsnairusa}}"
IMAGE_NAME="${IMAGE_NAME:-${GHCR_IMAGE:-glider-prompt-studio}}"
TAG="${TAG:-${GHCR_TAG:-latest}}"
USERNAME="${USERNAME:-${GHCR_USER:-$OWNER}}"
TOKEN="${TOKEN:-${GHCR_TOKEN:-${GITHUB_TOKEN:-}}}"
EFFECTIVE_PORT="${PORT_OVERRIDE:-${PORT:-4010}}"

if [[ -z "$OWNER" ]]; then
  echo "[ERROR] GHCR_OWNER is required. Pass --owner <github-user-or-org> or set GHCR_OWNER in $ENV_FILE."
  exit 1
fi

OWNER="$(echo "$OWNER" | tr '[:upper:]' '[:lower:]')"
IMAGE_NAME="$(echo "$IMAGE_NAME" | tr '[:upper:]' '[:lower:]')"
IMAGE_REF="ghcr.io/${OWNER}/${IMAGE_NAME}:${TAG}"

echo "    [OK] Image:    $IMAGE_REF"
echo "    [OK] Port:     $EFFECTIVE_PORT"
echo "    [OK] Env File: $ENV_FILE"

# 3. Authenticate (if token provided) & pull image from GHCR
echo ""
echo "==> 3/6 Pulling image from GitHub Container Registry..."
if [[ -n "$TOKEN" ]]; then
  printf '%s' "$TOKEN" | "${DOCKER_CMD[@]}" login ghcr.io -u "$USERNAME" --password-stdin
  echo "    [OK] Logged into ghcr.io as '$USERNAME'"
else
  echo "    [INFO] GHCR_TOKEN not set; pulling with existing Docker login or public package access."
fi

"${DOCKER_CMD[@]}" pull "$IMAGE_REF"
echo "    [OK] Pulled $IMAGE_REF"

# 4. Ensure Docker network & MongoDB 7 container (if local/Docker MongoDB is used)
echo ""
echo "==> 4/6 Preparing Docker network & database..."
if ! "${DOCKER_CMD[@]}" network inspect "$DOCKER_NETWORK" >/dev/null 2>&1; then
  "${DOCKER_CMD[@]}" network create "$DOCKER_NETWORK" >/dev/null
  echo "    [OK] Created Docker network '$DOCKER_NETWORK'"
else
  echo "    [OK] Using Docker network '$DOCKER_NETWORK'"
fi

EFFECTIVE_MONGO_URI="${DOCKER_MONGODB_URI:-${MONGODB_URI:-mongodb://glider-mongo:27017/glider_prompt_studio}}"
USE_LOCAL_DOCKER_MONGO=false

if [[ "$SKIP_MONGO" != "true" ]]; then
  if [[ "$EFFECTIVE_MONGO_URI" =~ ^mongodb://(127\.0\.0\.1|localhost|glider-mongo|mongo)(:[0-9]+)?(/.*)?$ ]]; then
    USE_LOCAL_DOCKER_MONGO=true
    # Rewrite localhost/127.0.0.1 to container DNS name so the app container reaches glider-mongo
    EFFECTIVE_MONGO_URI="$(echo "$EFFECTIVE_MONGO_URI" | sed -E 's#^mongodb://(127\.0\.0\.1|localhost)(:[0-9]+)?#mongodb://glider-mongo:27017#')"
  fi
fi

if [[ "$USE_LOCAL_DOCKER_MONGO" == "true" ]]; then
  if "${DOCKER_CMD[@]}" ps -a --format '{{.Names}}' | grep -qx "$MONGO_CONTAINER"; then
    if ! "${DOCKER_CMD[@]}" ps --format '{{.Names}}' | grep -qx "$MONGO_CONTAINER"; then
      "${DOCKER_CMD[@]}" start "$MONGO_CONTAINER" >/dev/null
      echo "    [OK] Started existing MongoDB container '$MONGO_CONTAINER'"
    else
      echo "    [OK] MongoDB container '$MONGO_CONTAINER' is already running"
    fi
    "${DOCKER_CMD[@]}" network connect "$DOCKER_NETWORK" "$MONGO_CONTAINER" 2>/dev/null || true
  else
    "${DOCKER_CMD[@]}" run -d \
      --name "$MONGO_CONTAINER" \
      --network "$DOCKER_NETWORK" \
      --restart unless-stopped \
      -v glider_mongo_data:/data/db \
      mongo:7 >/dev/null
    echo "    [OK] Created and started MongoDB 7 container '$MONGO_CONTAINER' (volume: glider_mongo_data)"
  fi
else
  echo "    [OK] Using external MongoDB configured in MONGODB_URI (skipped local container)"
fi

# Link shared server Ollama container (e.g. nexa-ollama) onto glider-net with DNS alias 'ollama'
EFFECTIVE_AI_PROVIDER="${GLOBAL_AI_PROVIDER:-ollama}"
EFFECTIVE_AI_MODEL="${GLOBAL_AI_MODEL:-qwen2.5:1.5b}"
EFFECTIVE_AI_ENDPOINT="${GLOBAL_AI_ENDPOINT_URL:-http://ollama:11434/v1/chat/completions}"

if [[ "$EFFECTIVE_AI_ENDPOINT" != *"host.docker.internal"* ]]; then
  SHARED_OLLAMA="$("${DOCKER_CMD[@]}" ps --format '{{.Names}}' 2>/dev/null | grep -i ollama | head -n1 || true)"
  if [[ -n "$SHARED_OLLAMA" ]]; then
    echo "    [INFO] Linking shared Ollama container '$SHARED_OLLAMA' onto '$DOCKER_NETWORK' (alias: ollama)..."
    "${DOCKER_CMD[@]}" network disconnect "$DOCKER_NETWORK" "$SHARED_OLLAMA" 2>/dev/null || true
    "${DOCKER_CMD[@]}" network connect --alias ollama "$DOCKER_NETWORK" "$SHARED_OLLAMA" 2>/dev/null || true
    echo "    [OK] Shared Ollama '$SHARED_OLLAMA' reachable at $EFFECTIVE_AI_ENDPOINT (model: $EFFECTIVE_AI_MODEL)"
  else
    echo "    [WARN] No running Ollama container detected; AI features will stay Orange until Ollama is running."
  fi
fi

# 5. Roll out new app container (capture previous image ID for automatic rollback)
echo ""
echo "==> 5/6 Deploying container '$CONTAINER_NAME'..."
PREVIOUS_IMAGE_ID=""
if "${DOCKER_CMD[@]}" ps -a --format '{{.Names}}' | grep -qx "$CONTAINER_NAME"; then
  PREVIOUS_IMAGE_ID="$("${DOCKER_CMD[@]}" inspect --format='{{.Image}}' "$CONTAINER_NAME" 2>/dev/null || true)"
  echo "    [INFO] Stopping previous container '$CONTAINER_NAME'..."
  "${DOCKER_CMD[@]}" stop "$CONTAINER_NAME" >/dev/null 2>&1 || true
  "${DOCKER_CMD[@]}" rm "$CONTAINER_NAME" >/dev/null 2>&1 || true
fi

start_app_container() {
  local img="$1"
  "${DOCKER_CMD[@]}" run -d \
    --name "$CONTAINER_NAME" \
    --network "$DOCKER_NETWORK" \
    --add-host=host.docker.internal:host-gateway \
    --restart unless-stopped \
    --env-file "$ENV_FILE" \
    -e "NODE_ENV=production" \
    -e "PORT=4010" \
    -e "MONGODB_URI=$EFFECTIVE_MONGO_URI" \
    -e "GLOBAL_AI_PROVIDER=$EFFECTIVE_AI_PROVIDER" \
    -e "GLOBAL_AI_MODEL=$EFFECTIVE_AI_MODEL" \
    -e "GLOBAL_AI_ENDPOINT_URL=$EFFECTIVE_AI_ENDPOINT" \
    -p "${EFFECTIVE_PORT}:4010" \
    -v glider_server_data:/app/server/data \
    -v glider_server_logs:/app/server/logs \
    "$img" >/dev/null
}

start_app_container "$IMAGE_REF"
echo "    [OK] Started container '$CONTAINER_NAME' on port $EFFECTIVE_PORT"

# 6. Verify live /api/health and UI HTTP 200 (with automatic rollback on failure)
echo ""
echo "==> 6/6 Verifying live health endpoint & UI..."
HEALTH_URL="http://127.0.0.1:${EFFECTIVE_PORT}/api/health"
UI_URL="http://127.0.0.1:${EFFECTIVE_PORT}/"

HEALTHY=false
for _ in $(seq 1 40); do
  sleep 0.5
  if curl -fsS "$HEALTH_URL" 2>/dev/null | grep -q '"ok":true'; then
    HEALTHY=true
    break
  fi
done

if [[ "$HEALTHY" != "true" ]]; then
  echo "[ERROR] New container failed health check at $HEALTH_URL"
  "${DOCKER_CMD[@]}" logs --tail 35 "$CONTAINER_NAME" || true

  if [[ -n "$PREVIOUS_IMAGE_ID" ]]; then
    echo "    [WARN] Rolling back '$CONTAINER_NAME' to previous image ($PREVIOUS_IMAGE_ID)..."
    "${DOCKER_CMD[@]}" rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
    start_app_container "$PREVIOUS_IMAGE_ID"
    echo "    [WARN] Rollback container started. Inspect logs before retrying deployment."
  fi
  exit 1
fi

UI_CODE="$(curl -s -o /dev/null -w '%{http_code}' "$UI_URL")"
if [[ "$UI_CODE" != "200" ]]; then
  echo "[ERROR] UI check failed ($UI_URL returned HTTP $UI_CODE)"
  exit 1
fi

AI_STATUS_URL="http://127.0.0.1:${EFFECTIVE_PORT}/api/ai/status?force=true"
AI_STATUS_JSON="$(curl -fsS --max-time 10 "$AI_STATUS_URL" 2>/dev/null || true)"
if echo "$AI_STATUS_JSON" | grep -q '"iconStatus":"green"'; then
  AI_SUMMARY="CONNECTED (Green · ${EFFECTIVE_AI_MODEL})"
else
  AI_SUMMARY="NOT CONNECTED (Orange · check nexa-ollama or GLOBAL_AI_ENDPOINT_URL)"
fi

if [[ "$PRUNE" == "true" ]]; then
  echo "    [INFO] Pruning unused dangling Docker images..."
  "${DOCKER_CMD[@]}" image prune -f >/dev/null
fi

SERVER_PUBLIC_HOST="${DEPLOY_SERVER_HOST:-192.168.0.128}"
echo ""
echo "============================================================"
echo "  SERVER DEPLOYMENT SUCCESSFUL - GliderPromptStudio (GHCR)"
echo "============================================================"
echo "    [OK] Image:     $IMAGE_REF"
echo "    [OK] Container: $CONTAINER_NAME"
echo "    [OK] URL:       http://${SERVER_PUBLIC_HOST}:${EFFECTIVE_PORT}"
echo "    [OK] Health:    $HEALTH_URL (ok=true)"
echo "    [OK] UI Check:  HTTP $UI_CODE"
echo "    [OK] Ollama AI: $AI_SUMMARY"
echo ""
echo "Useful commands:"
echo "  ${DOCKER_CMD[*]} logs -f $CONTAINER_NAME"
echo "  ${DOCKER_CMD[*]} ps --filter name=glider"
