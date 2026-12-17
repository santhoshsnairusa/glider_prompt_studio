<#
.SYNOPSIS
    Production server deployment script for GliderPromptStudio (Nexawaretech LLC).
.DESCRIPTION
    Validates production environment (.env, MongoDB, SMTP, CLIENT_ORIGIN), optionally
    pulls latest Git changes, installs dependencies with `npm ci`, builds shared/server/client,
    runs automated tests, restarts the production server (PM2 if installed, or managed
    background Node process), and verifies /api/health and UI HTTP 200.
.PARAMETER GitPull
    Run `git pull --ff-only` before installing and building.
.PARAMETER Install
    Force clean dependency install (`npm ci`).
.PARAMETER SkipBuild
    Skip `npm run build` and deploy existing dist outputs.
.PARAMETER SkipTests
    Skip automated test suite (`npm test`) during deployment.
.PARAMETER AllowFallback
    Allow deploying even if local MongoDB check fails (uses JSON fallback).
.PARAMETER Foreground
    Run the Node production server in the foreground (useful for Windows Service / Docker).
.PARAMETER NoPm2
    Do not use PM2 even if installed; manage process directly with PID file.
.PARAMETER Port
    Override listening PORT (defaults to PORT in .env or 4010).
#>
[CmdletBinding()]
param(
    [switch]$GitPull,
    [switch]$Install,
    [switch]$SkipBuild,
    [switch]$SkipTests,
    [switch]$AllowFallback,
    [switch]$Foreground,
    [switch]$NoPm2,
    [int]$Port = 0
)

$ErrorActionPreference = 'Stop'

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootDir

$AppName = 'glider-prompt-studio'

function Write-Step([string]$Message) {
    Write-Host ""
    Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Ok([string]$Message) {
    Write-Host "    [OK] $Message" -ForegroundColor Green
}

function Write-Warn([string]$Message) {
    Write-Host "    [WARN] $Message" -ForegroundColor Yellow
}

function Write-Err([string]$Message) {
    Write-Host "    [ERROR] $Message" -ForegroundColor Red
}

Write-Host "============================================================" -ForegroundColor DarkCyan
Write-Host "  GliderPromptStudio - Production Deploy (deploy_server)" -ForegroundColor White
Write-Host "  A product of Nexawaretech LLC" -ForegroundColor Gray
Write-Host "============================================================" -ForegroundColor DarkCyan

# 1. Check prerequisites
Write-Step "1/7 Checking runtime prerequisites..."
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js 20+ is required on the production server."
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "npm is required on the production server."
}
$nodeVer = (node -v).Trim()
$npmVer = (npm -v).Trim()
Write-Ok "Node.js $nodeVer | npm $npmVer"

# 2. Validate production .env
Write-Step "2/7 Validating production .env configuration..."
$envPath = Join-Path $RootDir ".env"
if (-not (Test-Path $envPath)) {
    throw "Missing production .env file at $envPath. Copy .env.example to .env and configure MONGODB_URI, CLIENT_ORIGIN, and SMTP settings before deploying."
}

$envMap = @{}
foreach ($line in Get-Content $envPath) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
    $idx = $trimmed.IndexOf('=')
    if ($idx -gt 0) {
        $k = $trimmed.Substring(0, $idx).Trim()
        $v = $trimmed.Substring($idx + 1).Trim()
        $envMap[$k] = $v
    }
}

$effectivePort = if ($Port -gt 0) { $Port } elseif ($envMap.ContainsKey('PORT') -and $envMap['PORT']) { [int]$envMap['PORT'] } else { 4010 }
$mongoUri = if ($envMap.ContainsKey('MONGODB_URI')) { $envMap['MONGODB_URI'] } else { '' }
$clientOrigin = if ($envMap.ContainsKey('CLIENT_ORIGIN')) { $envMap['CLIENT_ORIGIN'] } else { '' }
$smtpHost = if ($envMap.ContainsKey('SMTP_HOST')) { $envMap['SMTP_HOST'] } else { '' }

if (-not $mongoUri) {
    throw "MONGODB_URI is empty in .env. Set a valid MongoDB connection string for production."
}
Write-Ok "PORT=$effectivePort | MONGODB_URI configured"

if ($clientOrigin -match 'localhost') {
    Write-Warn "CLIENT_ORIGIN is set to '$clientOrigin'. Update this to your production domain if serving frontend separately."
}
if ($smtpHost) {
    Write-Ok "Feedback SMTP configured ($smtpHost)"
} else {
    Write-Warn "SMTP_HOST is not set; customer feedback will be stored in DB/outbox without sending email."
}

# Check local MongoDB reachability if URI points to localhost/127.0.0.1
if ($mongoUri -match 'mongodb://(127\.0\.0\.1|localhost):(\d+)') {
    $mongoPort = [int]$Matches[2]
    $mongoReachable = $false
    try {
        $tcp = New-Object System.Net.Sockets.TcpClient
        $async = $tcp.BeginConnect('127.0.0.1', $mongoPort, $null, $null)
        if ($async.AsyncWaitHandle.WaitOne(1200, $false)) {
            $tcp.EndConnect($async)
            $mongoReachable = $true
        }
        $tcp.Close()
    } catch {
        $mongoReachable = $false
    }

    if ($mongoReachable) {
        Write-Ok "MongoDB reachable on 127.0.0.1:$mongoPort"
    } elseif ($AllowFallback) {
        Write-Warn "MongoDB not reachable on 127.0.0.1:$mongoPort (-AllowFallback set; server will use local JSON fallback)."
    } else {
        Write-Err "MongoDB is not reachable on 127.0.0.1:$mongoPort."
        throw "Start MongoDB service before production deploy, configure a remote MONGODB_URI, or pass -AllowFallback."
    }
}

$env:NODE_ENV = 'production'
$env:PORT = "$effectivePort"

# 3. Optional Git pull
if ($GitPull) {
    Write-Step "3/7 Pulling latest code from Git..."
    git pull --ff-only
    if ($LASTEXITCODE -ne 0) { throw "git pull failed with exit code $LASTEXITCODE" }
    Write-Ok "Repository updated"
} else {
    Write-Step "3/7 Skipping Git pull (pass -GitPull to sync from remote)"
}

# 4. Install dependencies
Write-Step "4/7 Verifying workspace dependencies..."
$nodeModulesPath = Join-Path $RootDir "node_modules"
$lockFilePath = Join-Path $RootDir "package-lock.json"
if ($Install -or -not (Test-Path $nodeModulesPath)) {
    if (Test-Path $lockFilePath) {
        npm ci
    } else {
        npm install
    }
    if ($LASTEXITCODE -ne 0) { throw "Dependency installation failed with exit code $LASTEXITCODE" }
    Write-Ok "Dependencies installed cleanly"
} else {
    Write-Ok "Dependencies present (pass -Install to run clean npm ci)"
}

# 5. Production build & artifact verification
Write-Step "5/7 Building production artifacts..."
if (-not $SkipBuild) {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Production build failed with exit code $LASTEXITCODE" }
    Write-Ok "Build completed (shared, server, client)"
} else {
    Write-Warn "Skipping build (-SkipBuild)"
}

$serverEntry = Join-Path $RootDir "server\dist\index.js"
$clientIndex = Join-Path $RootDir "client\dist\index.html"
$clientFavicon = Join-Path $RootDir "client\dist\favicon.ico"
foreach ($artifact in @($serverEntry, $clientIndex, $clientFavicon)) {
    if (-not (Test-Path $artifact)) {
        throw "Required production artifact missing: $artifact. Run without -SkipBuild."
    }
}
Write-Ok "Verified dist artifacts (server/dist/index.js, client/dist/index.html, favicon.ico)"

# 6. Automated test gate
if (-not $SkipTests) {
    Write-Step "6/7 Running pre-deployment verification tests..."
    npm test
    if ($LASTEXITCODE -ne 0) { throw "Pre-deployment tests failed with exit code $LASTEXITCODE. Deployment aborted." }
    Write-Ok "All automated tests passed"
} else {
    Write-Step "6/7 Skipping tests (-SkipTests)"
}

# 7. Restart production process & verify live health
Write-Step "7/7 Deploying production server on port $effectivePort..."
$logDir = Join-Path $RootDir "server\logs"
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
$pidFile = Join-Path $logDir "deploy_server.pid"
$stdoutLog = Join-Path $logDir "production-stdout.log"
$stderrLog = Join-Path $logDir "production-stderr.log"

$healthUrl = "http://127.0.0.1:$effectivePort/api/health"
$uiUrl = "http://127.0.0.1:$effectivePort/"

$hasPm2 = (-not $NoPm2) -and (-not $Foreground) -and (Get-Command pm2 -ErrorAction SilentlyContinue)

if ($hasPm2) {
    Write-Ok "PM2 detected — managing process '$AppName' via PM2"
    $pm2List = pm2 jlist | Out-String
    if ($pm2List -match "`"name`":`"$AppName`"") {
        pm2 restart $AppName --update-env
    } else {
        pm2 start $serverEntry --name $AppName --cwd $RootDir --output $stdoutLog --error $stderrLog --time
    }
    if ($LASTEXITCODE -ne 0) { throw "PM2 failed to start $AppName" }
    pm2 save | Out-Null
} elseif ($Foreground) {
    # Stop existing listener on port first
    $existingConns = Get-NetTCPConnection -LocalPort $effectivePort -State Listen -ErrorAction SilentlyContinue
    if ($existingConns) {
        $pids = $existingConns | Select-Object -ExpandProperty OwningProcess -Unique
        foreach ($existingPid in $pids) {
            if ($existingPid -gt 0) {
                Write-Warn "Stopping previous process PID $existingPid on port $effectivePort..."
                Stop-Process -Id $existingPid -Force -ErrorAction SilentlyContinue
            }
        }
        Start-Sleep -Milliseconds 600
    }
    Write-Ok "Starting GliderPromptStudio in foreground (NODE_ENV=production, PORT=$effectivePort)..."
    & node $serverEntry
    exit $LASTEXITCODE
} else {
    # Stop tracked PID or existing listener on target port
    if (Test-Path $pidFile) {
        $oldPid = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
        if ($oldPid -match '^\d+$') {
            Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue
        }
    }
    $existingConns = Get-NetTCPConnection -LocalPort $effectivePort -State Listen -ErrorAction SilentlyContinue
    if ($existingConns) {
        $pids = $existingConns | Select-Object -ExpandProperty OwningProcess -Unique
        foreach ($existingPid in $pids) {
            if ($existingPid -gt 0) {
                Write-Warn "Stopping previous process PID $existingPid on port $effectivePort..."
                Stop-Process -Id $existingPid -Force -ErrorAction SilentlyContinue
            }
        }
        Start-Sleep -Milliseconds 700
    }

    $proc = Start-Process -FilePath "node" `
        -ArgumentList "`"$serverEntry`"" `
        -WorkingDirectory $RootDir `
        -RedirectStandardOutput $stdoutLog `
        -RedirectStandardError $stderrLog `
        -PassThru `
        -WindowStyle Hidden

    Set-Content -Path $pidFile -Value $proc.Id
    Write-Ok "Started production Node process (PID: $($proc.Id))"
}

# Wait for live /api/health and UI HTTP 200
$healthy = $false
$healthData = $null
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 500
    try {
        $healthData = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2
        if ($healthData.ok) {
            $healthy = $true
            break
        }
    } catch {
        # keep waiting
    }
}

if (-not $healthy) {
    Write-Err "Production server did not become healthy at $healthUrl within 20s."
    if (Test-Path $stderrLog) {
        Write-Host "--- Recent stderr log ---" -ForegroundColor Red
        Get-Content $stderrLog -Tail 25
    }
    throw "Production deployment health check failed."
}

$uiResp = Invoke-WebRequest -Uri $uiUrl -UseBasicParsing -TimeoutSec 5
if ($uiResp.StatusCode -ne 200) {
    throw "UI endpoint $uiUrl returned HTTP $($uiResp.StatusCode)"
}

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  DEPLOYMENT SUCCESSFUL - GliderPromptStudio (Production)" -ForegroundColor White
Write-Host "============================================================" -ForegroundColor Green
Write-Ok "URL:          http://localhost:$effectivePort"
Write-Ok "Health:       $healthUrl (ok=true)"
Write-Ok "UI Check:     HTTP $($uiResp.StatusCode)"
Write-Ok "Storage Mode: $($healthData.storage.mode)"
Write-Ok "Logs:         $stdoutLog"
if ($hasPm2) {
    Write-Host "    Manage:   pm2 status | pm2 logs $AppName | pm2 restart $AppName" -ForegroundColor DarkGray
} elseif (Test-Path $pidFile) {
    $runningPid = (Get-Content $pidFile -First 1).Trim()
    Write-Host "    PID:      $runningPid (Stop: Stop-Process -Id $runningPid -Force)" -ForegroundColor DarkGray
}
