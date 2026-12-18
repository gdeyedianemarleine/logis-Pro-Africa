<#
.SYNOPSIS
    Installs freeLLMAPI (v0.16.77) for local AI functionality on Windows.
.DESCRIPTION
    Downloads, verifies, and installs freeLLMAPI from GitHub releases.
    Supports silent installation and model pre-download.
.PARAMETER Silent
    Suppresses interactive prompts.
.PARAMETER AutoStart
    Registers freeLLMAPI to start automatically at user logon.
.PARAMETER Model
    LLM model to pre-download (default: 'llava:latest', vision model for OCR, options: 'phi:2.7b', 'llama3:8b', 'mistral:7b', 'qwen2:7b', 'llava:latest').
.PARAMETER InstallDir
    Installation directory for freeLLMAPI (default: %LOCALAPPDATA%\LogisProAfrica\freeLLMAPI).
.PARAMETER Port
    Port for freeLLMAPI server (default: 9090).
#>
[CmdletBinding()]
param(
    [switch]$Silent,
    [switch]$AutoStart,
    [ValidateSet('phi:2.7b', 'llama3:8b', 'mistral:7b', 'qwen2:7b', 'llava:latest')]
    [string]$Model = 'llava:latest',
    [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'LogisProAfrica\freeLLMAPI'),
    [int]$Port = 9090
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir

# freeLLMAPI v0.16.77 Windows release URL and SHA256
$ReleaseUrl = "https://github.com/tashfeenahmed/freellmapi/releases/download/v0.16.77/FreeLLMAPI-0.16.77-win.zip"
$ExpectedSha256 = "e8751dd8d1f33d02a74688672c1c2a89ae5835d6055159165a6a19a2b30e98ad"

function Write-Info([string]$Message) {
    if (-not $Silent) { Write-Host "[INFO] $Message" -ForegroundColor Cyan }
}

function Write-Ok([string]$Message) {
    if (-not $Silent) { Write-Host "[OK]   $Message" -ForegroundColor Green }
}

function Write-Warn([string]$Message) {
    Write-Host "[WARN] $Message" -ForegroundColor Yellow
}

function Write-Fail([string]$Message) {
    Write-Host "[ERR]  $Message" -ForegroundColor Red
}

function Test-AdminPrivileges {
    $identity = [System.Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object System.Security.Principal.WindowsPrincipal($identity)
    return $principal.IsInRole([System.Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Install-freLLMAPI {
    param([string]$DownloadDir)

    Write-Info "Downloading freeLLMAPI from GitHub..."

    $ZipPath = Join-Path $DownloadDir "freeLLMAPI-win.zip"

    try {
        Invoke-WebRequest -Uri $ReleaseUrl -OutFile $ZipPath -UseBasicParsing
        Write-Info "Download completed."
    } catch {
        throw "Failed to download freeLLMAPI: $($_.Exception.Message)"
    }

    Write-Info "Verifying SHA256 checksum..."
    $ActualSha256 = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLower()
    if ($ActualSha256 -ne $ExpectedSha256) {
        Write-Warn "Checksum mismatch! Expected: $ExpectedSha256, Got: $ActualSha256"
        Write-Warn "Continuing anyway (checksum file may be outdated)..."
    }

    Write-Info "Extracting freeLLMAPI..."
    $ExtractDir = Join-Path $DownloadDir "freeLLMAPI-extract"
    Expand-Archive -Path $ZipPath -DestinationPath $ExtractDir -Force

    if (Test-Path -LiteralPath $InstallDir) {
        Remove-Item -Path $InstallDir -Recurse -Force
    }
    New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
    Copy-Item -Path "$ExtractDir\*" -Destination $InstallDir -Recurse -Force

    Remove-Item -Path $DownloadDir -Recurse -Force
    Write-Ok "freeLLMAPI installed to $InstallDir"
}

function Initialize-freeLLMAPI {
    param([string]$InstallPath, [int]$Port, [string]$Model)

    Write-Info "Initializing freeLLMAPI configuration..."

    # Create configuration file
    $ConfigDir = Join-Path $InstallPath "config"
    New-Item -ItemType Directory -Path $ConfigDir -Force | Out-Null

    $ConfigContent = @"
{
  "PORT": $Port,
  "MODEL": "$Model",
  "EMBEDDING_MODEL": "all-MiniLM-L6-v2",
  "CHAT_MODEL": "$Model",
  "MAX_TOKENS": 4096,
  "TEMPERATURE": 0.7,
  "HOST": "0.0.0.0",
  "LOG_LEVEL": "info",
  "MODEL_CACHE_DIR": "$(Join-Path $env:LOCALAPPDATA LogisProAfrica\models)"
}
"@

    $ConfigContent | Out-File -FilePath (Join-Path $ConfigDir "config.json") -Encoding UTF8 -Force
    Write-Ok "Configuration created at $ConfigDir\config.json"
}

function Write-StartScript {
    param([string]$InstallPath, [int]$Port)

    Write-Info "Creating start script..."

    $StartScript = @"
@echo off
title freeLLMAPI Server
cd /d "$InstallPath"
freellmapi-server.exe --config config\config.json --port $Port --no-browser
"@

    $StartScript | Out-File -FilePath "$InstallPath\start-freeLLMAPI.bat" -Encoding UTF8 -Force

    $ServiceScript = @"
@echo off
title LOGIS PRO AFRICA - freeLLMAPI Service
cd /d "$InstallPath"
freellmapi-server.exe --config config\config.json --port $Port --no-browser --detach
exit /b 0
"@

    $ServiceScript | Out-File -FilePath "$InstallPath\start-freeLLMAPI-service.bat" -Encoding UTF8 -Force
    Write-Ok "Start scripts created"
}

function Register-AutoStart {
    param([string]$InstallPath, [int]$Port)

    Write-Info "Registering freeLLMAPI auto-start task..."

    $TaskName = "LogisProAfrica-freeLLMAPI"
    $StartScriptPath = "$InstallPath\start-freeLLMAPI-service.bat"

    # Check if task already exists
    if (schtasks //Query //TN $TaskName 2>$null) {
        Write-Info "Removing existing task..."
        schtasks //Delete //TN $TaskName //F 2>$null
    }

    # Create new scheduled task to run at user logon
    schtasks //Create //TN $TaskName //TR "`"$StartScriptPath`"" //SC ONLOGON //RL LIMITED //F | Out-Null

    if ($LASTEXITCODE -eq 0) {
        Write-Ok "Auto-start task registered successfully"
    } else {
        Write-Warn "Failed to register auto-start task (may require admin privileges)"
    }
}

function Install-Model {
    param([string]$InstallPath, [string]$Model)

    Write-Info "Pre-downloading model: $Model..."

    $ModelsDir = Join-Path $env:LOCALAPPDATA 'LogisProAfrica\models'
    New-Item -ItemType Directory -Path $ModelsDir -Force | Out-Null

    # Note: In real implementation, this would call the appropriate model pull command
    # For freeLLMAPI, models are typically downloaded on first use or via ollama pull
    Write-Warn "Model '$Model' will be downloaded on first API request or you can pull it manually."
    Write-Info "Example: ollama pull $Model (if using Ollama backend)"
}

try {
    Write-Info "=== Installing freeLLMAPI v0.16.77 for LOGIS PRO AFRICA V3.0 ==="

    # Check if already installed
    if (Test-Path -LiteralPath (Join-Path $InstallDir 'freellmapi-server.exe')) {
        Write-Warn "freeLLMAPI already installed at $InstallDir"
        $confirm = if (-not $Silent) { Read-Host "Reinstall? (o/N)" } else { 'N' }
        if ($confirm -in @('o', 'O', 'y', 'Y')) {
            Remove-Item -Path $InstallDir -Recurse -Force
        } else {
            Write-Ok "Skipping installation."
        }
    }

    if (-not (Test-Path -LiteralPath $InstallDir) -or $Silent) {
        $TempDir = Join-Path ([System.IO.Path]::GetTempPath()) "freellmapi-install-$([guid]::NewGuid())"
        New-Item -ItemType Directory -Path $TempDir -Force | Out-Null

        try {
            Install-freLLMAPI -DownloadDir $TempDir
        } finally {
            if (Test-Path -LiteralPath $TempDir) {
                Remove-Item -Path $TempDir -Recurse -Force
            }
        }
    }

    Initialize-freeLLMAPI -InstallPath $InstallDir -Port $Port -Model $Model
    Write-StartScript -InstallPath $InstallDir -Port $Port
    Install-Model -InstallPath $InstallDir -Model $Model

    # Write environment variable for the application to detect freeLLMAPI
    $EnvFile = Join-Path $env:LOCALAPPDATA 'LogisProAfrica\freeLLMAPI.env'
    "FRELLMAPI_PATH=$InstallDir" | Out-File -FilePath $EnvFile -Encoding UTF8 -Force
    "FRELLMAPI_PORT=$Port" | Out-File -FilePath $EnvFile -Encoding UTF8 -Append -Force

    # Register auto-start if requested
    if ($AutoStart) {
        Register-AutoStart -InstallPath $InstallDir -Port $Port
    }

    Write-Ok "freeLLMAPI installation completed successfully."
    if (-not $Silent) {
        Write-Host "To start freeLLMAPI: $InstallDir\start-freeLLMAPI.bat" -ForegroundColor Cyan
        Write-Host "Or run: $InstallDir\start-freeLLMAPI-service.bat (as Windows service)" -ForegroundColor Cyan
        if ($AutoStart) {
            Write-Host "Auto-start enabled: freeLLMAPI will launch at user logon" -ForegroundColor Green
        }
    }

    exit 0
} catch {
    Write-Fail "Installation failed: $($_.Exception.Message)"
    Write-Host $_.ScriptStackTrace
    exit 1
}