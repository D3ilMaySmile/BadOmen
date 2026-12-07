param(
    [ValidateSet("gnu", "msvc", "auto")]
    [string]$Toolchain = "auto",
    [switch]$SkipInstaller
)

$ErrorActionPreference = "Stop"

$CargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
if (Test-Path $CargoBin) {
    $env:PATH = "$CargoBin;$env:PATH"
}

if ($Toolchain -eq "auto") {
    $hasCl = $null -ne (Get-Command "cl.exe" -ErrorAction SilentlyContinue)
    if ($hasCl) {
        $Toolchain = "msvc"
    } else {
        $Toolchain = "gnu"
    }
}

Write-Host "==> Using Rust target toolchain: $Toolchain" -ForegroundColor Cyan

$RootParent = Split-Path -Parent (Resolve-Path "$PSScriptRoot\..")
$BuildTarget = Join-Path $RootParent "_bad_omen_target"
$env:CARGO_TARGET_DIR = $BuildTarget

if ($Toolchain -eq "gnu") {
    & rustup default stable-x86_64-pc-windows-gnu
    $WinLibsDir = Get-ChildItem -Recurse -Filter "gcc.exe" "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty DirectoryName
    if ($WinLibsDir) {
        $JunctionDir = Join-Path $RootParent "_mingw64"
        $MingwRoot = Split-Path -Parent $WinLibsDir
        if (-not (Test-Path $JunctionDir)) {
            cmd /c mklink /J "`"$JunctionDir`"" "`"$MingwRoot`"" | Out-Null
        }
        $env:PATH = "$JunctionDir\bin;$env:PATH"
    }
    $SelfContainedGcc = Join-Path $env:USERPROFILE ".rustup\toolchains\stable-x86_64-pc-windows-gnu\lib\rustlib\x86_64-pc-windows-gnu\bin\self-contained\x86_64-w64-mingw32-gcc.exe"
    if (Test-Path $SelfContainedGcc) {
        $env:CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER = $SelfContainedGcc
    }
} else {
    & rustup default stable-x86_64-pc-windows-msvc
}

Write-Host "==> Running frontend unit tests and Vite production build..." -ForegroundColor Cyan
& npm.cmd run test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& npm.cmd run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if ($SkipInstaller) {
    Write-Host "==> Building standalone bad-omen.exe..." -ForegroundColor Cyan
    & npx.cmd tauri build --no-bundle
} else {
    Write-Host "==> Building standalone bad-omen.exe + NSIS installer..." -ForegroundColor Cyan
    & npx.cmd tauri build
}
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$OutDir = Join-Path (Resolve-Path "$PSScriptRoot\..") "dist-windows"
New-Item -ItemType Directory -Force $OutDir | Out-Null
Copy-Item (Join-Path $BuildTarget "release\bad-omen.exe") (Join-Path $OutDir "bad-omen.exe") -Force
if (Test-Path (Join-Path $BuildTarget "release\WebView2Loader.dll")) {
    Copy-Item (Join-Path $BuildTarget "release\WebView2Loader.dll") (Join-Path $OutDir "WebView2Loader.dll") -Force
}
Get-ChildItem (Join-Path $BuildTarget "release\bundle\nsis\*.exe") -ErrorAction SilentlyContinue |
    ForEach-Object { Copy-Item $_.FullName (Join-Path $OutDir $_.Name) -Force }

Write-Host "==> Ready in $OutDir" -ForegroundColor Green
Get-ChildItem $OutDir
