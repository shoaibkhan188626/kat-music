$ErrorActionPreference = "Stop"

Set-Location (Split-Path $PSScriptRoot -Parent)

$devices = @(
    adb devices |
    Where-Object { $_ -match '^\S+\s+device\s*$' } |
    ForEach-Object { ($_ -split '\s+')[0] }
)

if ($devices.Count -ne 1) {
    throw "Connect exactly one authorized Android device."
}

$serial = $devices[0]

$abi = (
    adb -s $serial shell getprop ro.product.cpu.abilist
) -join ""

if ($abi -notmatch "arm64-v8a") {
    throw "Connected device does not support ARM64."
}

adb -s $serial reverse tcp:8081 tcp:8081

if ($LASTEXITCODE -ne 0) {
    throw "ADB reverse failed."
}

Push-Location android

try {
    .\gradlew.bat :app:assembleDebug `
        -PreactNativeArchitectures=arm64-v8a `
        --console=plain

    if ($LASTEXITCODE -ne 0) {
        throw "Debug build failed."
    }

    $apk = (
        Resolve-Path "app\build\outputs\apk\debug\app-debug.apk"
    ).Path

    adb -s $serial install -r $apk

    if ($LASTEXITCODE -ne 0) {
        throw "Development APK installation failed."
    }

    adb -s $serial shell monkey `
        -p com.kat.music.rn.dev `
        -c android.intent.category.LAUNCHER 1

    Write-Host "`nAURELIA DEV INSTALLED" -ForegroundColor Green
}
finally {
    Pop-Location
}