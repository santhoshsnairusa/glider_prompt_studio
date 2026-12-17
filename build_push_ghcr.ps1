<#
.SYNOPSIS
    Build and push GliderPromptStudio Docker image to GitHub Container Registry (GHCR).
.DESCRIPTION
    Runs optional automated tests, builds the multi-stage production Docker image,
    logs into ghcr.io securely via --password-stdin, and pushes versioned + latest tags
    to ghcr.io/<owner>/<image>:<tag>.
.PARAMETER Owner
    GitHub username or organization name (lowercase). Can also be set via GHCR_OWNER in .env or env.
.PARAMETER ImageName
    GHCR package/image name (default: glider-prompt-studio). Can also be set via GHCR_IMAGE.
.PARAMETER Tag
    Primary image tag (default: package.json version or git short SHA, plus :latest unless -NoLatest).
.PARAMETER Username
    GitHub username used for `docker login ghcr.io` (defaults to -Owner or GHCR_USER).
.PARAMETER Token
    GitHub Personal Access Token (PAT) with `write:packages` scope (or set GHCR_TOKEN env var).
.PARAMETER Platform
    Target Docker platform(s), e.g. `linux/amd64` (default) or `linux/amd64,linux/arm64`.
.PARAMETER NoLatest
    Do not also tag and push `:latest`.
.PARAMETER SkipTests
    Skip running `npm test` before building the Docker image.
.PARAMETER DryRun
    Build and tag the Docker image locally without logging in or pushing to GHCR.
.PARAMETER DeployServer
    After pushing to GHCR, automatically SSH into nexaadmin@192.168.0.128 (or DEPLOY_SERVER_HOST)
    via deploy_remote_server.ps1 to pull and restart the production container.
.PARAMETER SyncEnv
    When used with -DeployServer, also upload local .env to the remote server (chmod 600).
.EXAMPLE
    .\build_push_ghcr.ps1
.EXAMPLE
    .\build_push_ghcr.ps1 -Tag v1.0.0 -PushLatest -DeployServer
.EXAMPLE
    .\build_push_ghcr.ps1 -DryRun
.NOTES
    Authenticate first if not already logged in:
      docker login ghcr.io -u santhoshsnairusa
#>
[CmdletBinding()]
param(
    [string]$Owner = '',
    [string]$ImageName = '',
    [ValidatePattern('^$|^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$')]
    [string]$Tag = '',
    [string]$Username = '',
    [string]$Token = '',
    [string]$Platform = 'linux/amd64',
    [switch]$PushLatest,
    [switch]$NoLatest,
    [switch]$SkipTests,
    [switch]$DryRun,
    [switch]$DeployServer,
    [switch]$SyncEnv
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

# Read optional defaults from .env (without printing any secrets)
$envMap = @{}
$envPath = Join-Path $RootDir '.env'
if (Test-Path $envPath) {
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
}

function Get-Setting([string]$CliVal, [string]$EnvKey, [string]$Fallback = '') {
    if ($CliVal) { return $CliVal.Trim() }
    $procVal = [Environment]::GetEnvironmentVariable($EnvKey)
    if ($procVal) { return $procVal.Trim() }
    if ($envMap.ContainsKey($EnvKey) -and $envMap[$EnvKey]) { return $envMap[$EnvKey].Trim() }
    return $Fallback
}

Write-Host "============================================================" -ForegroundColor DarkCyan
Write-Host "  GliderPromptStudio - Build & Push to GHCR" -ForegroundColor White
Write-Host "  A product of Nexawaretech LLC" -ForegroundColor Gray
Write-Host "============================================================" -ForegroundColor DarkCyan

# 1. Check Docker prerequisites
Write-Step "1/5 Checking Docker prerequisites..."
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Docker CLI is not installed or not on PATH."
}
$dockerPing = Invoke-Native -FilePath 'docker' -Arguments @('info', '--format', '{{.ServerVersion}}') -Quiet
if ($dockerPing -ne 0) {
    throw "Docker daemon is not running. Start Docker Desktop / dockerd and retry."
}
Write-Ok "Docker daemon is running"

# 2. Resolve GHCR owner, image name, and tag
Write-Step "2/5 Resolving GHCR image metadata..."
$effectiveOwner = Get-Setting -CliVal $Owner -EnvKey 'GHCR_OWNER' -Fallback 'santhoshsnairusa'
$effectiveOwner = $effectiveOwner.ToLowerInvariant()

$effectiveImage = (Get-Setting -CliVal $ImageName -EnvKey 'GHCR_IMAGE' -Fallback 'glider-prompt-studio').ToLowerInvariant()

$pkgJson = Get-Content (Join-Path $RootDir 'package.json') -Raw | ConvertFrom-Json
$appVersion = if ($pkgJson.version) { [string]$pkgJson.version } else { '1.0.0' }

$vcsRef = 'local'
if (Get-Command git -ErrorAction SilentlyContinue) {
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $sha = (git rev-parse --short HEAD 2>$null | Select-Object -First 1)
        if ($LASTEXITCODE -eq 0 -and $sha) { $vcsRef = $sha.Trim() }
    } finally {
        $ErrorActionPreference = $prevPref
    }
}

$effectiveTag = Get-Setting -CliVal $Tag -EnvKey 'GHCR_TAG' -Fallback 'latest'
$shouldPushLatest = ($effectiveTag -ne 'latest') -and ($PushLatest -or (-not $NoLatest))

$buildDate = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
$repoRef = "ghcr.io/$effectiveOwner/$effectiveImage"
$primaryRef = "${repoRef}:${effectiveTag}"
$latestRef = "${repoRef}:latest"

Write-Ok "Repository:  $repoRef"
Write-Ok "Primary Tag: $primaryRef"
if ($shouldPushLatest) {
    Write-Ok "Alias Tag:   $latestRef"
}
Write-Ok "Platform:    $Platform"

# 3. Optional pre-build test gate
if (-not $SkipTests) {
    Write-Step "3/5 Running automated tests before Docker build..."
    $npmBin = if (Get-Command npm.cmd -ErrorAction SilentlyContinue) { 'npm.cmd' } else { 'npm' }
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & $npmBin test | Out-Host
        $testExit = [int]$LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevPref
    }
    if ($testExit -ne 0) {
        throw "Automated tests failed (exit $testExit). Aborting GHCR build/push (pass -SkipTests to bypass)."
    }
    Write-Ok "All automated tests passed"
} else {
    Write-Step "3/5 Skipping tests (-SkipTests)"
}

# 4. Build Docker image
Write-Step "4/5 Building production Docker image..."
$isMultiArch = $Platform -match ','
$buildArgs = @(
    '--file', (Join-Path $RootDir 'Dockerfile'),
    '--build-arg', "BUILD_DATE=$buildDate",
    '--build-arg', "VCS_REF=$vcsRef",
    '--build-arg', "VERSION=$appVersion",
    '--tag', $primaryRef
)
if ($shouldPushLatest) {
    $buildArgs += @('--tag', $latestRef)
}

if (-not $DryRun) {
    # Authenticate to GHCR before multi-arch push (or single-arch push)
    $effectiveUser = Get-Setting -CliVal $Username -EnvKey 'GHCR_USER' -Fallback $effectiveOwner
    $effectiveToken = Get-Setting -CliVal $Token -EnvKey 'GHCR_TOKEN'
    if (-not $effectiveToken) {
        $effectiveToken = [Environment]::GetEnvironmentVariable('GITHUB_TOKEN')
    }

    if ($effectiveToken) {
        Write-Step "Authenticating to ghcr.io as '$effectiveUser'..."
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try {
            $effectiveToken | docker login ghcr.io -u $effectiveUser --password-stdin
            $loginExit = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $prevPref
        }
        if ($loginExit -ne 0) {
            throw "docker login ghcr.io failed with exit code $loginExit. Ensure your PAT has write:packages scope."
        }
        Write-Ok "Authenticated to ghcr.io"
    } else {
        Write-Host "    [INFO] Using existing Docker GHCR credentials. If unauthorized, run:" -ForegroundColor Cyan
        Write-Host "           docker login ghcr.io -u $effectiveUser" -ForegroundColor Cyan
    }
}

if ($isMultiArch) {
    $buildxArgs = @('buildx', 'build', '--platform', $Platform) + $buildArgs
    if (-not $DryRun) {
        $buildxArgs += '--push'
    }
    $buildxArgs += $RootDir
    $buildExit = Invoke-Native -FilePath 'docker' -Arguments $buildxArgs
    if ($buildExit -ne 0) {
        throw "docker buildx build failed with exit code $buildExit"
    }
    Write-Ok "Multi-arch build completed"
} else {
    $singleArgs = @('build', '--platform', $Platform) + $buildArgs + @($RootDir)
    $buildExit = Invoke-Native -FilePath 'docker' -Arguments $singleArgs
    if ($buildExit -ne 0) {
        throw "docker build failed with exit code $buildExit"
    }
    Write-Ok "Docker image built locally: $primaryRef"

    # 5. Push to GHCR
    if ($DryRun) {
        Write-Step "5/5 DryRun enabled — skipping push to GHCR."
    } else {
        Write-Step "5/5 Pushing image tags to GHCR..."
        $pushExit = Invoke-Native -FilePath 'docker' -Arguments @('push', $primaryRef)
        if ($pushExit -ne 0) {
            throw "docker push $primaryRef failed with exit code $pushExit"
        }
        Write-Ok "Pushed $primaryRef"

        if ($shouldPushLatest) {
            $pushLatestExit = Invoke-Native -FilePath 'docker' -Arguments @('push', $latestRef)
            if ($pushLatestExit -ne 0) {
                throw "docker push $latestRef failed with exit code $pushLatestExit"
            }
            Write-Ok "Pushed $latestRef"
        }
    }
}

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
if ($DryRun) {
    Write-Host "  DRY-RUN BUILD COMPLETE (Not Pushed)" -ForegroundColor White
} else {
    Write-Host "  GHCR BUILD & PUSH SUCCESSFUL" -ForegroundColor White
}
Write-Host "============================================================" -ForegroundColor Green
Write-Ok "Image:       $primaryRef"
if ($shouldPushLatest) {
    Write-Ok "Latest Tag:  $latestRef"
}
Write-Host ""
Write-Host "Deploy on production server (nexaadmin@192.168.0.128) with:" -ForegroundColor Cyan
Write-Host "  From this PC: .\deploy_remote_server.ps1 -Owner $effectiveOwner -Tag $effectiveTag -Prune" -ForegroundColor White
Write-Host "  On server:    ./pull_deploy_server.sh --owner $effectiveOwner --tag $effectiveTag --prune" -ForegroundColor White

if ($DeployServer) {
    if ($DryRun) {
        Write-Warn "Skipping -DeployServer because -DryRun did not push the image to GHCR."
    } else {
        Write-Step "Triggering remote server update on nexaadmin@192.168.0.128..."
        $remoteScript = Join-Path $RootDir 'deploy_remote_server.ps1'
        $remoteParams = @{
            Owner     = $effectiveOwner
            ImageName = $effectiveImage
            Tag       = $effectiveTag
            Prune     = $true
        }
        if ($Username) { $remoteParams.Username = $Username }
        if ($Token) { $remoteParams.Token = $Token }
        if ($SyncEnv) { $remoteParams.SyncEnv = $true }
        & $remoteScript @remoteParams
    }
}
