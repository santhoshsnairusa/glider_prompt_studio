<#
.SYNOPSIS
    Pull GliderPromptStudio image from GHCR and deploy on a Windows/Docker server.
.DESCRIPTION
    Standalone server deployment script (requires only Docker + .env on the server).
    Logs into ghcr.io when GHCR_TOKEN is provided, pulls ghcr.io/<owner>/<image>:<tag>,
    ensures MongoDB 7 (glider-mongo) is running when local MongoDB is configured,
    deploys the container with automatic rollback if /api/health fails, and verifies
    both /api/health and UI HTTP 200.
.PARAMETER Owner
    GitHub username or organization name (lowercase). Can also be set via GHCR_OWNER in .env.
.PARAMETER ImageName
    GHCR package/image name (default: glider-prompt-studio).
.PARAMETER Tag
    Image tag to pull and deploy (default: latest or GHCR_TAG).
.PARAMETER Username
    GitHub username for private GHCR package login (defaults to Owner / GHCR_USER).
.PARAMETER Token
    GitHub PAT with `read:packages` scope (or set GHCR_TOKEN env var). Not needed for public packages.
.PARAMETER Port
    Host port to expose GliderPromptStudio (defaults to PORT in .env or 4010).
.PARAMETER EnvFile
    Path to the production .env file (defaults to .\.env).
.PARAMETER SkipMongo
    Skip managing a local Docker MongoDB container (use when connecting to external/Atlas MongoDB).
.PARAMETER Prune
    Prune dangling Docker images after successful deployment.
.EXAMPLE
    .\pull_deploy_server.ps1 -Owner nexawaretech -Tag latest
#>
[CmdletBinding()]
param(
    [string]$Owner = '',
    [string]$ImageName = '',
    [string]$Tag = '',
    [string]$Username = '',
    [string]$Token = '',
    [int]$Port = 0,
    [string]$EnvFile = '',
    [switch]$SkipMongo,
    [switch]$Prune
)

$ErrorActionPreference = 'Stop'

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootDir

$ContainerName = 'glider-prompt-studio'
$MongoContainer = 'glider-mongo'
$DockerNetwork = 'glider-net'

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

function Invoke-Native {
    param(
        [Parameter(Mandatory)][string]$FilePath,
        [string[]]$Arguments = @(),
        [switch]$Quiet
    )
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        if ($Quiet) {
            & $FilePath @Arguments *> $null
        } else {
            & $FilePath @Arguments | Out-Host
        }
        return [int]$LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevPref
    }
}

Write-Host "============================================================" -ForegroundColor DarkCyan
Write-Host "  GliderPromptStudio - Pull GHCR & Deploy Server" -ForegroundColor White
Write-Host "  A product of Nexawaretech LLC" -ForegroundColor Gray
Write-Host "============================================================" -ForegroundColor DarkCyan

# 1. Check Docker
Write-Step "1/6 Checking Docker prerequisites..."
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Docker is required on the server."
}
if ((Invoke-Native -FilePath 'docker' -Arguments @('info', '--format', '{{.ServerVersion}}') -Quiet) -ne 0) {
    throw "Docker daemon is not running."
}
Write-Ok "Docker daemon is running"

# 2. Validate .env.server (or fallback to .env)
Write-Step "2/6 Validating server environment configuration..."
$resolvedEnvFile = if ($EnvFile) {
    $EnvFile
} elseif (Test-Path (Join-Path $RootDir '.env.server')) {
    Join-Path $RootDir '.env.server'
} else {
    Join-Path $RootDir '.env'
}
if (-not (Test-Path $resolvedEnvFile)) {
    throw "Missing env file at $resolvedEnvFile. Copy .env.server.example to .env.server and configure production secrets."
}

$envMap = @{}
foreach ($line in Get-Content $resolvedEnvFile) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
    $idx = $trimmed.IndexOf('=')
    if ($idx -gt 0) {
        $k = $trimmed.Substring(0, $idx).Trim()
        $v = $trimmed.Substring($idx + 1).Trim()
        $envMap[$k] = $v
    }
}

function Get-Setting([string]$CliVal, [string]$EnvKey, [string]$Fallback = '') {
    if ($CliVal) { return $CliVal.Trim() }
    $procVal = [Environment]::GetEnvironmentVariable($EnvKey)
    if ($procVal) { return $procVal.Trim() }
    if ($envMap.ContainsKey($EnvKey) -and $envMap[$EnvKey]) { return $envMap[$EnvKey].Trim() }
    return $Fallback
}

$effectiveOwner = (Get-Setting -CliVal $Owner -EnvKey 'GHCR_OWNER' -Fallback 'santhoshsnairusa').ToLowerInvariant()
$effectiveImage = (Get-Setting -CliVal $ImageName -EnvKey 'GHCR_IMAGE' -Fallback 'glider-prompt-studio').ToLowerInvariant()
$effectiveTag = Get-Setting -CliVal $Tag -EnvKey 'GHCR_TAG' -Fallback 'latest'
$effectiveUser = Get-Setting -CliVal $Username -EnvKey 'GHCR_USER' -Fallback $effectiveOwner
$effectiveToken = Get-Setting -CliVal $Token -EnvKey 'GHCR_TOKEN'
if (-not $effectiveToken) { $effectiveToken = [Environment]::GetEnvironmentVariable('GITHUB_TOKEN') }
$effectivePort = if ($Port -gt 0) { $Port } elseif ($envMap.ContainsKey('PORT') -and $envMap['PORT']) { [int]$envMap['PORT'] } else { 4010 }

$imageRef = "ghcr.io/$effectiveOwner/$effectiveImage`:$effectiveTag"
Write-Ok "Image:    $imageRef"
Write-Ok "Port:     $effectivePort"
Write-Ok "Env File: $resolvedEnvFile"

# 3. Pull from GHCR
Write-Step "3/6 Pulling image from GitHub Container Registry..."
if ($effectiveToken) {
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $effectiveToken | docker login ghcr.io -u $effectiveUser --password-stdin
        $loginExit = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevPref
    }
    if ($loginExit -ne 0) { throw "docker login ghcr.io failed (exit $loginExit)" }
    Write-Ok "Logged into ghcr.io as '$effectiveUser'"
} else {
    Write-Warn "GHCR_TOKEN not set; pulling with existing Docker login or public package access."
}

$pullExit = Invoke-Native -FilePath 'docker' -Arguments @('pull', $imageRef)
if ($pullExit -ne 0) { throw "docker pull $imageRef failed (exit $pullExit)" }
Write-Ok "Pulled $imageRef"

# 4. Ensure Docker network & MongoDB 7 container
Write-Step "4/6 Preparing Docker network & database..."
if ((Invoke-Native -FilePath 'docker' -Arguments @('network', 'inspect', $DockerNetwork) -Quiet) -ne 0) {
    $null = Invoke-Native -FilePath 'docker' -Arguments @('network', 'create', $DockerNetwork) -Quiet
    Write-Ok "Created Docker network '$DockerNetwork'"
} else {
    Write-Ok "Using Docker network '$DockerNetwork'"
}

$effectiveMongoUri = Get-Setting -CliVal '' -EnvKey 'DOCKER_MONGODB_URI'
if (-not $effectiveMongoUri) {
    $effectiveMongoUri = Get-Setting -CliVal '' -EnvKey 'MONGODB_URI' -Fallback 'mongodb://glider-mongo:27017/glider_prompt_studio'
}

$useLocalDockerMongo = $false
if (-not $SkipMongo -and ($effectiveMongoUri -match '^mongodb://(127\.0\.0\.1|localhost|glider-mongo|mongo)(:\d+)?(/.*)?$')) {
    $useLocalDockerMongo = $true
    $effectiveMongoUri = $effectiveMongoUri -replace '^mongodb://(127\.0\.0\.1|localhost)(:\d+)?', 'mongodb://glider-mongo:27017'
}

if ($useLocalDockerMongo) {
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $mongoState = (docker inspect -f '{{.State.Running}}' $MongoContainer 2>$null | Select-Object -First 1)
    } finally {
        $ErrorActionPreference = $prevPref
    }

    if ($mongoState -eq 'true') {
        Write-Ok "MongoDB container '$MongoContainer' is already running"
        $null = Invoke-Native -FilePath 'docker' -Arguments @('network', 'connect', $DockerNetwork, $MongoContainer)
    } elseif ($mongoState -eq 'false') {
        $null = Invoke-Native -FilePath 'docker' -Arguments @('start', $MongoContainer)
        $null = Invoke-Native -FilePath 'docker' -Arguments @('network', 'connect', $DockerNetwork, $MongoContainer)
        Write-Ok "Started existing MongoDB container '$MongoContainer'"
    } else {
        $mongoRunExit = Invoke-Native -FilePath 'docker' -Arguments @(
            'run', '-d',
            '--name', $MongoContainer,
            '--network', $DockerNetwork,
            '--restart', 'unless-stopped',
            '-v', 'glider_mongo_data:/data/db',
            'mongo:7'
        )
        if ($mongoRunExit -ne 0) { throw "Failed to start MongoDB 7 container" }
        Write-Ok "Created and started MongoDB 7 container '$MongoContainer' (volume: glider_mongo_data)"
    }
} else {
    Write-Ok "Using external MongoDB configured in MONGODB_URI (skipped local container)"
}

# Link shared Ollama container (e.g. nexa-ollama) onto glider-net with DNS alias 'ollama'
$effectiveAiProvider = Get-Setting -CliVal '' -EnvKey 'GLOBAL_AI_PROVIDER' -Fallback 'ollama'
$effectiveAiModel = Get-Setting -CliVal '' -EnvKey 'GLOBAL_AI_MODEL' -Fallback 'qwen2.5:1.5b'
$effectiveAiEndpoint = Get-Setting -CliVal '' -EnvKey 'GLOBAL_AI_ENDPOINT_URL' -Fallback 'http://ollama:11434/v1/chat/completions'

if ($effectiveAiEndpoint -notmatch 'host\.docker\.internal') {
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $sharedOllama = (docker ps --format '{{.Names}}' 2>$null | Where-Object { $_ -match '(?i)ollama' } | Select-Object -First 1)
    } finally {
        $ErrorActionPreference = $prevPref
    }
    if ($sharedOllama) {
        $sharedOllama = $sharedOllama.Trim()
        $null = Invoke-Native -FilePath 'docker' -Arguments @('network', 'disconnect', $DockerNetwork, $sharedOllama) -Quiet
        $null = Invoke-Native -FilePath 'docker' -Arguments @('network', 'connect', '--alias', 'ollama', $DockerNetwork, $sharedOllama) -Quiet
        Write-Ok "Linked shared Ollama container '$sharedOllama' onto '$DockerNetwork' (alias: ollama, model: $effectiveAiModel)"
    } else {
        Write-Warn "No running Ollama container detected; AI status will show Orange until Ollama is running."
    }
}

# 5. Deploy new container (with rollback snapshot)
Write-Step "5/6 Deploying container '$ContainerName'..."
$previousImageId = ''
$prevPref = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
try {
    $insp = (docker inspect -f '{{.Image}}' $ContainerName 2>$null | Select-Object -First 1)
    if ($LASTEXITCODE -eq 0 -and $insp) {
        $previousImageId = $insp.Trim()
        Write-Warn "Stopping previous container '$ContainerName'..."
        docker stop $ContainerName *> $null
        docker rm $ContainerName *> $null
    }
} finally {
    $ErrorActionPreference = $prevPref
}

function Start-AppContainer([string]$Img) {
    $runExit = Invoke-Native -FilePath 'docker' -Arguments @(
        'run', '-d',
        '--name', $ContainerName,
        '--network', $DockerNetwork,
        '--add-host=host.docker.internal:host-gateway',
        '--restart', 'unless-stopped',
        '--env-file', $resolvedEnvFile,
        '-e', 'NODE_ENV=production',
        '-e', 'PORT=4010',
        '-e', "MONGODB_URI=$effectiveMongoUri",
        '-e', "GLOBAL_AI_PROVIDER=$effectiveAiProvider",
        '-e', "GLOBAL_AI_MODEL=$effectiveAiModel",
        '-e', "GLOBAL_AI_ENDPOINT_URL=$effectiveAiEndpoint",
        '-p', "${effectivePort}:4010",
        '-v', 'glider_server_data:/app/server/data',
        '-v', 'glider_server_logs:/app/server/logs',
        $Img
    )
    if ($runExit -ne 0) { throw "docker run failed for image $Img (exit $runExit)" }
}

Start-AppContainer -Img $imageRef
Write-Ok "Started container '$ContainerName' on port $effectivePort"

# 6. Verify live health & UI HTTP 200
Write-Step "6/6 Verifying live health endpoint & UI..."
$healthUrl = "http://127.0.0.1:$effectivePort/api/health"
$uiUrl = "http://127.0.0.1:$effectivePort/"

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
        # keep polling
    }
}

if (-not $healthy) {
    Write-Err "New container failed health check at $healthUrl"
    $null = Invoke-Native -FilePath 'docker' -Arguments @('logs', '--tail', '35', $ContainerName)

    if ($previousImageId) {
        Write-Warn "Rolling back '$ContainerName' to previous image ($previousImageId)..."
        $null = Invoke-Native -FilePath 'docker' -Arguments @('rm', '-f', $ContainerName)
        Start-AppContainer -Img $previousImageId
        Write-Warn "Rollback container started. Inspect logs before retrying deployment."
    }
    throw "Server deployment health check failed."
}

$uiResp = Invoke-WebRequest -Uri $uiUrl -UseBasicParsing -TimeoutSec 5
if ($uiResp.StatusCode -ne 200) {
    throw "UI endpoint $uiUrl returned HTTP $($uiResp.StatusCode)"
}

if ($Prune) {
    $null = Invoke-Native -FilePath 'docker' -Arguments @('image', 'prune', '-f')
    Write-Ok "Pruned unused dangling Docker images"
}

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  SERVER DEPLOYMENT SUCCESSFUL - GliderPromptStudio (GHCR)" -ForegroundColor White
Write-Host "============================================================" -ForegroundColor Green
Write-Ok "Image:        $imageRef"
Write-Ok "Container:    $ContainerName"
Write-Ok "URL:          http://localhost:$effectivePort"
Write-Ok "Health:       $healthUrl (ok=true)"
Write-Ok "UI Check:     HTTP $($uiResp.StatusCode)"
Write-Ok "Storage Mode: $($healthData.storage.mode)"
Write-Host ""
Write-Host "Useful commands:" -ForegroundColor DarkGray
Write-Host "  docker logs -f $ContainerName" -ForegroundColor DarkGray
Write-Host "  docker ps --filter name=glider" -ForegroundColor DarkGray
