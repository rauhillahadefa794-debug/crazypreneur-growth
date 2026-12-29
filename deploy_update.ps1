$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem

$rootDir    = "C:\Users\HYPE AMD\.gemini\antigravity\scratch\crazypreneur-growth"
$appDir     = Join-Path $rootDir "app"
$verFile    = Join-Path $appDir "version.json"
$swFile     = Join-Path $appDir "sw.js"
$indexFile  = Join-Path $appDir "index.html"
$appJsFile  = Join-Path $appDir "app.js"
$cfgFile    = Join-Path $rootDir "netlify-config.json"

Write-Host "=====================================================" -ForegroundColor Magenta
Write-Host "  CRAZYPRENEUR HUB — PUSH UPDATE DESKTOP -> SEMUA HP" -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Magenta

# 1. Baca versi saat ini dan naikkan patch version (+1)
$verObj = Get-Content $verFile -Raw -Encoding UTF8 | ConvertFrom-Json
$oldVer = [string]$verObj.version
$parts  = $oldVer.Split(".")
if ($parts.Count -eq 3) {
    $newVer = "$($parts[0]).$($parts[1]).$([int]$parts[2] + 1)"
} else {
    $newVer = "1.3.1"
}

$noteInput = Read-Host "Catatan pembaruan (boleh kosong lalu Enter)"
if ([string]::IsNullOrWhiteSpace($noteInput)) {
    $noteInput = "Pembaruan otomatis dari Desktop ($newVer)"
}

$nowIso = (Get-Date).ToString("yyyy-MM-ddTHH:mm:sszzz")
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

# 2. Update version.json
$newVerJson = @"
{
  "version": "$newVer",
  "buildTime": "$nowIso",
  "notes": "$($noteInput.Replace('"', '\"'))"
}
"@
[System.IO.File]::WriteAllText($verFile, $newVerJson, $utf8NoBom)

# 3. Update sw.js CACHE_NAME
$swTxt = [System.IO.File]::ReadAllText($swFile, $utf8NoBom)
$swTxt = [regex]::Replace($swTxt, "const CACHE_NAME = 'crazypreneur-hub-v[^']+';", "const CACHE_NAME = 'crazypreneur-hub-v$newVer';")
[System.IO.File]::WriteAllText($swFile, $swTxt, $utf8NoBom)

# 4. Update index.html cache-buster ?v=...
$idxTxt = [System.IO.File]::ReadAllText($indexFile, $utf8NoBom)
$idxTxt = [regex]::Replace($idxTxt, "styles\.css(\?v=[^""]+)?", "styles.css?v=$newVer")
$idxTxt = [regex]::Replace($idxTxt, "data\.js(\?v=[^""]+)?", "data.js?v=$newVer")
$idxTxt = [regex]::Replace($idxTxt, "app\.js(\?v=[^""]+)?", "app.js?v=$newVer")
$idxTxt = [regex]::Replace($idxTxt, "Versi: v[0-9]+\.[0-9]+\.[0-9]+", "Versi: v$newVer")
[System.IO.File]::WriteAllText($indexFile, $idxTxt, $utf8NoBom)

# 5. Update APP_VERSION di app.js
$jsTxt = [System.IO.File]::ReadAllText($appJsFile, $utf8NoBom)
$jsTxt = [regex]::Replace($jsTxt, 'const APP_VERSION = "[^"]+";', "const APP_VERSION = `"$newVer`";")
[System.IO.File]::WriteAllText($appJsFile, $jsTxt, $utf8NoBom)

Write-Host "`n[OK] Versi dinaikkan: v$oldVer -> v$newVer" -ForegroundColor Green

# 6. Cek apakah netlify-config.json sudah diisi untuk 1-klik push otomatis
$cfg = $null
if (Test-Path $cfgFile) {
    $cfg = Get-Content $cfgFile -Raw -Encoding UTF8 | ConvertFrom-Json
}

if ($cfg -and -not [string]::IsNullOrWhiteSpace($cfg.siteId) -and -not [string]::IsNullOrWhiteSpace($cfg.accessToken)) {
    Write-Host "[...] Mengemas folder app dan mengunggah langsung ke Netlify..." -ForegroundColor Yellow
    $zipPath = Join-Path $env:TEMP "crazypreneur-app-$newVer.zip"
    if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
    [System.IO.Compression.ZipFile]::CreateFromDirectory($appDir, $zipPath)

    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $deployUrl = "https://api.netlify.com/api/v1/sites/$($cfg.siteId.Trim())/deploys"
        $headers = @{
            "Authorization" = "Bearer $($cfg.accessToken.Trim())"
            "Content-Type"  = "application/zip"
        }
        $resp = Invoke-RestMethod -Uri $deployUrl -Method Post -Headers $headers -InFile $zipPath
        Write-Host "`n[BERHASIL!] Versi v$newVer sudah LIVE di Netlify!" -ForegroundColor Green
        Write-Host "Link: $($resp.ssl_url)" -ForegroundColor Cyan
        Write-Host "Semua HP (kamu & partner) akan otomatis memperbarui diri saat aplikasi dibuka / dalam 60 detik." -ForegroundColor White
    } catch {
        Write-Host "`n[GAGAL UPLOAD OTOMATIS] $($_.Exception.Message)" -ForegroundColor Red
        Write-Host "Silakan drag-and-drop folder 'app' secara manual di Netlify -> Deploys." -ForegroundColor Yellow
    } finally {
        if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
    }
} else {
    Write-Host "`nMode Manual Cepat (netlify-config.json belum diisi):" -ForegroundColor Yellow
    Write-Host "1. Membuka folder 'app' di File Explorer..."
    Write-Host "2. Membuka dashboard Netlify -> tab Deploys -> tarik & lepas folder 'app'."
    Write-Host "   (Tips: Isi siteId & accessToken di netlify-config.json agar nanti 1-klik otomatis tanpa drag-drop!)" -ForegroundColor Gray
    Start-Process explorer.exe "/select,`"$appDir`""
    if ($cfg -and -not [string]::IsNullOrWhiteSpace($cfg.siteUrl)) {
        Start-Process $cfg.siteUrl
    } else {
        Start-Process "https://app.netlify.com/"
    }
}

Write-Host "`nSelesai! Tekan Enter untuk menutup..."
Read-Host | Out-Null
