# Build + hash a Kat Music OTA APK on the PC (original signing key).
# Usage: powershell -File scripts\publish-ota.ps1
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)
$manifest = Get-Content ota\manifest.json -Raw | ConvertFrom-Json
$version = $manifest.versionName
Push-Location android
.\gradlew.bat assembleRelease
Pop-Location
$apk = Get-ChildItem android\app\build\outputs\apk\release\*.apk | Select-Object -First 1
$dest = "kat-music-v$version.apk"
Copy-Item $apk.FullName $dest -Force
$hash = (Get-FileHash $dest -Algorithm SHA256).Hash.ToLower()
Write-Host "APK: $dest"
Write-Host "SHA256: $hash"
Write-Host "Next: create GitHub release v$version, upload $dest, set sha256 in ota/manifest.json, merge to main."
