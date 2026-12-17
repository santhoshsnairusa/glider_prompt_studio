#!/usr/bin/env bash
# ==============================================================================
# GliderPromptStudio — Build & Push Docker Image to GHCR (Nexawaretech LLC)
# Usage:
#   ./build_push_ghcr.sh --owner <github-user-or-org> [--image glider-prompt-studio] [--tag v1.0.0] [--platform linux/amd64] [--no-latest] [--skip-tests] [--dry-run]
# Environment variables (optional, overridden by CLI flags):
#   GHCR_OWNER, GHCR_IMAGE, GHCR_TAG, GHCR_USER, GHCR_TOKEN (PAT with write:packages)
# ==============================================================================

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

# Load non-empty defaults from .env if present
if [[ -f "$ROOT_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/.env"
  set +a
fi

OWNER="${GHCR_OWNER:-santhoshsnairusa}"
IMAGE_NAME="${GHCR_IMAGE:-glider-prompt-studio}"
TAG="${GHCR_TAG:-latest}"
USERNAME="${GHCR_USER:-}"
TOKEN="${GHCR_TOKEN:-${GITHUB_TOKEN:-}}"
PLATFORM="linux/amd64"
NO_LATEST=false
SKIP_TESTS=false
DRY_RUN=false
DEPLOY_SERVER=false
SYNC_ENV=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --owner) OWNER="${2:-}"; shift 2 ;;
    --image) IMAGE_NAME="${2:-}"; shift 2 ;;
    --tag) TAG="${2:-}"; shift 2 ;;
    --user) USERNAME="${2:-}"; shift 2 ;;
    --token) TOKEN="${2:-}"; shift 2 ;;
    --platform) PLATFORM="${2:-}"; shift 2 ;;
    --no-latest) NO_LATEST=true; shift ;;
    --skip-tests) SKIP_TESTS=true; shift ;;
    --dry-run) DRY_RUN=true; shift ;;
    --deploy-server) DEPLOY_SERVER=true; shift ;;
    --sync-env) SYNC_ENV=true; shift ;;
    *) echo "[ERROR] Unknown option: $1"; exit 1 ;;
  esac
done

echo "============================================================"
echo "  GliderPromptStudio - Build & Push to GHCR"
echo "  A product of Nexawaretech LLC"
echo "============================================================"

# 1. Verify Docker
echo ""
echo "==> 1/5 Checking Docker prerequisites..."
command -v docker >/dev/null 2>&1 || { echo "[ERROR] Docker CLI is required."; exit 1; }
docker info >/dev/null 2>&1 || { echo "[ERROR] Docker daemon is not running."; exit 1; }
echo "    [OK] Docker daemon is running"

# 2. Resolve GHCR metadata
echo ""
echo "==> 2/5 Resolving GHCR image metadata..."
if [[ -z "$OWNER" ]] && command -v git >/dev/null 2>&1; then
  REMOTE_URL="$(git remote get-url origin 2>/dev/null || true)"
  if [[ "$REMOTE_URL" =~ github\.com[:/]([^/]+)/ ]]; then
    OWNER="${BASH_REMATCH[1]}"
  fi
fi

if [[ -z "$OWNER" ]]; then
  if [[ "$DRY_RUN" == "true" ]]; then
    OWNER="nexawaretech"
    echo "    [WARN] GHCR_OWNER not provided; using placeholder '$OWNER' for --dry-run."
  else
    echo "[ERROR] GHCR_OWNER is required. Pass --owner <github-user-or-org> or set GHCR_OWNER."
    exit 1
  fi
fi

OWNER="$(echo "$OWNER" | tr '[:upper:]' '[:lower:]')"
IMAGE_NAME="$(echo "$IMAGE_NAME" | tr '[:upper:]' '[:lower:]')"
USERNAME="${USERNAME:-$OWNER}"

APP_VERSION="$(node -p "require('./package.json').version" 2>/dev/null || echo "1.0.0")"
VCS_REF="$(git rev-parse --short HEAD 2>/dev/null || echo "local")"
BUILD_DATE="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"

if [[ -z "$TAG" ]]; then
  if [[ "$VCS_REF" != "local" ]]; then
    TAG="v${APP_VERSION}-${VCS_REF}"
  else
    TAG="v${APP_VERSION}"
  fi
fi

REPO_REF="ghcr.io/${OWNER}/${IMAGE_NAME}"
PRIMARY_REF="${REPO_REF}:${TAG}"
LATEST_REF="${REPO_REF}:latest"

echo "    [OK] Repository:  $REPO_REF"
echo "    [OK] Primary Tag: $PRIMARY_REF"
if [[ "$NO_LATEST" != "true" && "$TAG" != "latest" ]]; then
  echo "    [OK] Alias Tag:   $LATEST_REF"
fi
echo "    [OK] Platform:    $PLATFORM"

# 3. Optional test gate
echo ""
if [[ "$SKIP_TESTS" != "true" ]]; then
  echo "==> 3/5 Running automated tests before Docker build..."
  npm test
  echo "    [OK] All automated tests passed"
else
  echo "==> 3/5 Skipping tests (--skip-tests)"
fi

# 4. Login (if pushing) & build
echo ""
if [[ "$DRY_RUN" != "true" ]]; then
  if [[ -n "$TOKEN" ]]; then
    echo "==> Authenticating to ghcr.io as '$USERNAME'..."
    printf '%s' "$TOKEN" | docker login ghcr.io -u "$USERNAME" --password-stdin
    echo "    [OK] Authenticated to ghcr.io"
  else
    echo "    [WARN] GHCR_TOKEN not set; using existing Docker credentials for ghcr.io."
  fi
fi

echo "==> 4/5 Building production Docker image..."
TAG_ARGS=(--tag "$PRIMARY_REF")
if [[ "$NO_LATEST" != "true" && "$TAG" != "latest" ]]; then
  TAG_ARGS+=(--tag "$LATEST_REF")
fi

if [[ "$PLATFORM" == *","* ]]; then
  PUSH_ARGS=()
  if [[ "$DRY_RUN" != "true" ]]; then
    PUSH_ARGS+=(--push)
  fi
  docker buildx build \
    --platform "$PLATFORM" \
    --file "$ROOT_DIR/Dockerfile" \
    --build-arg "BUILD_DATE=$BUILD_DATE" \
    --build-arg "VCS_REF=$VCS_REF" \
    --build-arg "VERSION=$APP_VERSION" \
    "${TAG_ARGS[@]}" \
    "${PUSH_ARGS[@]}" \
    "$ROOT_DIR"
else
  docker build \
    --platform "$PLATFORM" \
    --file "$ROOT_DIR/Dockerfile" \
    --build-arg "BUILD_DATE=$BUILD_DATE" \
    --build-arg "VCS_REF=$VCS_REF" \
    --build-arg "VERSION=$APP_VERSION" \
    "${TAG_ARGS[@]}" \
    "$ROOT_DIR"

  echo ""
  if [[ "$DRY_RUN" == "true" ]]; then
    echo "==> 5/5 Dry-run enabled — skipping push to GHCR."
  else
    echo "==> 5/5 Pushing image tags to GHCR..."
    docker push "$PRIMARY_REF"
    echo "    [OK] Pushed $PRIMARY_REF"
    if [[ "$NO_LATEST" != "true" && "$TAG" != "latest" ]]; then
      docker push "$LATEST_REF"
      echo "    [OK] Pushed $LATEST_REF"
    fi
  fi
fi

echo ""
echo "============================================================"
if [[ "$DRY_RUN" == "true" ]]; then
  echo "  DRY-RUN BUILD COMPLETE (Not Pushed)"
else
  echo "  GHCR BUILD & PUSH SUCCESSFUL"
fi
echo "============================================================"
echo "    [OK] Image: $PRIMARY_REF"
echo ""
echo "Deploy on production server (nexaadmin@192.168.0.128) with:"
echo "  Remote SSH: ./deploy_remote_server.sh --owner $OWNER --tag $TAG --prune"
echo "  On server:  ./pull_deploy_server.sh --owner $OWNER --tag $TAG --prune"

if [[ "$DEPLOY_SERVER" == "true" ]]; then
  if [[ "$DRY_RUN" == "true" ]]; then
    echo "    [WARN] Skipping --deploy-server because --dry-run did not push to GHCR."
  else
    REMOTE_ARGS=(--owner "$OWNER" --image "$IMAGE_NAME" --tag "$TAG" --prune)
    [[ "$SYNC_ENV" == "true" ]] && REMOTE_ARGS+=(--sync-env)
    bash "$ROOT_DIR/deploy_remote_server.sh" "${REMOTE_ARGS[@]}"
  fi
fi
