#!/usr/bin/env bash
# Production server deployment script for GliderPromptStudio (Nexawaretech LLC)
# Usage:
#   ./deploy_server.sh [--git-pull] [--install] [--skip-build] [--skip-tests] [--allow-fallback] [--foreground] [--no-pm2] [--port 4010]

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

APP_NAME="glider-prompt-studio"
GIT_PULL=false
INSTALL=false
SKIP_BUILD=false
SKIP_TESTS=false
ALLOW_FALLBACK=false
FOREGROUND=false
NO_PM2=false
PORT_OVERRIDE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --git-pull) GIT_PULL=true; shift ;;
    --install) INSTALL=true; shift ;;
    --skip-build) SKIP_BUILD=true; shift ;;
    --skip-tests) SKIP_TESTS=true; shift ;;
    --allow-fallback) ALLOW_FALLBACK=true; shift ;;
    --foreground) FOREGROUND=true; shift ;;
    --no-pm2) NO_PM2=true; shift ;;
    --port) PORT_OVERRIDE="${2:-}"; shift 2 ;;
    *) echo "Unknown option: $1"; exit 1 ;;
  esac
done

echo "============================================================"
echo "  GliderPromptStudio - Production Deploy (deploy_server)"
echo "  A product of Nexawaretech LLC"
echo "============================================================"

# 1. Check Node.js & npm
echo ""
echo "==> 1/7 Checking runtime prerequisites..."
command -v node >/dev/null 2>&1 || { echo "[ERROR] Node.js 20+ is required."; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "[ERROR] npm is required."; exit 1; }
echo "    [OK] Node.js $(node -v) | npm $(npm -v)"

# 2. Validate .env
echo ""
echo "==> 2/7 Validating production .env..."
if [[ ! -f "$ROOT_DIR/.env" ]]; then
  echo "[ERROR] Missing $ROOT_DIR/.env. Copy .env.example to .env and configure production secrets."
  exit 1
fi

set -a
# shellcheck disable=SC1091
source "$ROOT_DIR/.env"
set +a

export NODE_ENV=production
export PORT="${PORT_OVERRIDE:-${PORT:-4010}}"

if [[ -z "${MONGODB_URI:-}" ]]; then
  echo "[ERROR] MONGODB_URI is not configured in .env."
  exit 1
fi
echo "    [OK] PORT=$PORT | MONGODB_URI configured"

if [[ "${CLIENT_ORIGIN:-}" == *"localhost"* ]]; then
  echo "    [WARN] CLIENT_ORIGIN is '${CLIENT_ORIGIN}'. Update to your production domain if needed."
fi

if [[ -n "${SMTP_HOST:-}" ]]; then
  echo "    [OK] Feedback SMTP configured ($SMTP_HOST)"
else
  echo "    [WARN] SMTP_HOST is not set; customer feedback will queue in DB/outbox."
fi

# Check local MongoDB port if URI points to localhost/127.0.0.1
if [[ "$MONGODB_URI" =~ ^mongodb://(127\.0\.0\.1|localhost):([0-9]+) ]]; then
  MONGO_PORT="${BASH_REMATCH[2]}"
  if (echo >/dev/tcp/127.0.0.1/"$MONGO_PORT") 2>/dev/null; then
    echo "    [OK] MongoDB reachable on 127.0.0.1:$MONGO_PORT"
  elif [[ "$ALLOW_FALLBACK" == "true" ]]; then
    echo "    [WARN] MongoDB unreachable on 127.0.0.1:$MONGO_PORT (--allow-fallback set)."
  else
    echo "[ERROR] MongoDB unreachable on 127.0.0.1:$MONGO_PORT. Start mongod or pass --allow-fallback."
    exit 1
  fi
fi

# 3. Optional Git pull
echo ""
if [[ "$GIT_PULL" == "true" ]]; then
  echo "==> 3/7 Pulling latest changes from Git..."
  git pull --ff-only
  echo "    [OK] Repository updated"
else
  echo "==> 3/7 Skipping Git pull (pass --git-pull to update from remote)"
fi

# 4. Dependencies
echo ""
echo "==> 4/7 Verifying workspace dependencies..."
if [[ "$INSTALL" == "true" || ! -d "$ROOT_DIR/node_modules" ]]; then
  if [[ -f "$ROOT_DIR/package-lock.json" ]]; then
    npm ci
  else
    npm install
  fi
  echo "    [OK] Dependencies installed"
else
  echo "    [OK] Dependencies present (pass --install for clean npm ci)"
fi

# 5. Production build
echo ""
echo "==> 5/7 Building production artifacts..."
if [[ "$SKIP_BUILD" != "true" ]]; then
  npm run build
  echo "    [OK] Build completed"
else
  echo "    [WARN] Skipping build (--skip-build)"
fi

for artifact in "$ROOT_DIR/server/dist/index.js" "$ROOT_DIR/client/dist/index.html" "$ROOT_DIR/client/dist/favicon.ico"; do
  if [[ ! -f "$artifact" ]]; then
    echo "[ERROR] Missing production artifact: $artifact"
    exit 1
  fi
done
echo "    [OK] Verified dist artifacts"

# 6. Automated test gate
echo ""
if [[ "$SKIP_TESTS" != "true" ]]; then
  echo "==> 6/7 Running pre-deployment verification tests..."
  npm test
  echo "    [OK] All tests passed"
else
  echo "==> 6/7 Skipping tests (--skip-tests)"
fi

# 7. Start/restart production server
echo ""
echo "==> 7/7 Deploying production server on port $PORT..."
LOG_DIR="$ROOT_DIR/server/logs"
mkdir -p "$LOG_DIR"
PID_FILE="$LOG_DIR/deploy_server.pid"
STDOUT_LOG="$LOG_DIR/production-stdout.log"
STDERR_LOG="$LOG_DIR/production-stderr.log"

if [[ "$FOREGROUND" == "true" ]]; then
  echo "    [OK] Starting in foreground (NODE_ENV=production, PORT=$PORT)..."
  exec node "$ROOT_DIR/server/dist/index.js"
elif [[ "$NO_PM2" != "true" ]] && command -v pm2 >/dev/null 2>&1; then
  echo "    [OK] PM2 detected — deploying '$APP_NAME'"
  if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
    pm2 restart "$APP_NAME" --update-env
  else
    pm2 start "$ROOT_DIR/server/dist/index.js" --name "$APP_NAME" --cwd "$ROOT_DIR" --output "$STDOUT_LOG" --error "$STDERR_LOG" --time
  fi
  pm2 save >/dev/null 2>&1 || true
else
  if [[ -f "$PID_FILE" ]]; then
    OLD_PID="$(cat "$PID_FILE" || true)"
    if [[ -n "$OLD_PID" ]] && kill -0 "$OLD_PID" 2>/dev/null; then
      echo "    [WARN] Stopping previous process PID $OLD_PID..."
      kill "$OLD_PID" || true
      sleep 1
    fi
  fi
  nohup node "$ROOT_DIR/server/dist/index.js" >>"$STDOUT_LOG" 2>>"$STDERR_LOG" &
  NEW_PID=$!
  echo "$NEW_PID" > "$PID_FILE"
  echo "    [OK] Started production Node process (PID: $NEW_PID)"
fi

# Verify /api/health and UI HTTP 200
HEALTH_URL="http://127.0.0.1:$PORT/api/health"
UI_URL="http://127.0.0.1:$PORT/"

HEALTHY=false
for _ in $(seq 1 40); do
  sleep 0.5
  if curl -fsS "$HEALTH_URL" | grep -q '"ok":true'; then
    HEALTHY=true
    break
  fi
done

if [[ "$HEALTHY" != "true" ]]; then
  echo "[ERROR] Health check failed at $HEALTH_URL"
  tail -n 25 "$STDERR_LOG" 2>/dev/null || true
  exit 1
fi

UI_CODE="$(curl -s -o /dev/null -w '%{http_code}' "$UI_URL")"
if [[ "$UI_CODE" != "200" ]]; then
  echo "[ERROR] UI check failed ($UI_URL returned HTTP $UI_CODE)"
  exit 1
fi

echo ""
echo "============================================================"
echo "  DEPLOYMENT SUCCESSFUL - GliderPromptStudio (Production)"
echo "============================================================"
echo "    [OK] URL:      http://localhost:$PORT"
echo "    [OK] Health:   $HEALTH_URL (ok=true)"
echo "    [OK] UI Check: HTTP $UI_CODE"
echo "    [OK] Logs:     $STDOUT_LOG"
