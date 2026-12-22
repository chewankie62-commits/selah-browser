<#
.SYNOPSIS
  Sign Selah Windows executables with a trusted commercial OV/EV certificate
  (or import the included self-signed .cer on a local machine for testing).

.EXAMPLE
  # Sign with a commercial .pfx certificate:
  .\scripts\sign-windows.ps1 -PfxPath C:\certs\my-codesign.pfx -Password "secret"

.EXAMPLE
  # Verify an existing signature:
  Get-ChildItem .\dist\Selah-*.exe | Get-AuthenticodeSignature | Format-List
#>
param(
  [string]$PfxPath,
  [string]$Password,
  [string]$TimestampUrl = "http://timestamp.digicert.com",
  [string[]]$Targets = @(
    ".\dist\Selah-Setup-2.0.0.exe",
    ".\dist\Selah-Portable-2.0.0.exe"
  )
)

$ErrorActionPreference = "Stop"

if (-not $PfxPath) {
  Write-Host "Pass -PfxPath <path-to-cert.pfx> -Password <password> to sign with signtool.exe."
  Write-Host "Checking existing signatures instead:"
  foreach ($t in $Targets) {
    if (Test-Path $t) {
      Get-AuthenticodeSignature $t | Format-List Path, Status, StatusMessage, SignerCertificate
    }
  }
  exit 0
}

$signtool = Get-Command signtool.exe -ErrorAction SilentlyContinue
if (-not $signtool) {
  $kit = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\*\x64\signtool.exe" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1
  if ($kit) { $signtool = $kit.FullName }
}
if (-not $signtool) {
  throw "signtool.exe not found. Install the Windows 10/11 SDK."
}

foreach ($t in $Targets) {
  if (-not (Test-Path $t)) {
    Write-Warning "Skipping missing file: $t"
    continue
  }
  Write-Host "Signing $t ..."
  & $signtool sign /fd SHA256 /f $PfxPath /p $Password /tr $TimestampUrl /td SHA256 $t
  & $signtool verify /pa /v $t
}
