<#
.SYNOPSIS
    Push pull_deploy_server.sh to nexaadmin@192.168.0.128 via SSH/SCP and pull+deploy from GHCR.
.DESCRIPTION
    Connects to the production Linux server (default: nexaadmin@192.168.0.128), uploads
    pull_deploy_server.sh and docker-compose.prod.yml into ~/glider-prompt-studio,
    optionally syncs .env (-SyncEnv), and runs pull_deploy_server.sh remotely to pull
    the latest GHCR image, start MongoDB 7 if needed, and verify live /api/health + UI.
.PARAMETER ServerUser
    SSH username on the server (default: nexaadmin, or DEPLOY_SERVER_USER in .env).
.PARAMETER ServerHost
    Server IP or hostname (default: 192.168.0.128, or DEPLOY_SERVER_HOST in .env).
.PARAMETER SshPort
    SSH port (default: 22, or DEPLOY_SERVER_SSH_PORT in .env).
.PARAMETER RemoteDir
    Target folder on the server (default: /home/nexaadmin/glider-prompt-studio, or DEPLOY_SERVER_DIR).
.PARAMETER SshKey
    Optional path to SSH private key file (e.g., $HOME\.ssh\id_ed25519).
.PARAMETER Owner
    GitHub username/org for GHCR image (defaults to GHCR_OWNER in .env or env).
.PARAMETER ImageName
    GHCR image name (default: glider-prompt-studio).
.PARAMETER Tag
    GHCR image tag to pull and deploy on the server (default: latest or GHCR_TAG).
.PARAMETER Username
    GitHub username for private GHCR pull (defaults to Owner / GHCR_USER).
.PARAMETER Token
    GitHub PAT with `read:packages` scope for private GHCR packages (or set GHCR_TOKEN env var).
.PARAMETER Port
    Host port to expose GliderPromptStudio on the server (default: 4010 or PORT in .env).
.PARAMETER SyncEnv
    Also upload local .env to the server (sets chmod 600 on the server).
.PARAMETER SkipMongo
    Skip managing local Docker MongoDB container on the server.
.PARAMETER Prune
    Prune unused dangling Docker images on the server after deploy.
.EXAMPLE
    .\deploy_remote_server.ps1 -Owner nexawaretech -Tag v1.0.0 -Prune
.EXAMPLE
    .\deploy_remote_server.ps1 -Owner nexawaretech -Tag latest -SyncEnv
#>
[CmdletBinding()]
param(
    [string]$ServerUser = '',
    [string]$ServerHost = '',
    [int]$SshPort = 0,
    [string]$RemoteDir = '',
    [string]$SshKey = '',
    [string]$Owner = '',
    [string]$ImageName = '',
    [string]$Tag = '',
    [string]$Username = '',
    [string]$Token = '',
    [int]$Port = 0,
    [switch]$SyncEnv,
    [switch]$SkipMongo,
    [switch]$Prune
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

# Load optional defaults from .env.server (fallback to .env)
$envMap = @{}
$localServerEnvPath = Join-Path $RootDir '.env.server'
$localEnvPath = if (Test-Path $localServerEnvPath) { $localServerEnvPath } else { Join-Path $RootDir '.env' }
if (Test-Path $localEnvPath) {
    foreach ($line in Get-Content $localEnvPath) {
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

$effectiveUser = Get-Setting -CliVal $ServerUser -EnvKey 'DEPLOY_SERVER_USER' -Fallback 'nexaadmin'
$effectiveHost = Get-Setting -CliVal $ServerHost -EnvKey 'DEPLOY_SERVER_HOST' -Fallback '192.168.0.128'
$effectiveSshPort = if ($SshPort -gt 0) { $SshPort } else { [int](Get-Setting -CliVal '' -EnvKey 'DEPLOY_SERVER_SSH_PORT' -Fallback '22') }
$effectiveRemoteDir = Get-Setting -CliVal $RemoteDir -EnvKey 'DEPLOY_SERVER_DIR' -Fallback '/srv/nexaware/apps/prompt_studio'
$effectiveSshKey = Get-Setting -CliVal $SshKey -EnvKey 'DEPLOY_SERVER_SSH_KEY'

$effectiveOwner = (Get-Setting -CliVal $Owner -EnvKey 'GHCR_OWNER' -Fallback 'santhoshsnairusa').ToLowerInvariant()
$effectiveImage = (Get-Setting -CliVal $ImageName -EnvKey 'GHCR_IMAGE' -Fallback 'glider-prompt-studio').ToLowerInvariant()
$effectiveTag = Get-Setting -CliVal $Tag -EnvKey 'GHCR_TAG' -Fallback 'latest'
$effectiveGhcrUser = Get-Setting -CliVal $Username -EnvKey 'GHCR_USER' -Fallback $effectiveOwner
$effectiveToken = Get-Setting -CliVal $Token -EnvKey 'GHCR_TOKEN'
if (-not $effectiveToken) { $effectiveToken = [Environment]::GetEnvironmentVariable('GITHUB_TOKEN') }
$effectivePort = if ($Port -gt 0) { $Port } else { [int](Get-Setting -CliVal '' -EnvKey 'PORT' -Fallback '4010') }

$sshTarget = "${effectiveUser}@${effectiveHost}"

Write-Host "============================================================" -ForegroundColor DarkCyan
Write-Host "  GliderPromptStudio - Remote Server Update (SSH + GHCR)" -ForegroundColor White
Write-Host "  Target: $sshTarget ($effectiveRemoteDir)" -ForegroundColor Gray
Write-Host "  A product of Nexawaretech LLC" -ForegroundColor Gray
Write-Host "============================================================" -ForegroundColor DarkCyan

# 1. Check OpenSSH client tools
Write-Step "1/4 Checking local SSH/SCP prerequisites..."
if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) {
    throw "OpenSSH client (ssh) is not installed or not on PATH."
}
if (-not (Get-Command scp -ErrorAction SilentlyContinue)) {
    throw "OpenSSH client (scp) is not installed or not on PATH."
}
Write-Ok "ssh & scp available | Target: $sshTarget`:$effectiveSshPort"

$sshBaseArgs = @('-p', "$effectiveSshPort")
$scpBaseArgs = @('-P', "$effectiveSshPort")
if ($effectiveSshKey) {
    $sshBaseArgs += @('-i', $effectiveSshKey)
    $scpBaseArgs += @('-i', $effectiveSshKey)
}

# 2. Ensure remote directory exists & upload deployment scripts
Write-Step "2/4 Uploading pull_deploy_server.sh to $sshTarget..."
$mkdirExit = Invoke-Native -FilePath 'ssh' -Arguments ($sshBaseArgs + @($sshTarget, "mkdir -p '$effectiveRemoteDir'"))
if ($mkdirExit -ne 0) {
    throw "Failed to connect to $sshTarget or create $effectiveRemoteDir (exit $mkdirExit)."
}

$pullScriptLocal = Join-Path $RootDir 'pull_deploy_server.sh'
$composeLocal = Join-Path $RootDir 'docker-compose.prod.yml'
$envExampleLocal = Join-Path $RootDir '.env.server.example'

$scpExit = Invoke-Native -FilePath 'scp' -Arguments ($scpBaseArgs + @($pullScriptLocal, $composeLocal, $envExampleLocal, "${sshTarget}:${effectiveRemoteDir}/"))
if ($scpExit -ne 0) {
    throw "scp upload to $sshTarget failed (exit $scpExit)."
}
Write-Ok "Uploaded pull_deploy_server.sh, docker-compose.prod.yml, and .env.server.example"

# 3. Optionally sync .env.server (with chmod 600 on server)
Write-Step "3/4 Checking server .env.server file..."
$shouldUploadEnv = [bool]$SyncEnv
if (-not $shouldUploadEnv) {
    $envCheckExit = Invoke-Native -FilePath 'ssh' -Arguments ($sshBaseArgs + @($sshTarget, "test -f '$effectiveRemoteDir/.env.server' || test -f '$effectiveRemoteDir/.env'")) -Quiet
    if ($envCheckExit -ne 0) {
        Write-Warn "No .env.server found at $sshTarget`:$effectiveRemoteDir/.env.server."
        if (Test-Path $localEnvPath) {
            try {
                $ans = Read-Host "Upload local $(Split-Path -Leaf $localEnvPath) to $sshTarget`:$effectiveRemoteDir/.env.server now? [Y/n]"
                if (-not $ans -or $ans.Trim() -match '^(y|yes)$') {
                    $shouldUploadEnv = $true
                }
            } catch {
                # Non-interactive shell
            }
        }
        if (-not $shouldUploadEnv) {
            throw "Create $effectiveRemoteDir/.env.server on $effectiveHost (from .env.server.example) or re-run with -SyncEnv to upload your local .env.server."
        }
    } else {
        Write-Ok "Existing server env file verified on $sshTarget"
    }
}

if ($shouldUploadEnv) {
    if (-not (Test-Path $localEnvPath)) {
        throw "Cannot sync env: local file $localEnvPath does not exist."
    }
    $scpEnvExit = Invoke-Native -FilePath 'scp' -Arguments ($scpBaseArgs + @($localEnvPath, "${sshTarget}:${effectiveRemoteDir}/.env.server"))
    if ($scpEnvExit -ne 0) {
        throw "Failed to upload .env.server to $sshTarget (exit $scpEnvExit)."
    }
    $null = Invoke-Native -FilePath 'ssh' -Arguments ($sshBaseArgs + @($sshTarget, "chmod 600 '$effectiveRemoteDir/.env.server'")) -Quiet
    Write-Ok "Synced $(Split-Path -Leaf $localEnvPath) to $sshTarget`:$effectiveRemoteDir/.env.server (chmod 600)"
}

# 4. Run pull_deploy_server.sh remotely on nexaadmin@192.168.0.128
Write-Step "4/4 Running pull_deploy_server.sh on $sshTarget..."
$remoteFlags = @(
    "--owner '$effectiveOwner'",
    "--image '$effectiveImage'",
    "--tag '$effectiveTag'",
    "--user '$effectiveGhcrUser'",
    "--port '$effectivePort'"
)
if ($SkipMongo) { $remoteFlags += '--skip-mongo' }
if ($Prune) { $remoteFlags += '--prune' }
$flagStr = $remoteFlags -join ' '

$remoteCmd = "cd '$effectiveRemoteDir' && sed -i 's/\r$//' pull_deploy_server.sh && chmod +x pull_deploy_server.sh && DEPLOY_SERVER_HOST='$effectiveHost' "
if ($effectiveToken) {
    # Pass GHCR_TOKEN over stdin so it never appears in remote process args or shell history
    $remoteCmd += "read -r GHCR_TOKEN; export GHCR_TOKEN; ./pull_deploy_server.sh $flagStr"
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $effectiveToken | & ssh @sshBaseArgs $sshTarget $remoteCmd | Out-Host
        $deployExit = [int]$LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevPref
    }
} else {
    $remoteCmd += "./pull_deploy_server.sh $flagStr"
    $deployExit = Invoke-Native -FilePath 'ssh' -Arguments ($sshBaseArgs + @($sshTarget, $remoteCmd))
}

if ($deployExit -ne 0) {
    throw "Remote server deployment on $sshTarget failed with exit code $deployExit."
}

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  REMOTE SERVER UPDATED SUCCESSFULLY ($sshTarget)" -ForegroundColor White
Write-Host "============================================================" -ForegroundColor Green
Write-Ok "Live URL: http://${effectiveHost}:${effectivePort}"
Write-Ok "Image:    ghcr.io/${effectiveOwner}/${effectiveImage}:${effectiveTag}"
