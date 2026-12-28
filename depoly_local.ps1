<#
.SYNOPSIS
    Local deployment script for GliderPromptStudio.
.DESCRIPTION
    Prepares environment configuration, installs dependencies (if needed), builds
    shared/server/client workspaces, starts the production server serving both the
    API and React UI, and verifies the /api/health endpoint.
.PARAMETER Install
    Force running `npm install` even if node_modules already exists.
.PARAMETER SkipBuild
    Skip `npm run build` and start directly from existing dist outputs.
.PARAMETER RunTests
    Run `npm test` before starting the server.
.PARAMETER Background
    Start the production server in the background and exit once healthy.
.PARAMETER OpenBrowser
    Open http://localhost:<PORT> in the default browser once healthy.
.PARAMETER Port
    Override the listening port (defaults to PORT in .env or 4010).
.PARAMETER SkipMongoDocker
    Skip automatically starting the local `glider-mongo` Docker container when port 27017 is offline.
#>
[CmdletBinding()]
param(
    [switch]$Install,
    [switch]$SkipBuild,
    [switch]$RunTests,
    [switch]$Background,
    [switch]$OpenBrowser,
    [switch]$SkipMongoDocker,
    [int]$Port = 0
)

$ErrorActionPreference = 'Stop'

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootDir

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

Write-Host "====================================================" -ForegroundColor DarkCyan
Write-Host "  GliderPromptStudio - Local Deployment (depoly_local)" -ForegroundColor White
Write-Host "====================================================" -ForegroundColor DarkCyan

# 1. Check Node.js & npm
Write-Step "Checking prerequisites..."
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js is not installed or not on PATH. Install Node.js 20+ and retry."
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "npm is not installed or not on PATH."
}
$nodeVer = (node -v).Trim()
$npmVer = (npm -v).Trim()
Write-Ok "Node.js $nodeVer | npm $npmVer"

# 2. Ensure .env exists
Write-Step "Checking environment configuration..."
$envPath = Join-Path $RootDir ".env"
$envExamplePath = Join-Path $RootDir ".env.example"
if (-not (Test-Path $envPath)) {
    if (Test-Path $envExamplePath) {
        Copy-Item $envExamplePath $envPath
        Write-Ok "Created .env from .env.example"
    } else {
        Write-Warn ".env not found; using built-in defaults."
    }
} else {
    Write-Ok "Using existing .env"
}

# Read PORT and MONGODB_URI from .env if present
$effectivePort = 4010
$mongoUri = "mongodb://127.0.0.1:27017/glider_prompt_studio"
if (Test-Path $envPath) {
    foreach ($line in Get-Content $envPath) {
        $trimmed = $line.Trim()
        if ($trimmed -match '^PORT=(\d+)$') {
            $effectivePort = [int]$Matches[1]
        }
        if ($trimmed -match '^MONGODB_URI=(.+)$') {
            $mongoUri = $Matches[1].Trim()
        }
    }
}
if ($Port -gt 0) {
    $effectivePort = $Port
}
$env:PORT = "$effectivePort"

# 3. Ensure local MongoDB is running (auto-starts Docker `glider-mongo` if offline)
Write-Step "Checking MongoDB connectivity..."
function Test-LocalPort([string]$HostName, [int]$PortNum) {
    try {
        $tcp = New-Object System.Net.Sockets.TcpClient
        $async = $tcp.BeginConnect($HostName, $PortNum, $null, $null)
        if ($async.AsyncWaitHandle.WaitOne(800, $false)) {
            $tcp.EndConnect($async)
            $tcp.Close()
            return $true
        }
        $tcp.Close()
        return $false
    } catch {
        return $false
    }
}

$mongoReachable = Test-LocalPort "127.0.0.1" 27017

if ($mongoReachable) {
    Write-Ok "Local MongoDB detected on 127.0.0.1:27017 ($mongoUri)"
} elseif (-not $SkipMongoDocker -and ($mongoUri -match '127\.0\.0\.1:27017|localhost:27017')) {
    if (Get-Command docker -ErrorAction SilentlyContinue) {
        Write-Warn "MongoDB not running on 127.0.0.1:27017. Attempting to start Docker container 'glider-mongo'..."
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try {
            $null = docker info 2>&1
            if ($LASTEXITCODE -ne 0) {
                Write-Warn "Docker daemon is not running (start Docker Desktop to auto-launch MongoDB). Falling back to local JSON storage."
            } else {
                $existingContainer = (docker ps -a --filter "name=^/glider-mongo$" --format "{{.Names}}" 2>$null | Select-Object -First 1)
                if ($existingContainer -eq "glider-mongo") {
                    Write-Ok "Found existing 'glider-mongo' container — starting it..."
                    docker start glider-mongo 2>&1 | Out-Null
                } else {
                    Write-Ok "Creating and starting 'glider-mongo' container (mongo:7)..."
                    docker run -d --name glider-mongo -p 27017:27017 -v glider_mongo_data:/data/db mongo:7 2>&1 | Out-Null
                }

                if ($LASTEXITCODE -eq 0) {
                    for ($i = 0; $i -lt 30; $i++) {
                        Start-Sleep -Milliseconds 500
                        if (Test-LocalPort "127.0.0.1" 27017) {
                            $mongoReachable = $true
                            break
                        }
                    }
                    if ($mongoReachable) {
                        Write-Ok "Docker MongoDB ('glider-mongo') is ready on 127.0.0.1:27017"
                    } else {
                        Write-Warn "Container 'glider-mongo' started but port 27017 did not open within 15s."
                    }
                } else {
                    Write-Warn "Could not start 'glider-mongo' container. Server will use local JSON fallback."
                }
            }
        } finally {
            $ErrorActionPreference = $prevPref
        }
    } else {
        Write-Warn "MongoDB not reachable and Docker CLI not found. Server will use configured MONGODB_URI or fall back to local JSON storage."
    }
} else {
    Write-Warn "MongoDB not reachable on 127.0.0.1:27017. Server will use configured MONGODB_URI or fall back gracefully to local JSON storage."
}

# 4. Install dependencies if missing, requested, or workspace link is stale (e.g. after folder rename/copy)
$nodeModulesPath = Join-Path $RootDir "node_modules"
$sharedLinkDir = Join-Path $RootDir "node_modules\@glider\shared"
$sharedPkgInNodeModules = Join-Path $sharedLinkDir "package.json"
$expectedSharedDir = (Resolve-Path (Join-Path $RootDir "shared")).Path
$workspaceLinkBroken = -not (Test-Path $sharedPkgInNodeModules)
if (-not $workspaceLinkBroken) {
    try {
        $linkItem = Get-Item -LiteralPath $sharedLinkDir -Force -ErrorAction Stop
        if ($linkItem.Target) {
            $resolvedTarget = [System.IO.Path]::GetFullPath(($linkItem.Target | Select-Object -First 1))
            if ($resolvedTarget.TrimEnd('\') -ine $expectedSharedDir.TrimEnd('\')) {
                $workspaceLinkBroken = $true
            }
        }
    } catch {
        $workspaceLinkBroken = $true
    }
}

if ($Install -or -not (Test-Path $nodeModulesPath) -or $workspaceLinkBroken) {
    if ($workspaceLinkBroken -and (Test-Path $nodeModulesPath)) {
        Write-Warn "Detected broken or stale @glider/shared workspace link (folder moved/renamed). Relinking via npm install..."
    } else {
        Write-Step "Installing workspace dependencies..."
    }
    npm install
    if ($LASTEXITCODE -ne 0) { throw "npm install failed with exit code $LASTEXITCODE" }
    Write-Ok "Dependencies installed & workspace links verified"
} else {
    Write-Ok "Dependencies already installed (pass -Install to reinstall)"
}

# 5. Build shared, server, and client
if (-not $SkipBuild) {
    Write-Step "Building shared, server, and client workspaces..."
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build failed with exit code $LASTEXITCODE" }
    Write-Ok "Production build succeeded"
} else {
    Write-Warn "Skipping build (-SkipBuild)"
}

# 6. Optional test suite
if ($RunTests) {
    Write-Step "Running automated tests..."
    npm test
    if ($LASTEXITCODE -ne 0) { throw "npm test failed with exit code $LASTEXITCODE" }
    Write-Ok "All tests passed"
}

# 7. Stop any existing process listening on the target port
Write-Step "Checking port $effectivePort..."
$existingConns = Get-NetTCPConnection -LocalPort $effectivePort -State Listen -ErrorAction SilentlyContinue
if ($existingConns) {
    $pids = $existingConns | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($existingPid in $pids) {
        if ($existingPid -gt 0) {
            Write-Warn "Stopping existing process PID $existingPid on port $effectivePort..."
            Stop-Process -Id $existingPid -Force -ErrorAction SilentlyContinue
        }
    }
    Start-Sleep -Milliseconds 600
}

$serverEntry = Join-Path $RootDir "server\dist\index.js"
if (-not (Test-Path $serverEntry)) {
    throw "Server build output not found at $serverEntry. Run without -SkipBuild."
}

$appUrl = "http://localhost:$effectivePort"
$healthUrl = "$appUrl/api/health"

# 8. Start production server
Write-Step "Starting GliderPromptStudio on $appUrl ..."

$logDir = Join-Path $RootDir "server\data"
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
$pidFile = Join-Path $logDir "depoly_local.pid"

if ($Background) {
    $stdoutLog = Join-Path $logDir "server-stdout.log"
    $stderrLog = Join-Path $logDir "server-stderr.log"
    $proc = Start-Process -FilePath "node" `
        -ArgumentList "`"$serverEntry`"" `
        -WorkingDirectory $RootDir `
        -RedirectStandardOutput $stdoutLog `
        -RedirectStandardError $stderrLog `
        -PassThru `
        -WindowStyle Hidden

    Set-Content -Path $pidFile -Value $proc.Id

    # Wait for health check
    $healthy = $false
    $healthData = $null
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 500
        if ($proc.HasExited) {
            Write-Host (Get-Content $stderrLog -Raw -ErrorAction SilentlyContinue) -ForegroundColor Red
            throw "Server exited prematurely with code $($proc.ExitCode)."
        }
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
        throw "Server started (PID $($proc.Id)) but did not pass health check at $healthUrl within 15s. Check $stderrLog."
    }

    Write-Ok "GliderPromptStudio is running in background (PID: $($proc.Id))"
    Write-Ok "URL: $appUrl"
    Write-Ok "Storage mode: $($healthData.storage.mode)"
    Write-Host "    Logs: $stdoutLog" -ForegroundColor DarkGray
    Write-Host "    Stop: Stop-Process -Id $($proc.Id) -Force" -ForegroundColor DarkGray

    if ($OpenBrowser) {
        Start-Process $appUrl
    }
} else {
    if ($OpenBrowser) {
        Start-Job -ScriptBlock {
            param($url, $health)
            for ($i = 0; $i -lt 30; $i++) {
                Start-Sleep -Milliseconds 500
                try {
                    $r = Invoke-RestMethod -Uri $health -TimeoutSec 2
                    if ($r.ok) {
                        Start-Process $url
                        break
                    }
                } catch {}
            }
        } -ArgumentList $appUrl, $healthUrl | Out-Null
    }

    Write-Ok "Launching in foreground (press Ctrl+C to stop)..."
    Write-Ok "Open $appUrl in your browser once ready."
    Write-Host ""
    & node $serverEntry
}
