$ErrorActionPreference = "Stop"

Set-Location (Split-Path $PSScriptRoot -Parent)

Write-Host "Starting Aurelia Metro..." -ForegroundColor Cyan

npx react-native start