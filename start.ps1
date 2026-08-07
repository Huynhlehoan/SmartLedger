# start.ps1 - Chay tren Windows PowerShell
# Cach dung: powershell -ExecutionPolicy Bypass -File .\start.ps1

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$PB = "$ScriptDir\pocketbase.exe"
$CF = "$ScriptDir\cloudflared.exe"

Write-Host "==============================" -ForegroundColor Cyan
Write-Host "  So Tap Hoa - Khoi dong" -ForegroundColor Cyan
Write-Host "==============================" -ForegroundColor Cyan

# 1. Kiem tra file can thiet
if (-not (Test-Path $PB)) {
    Write-Host "THIEU: pocketbase.exe" -ForegroundColor Red
    Write-Host "Tai tai: https://pocketbase.io/docs/" -ForegroundColor Yellow
    exit 1
}
if (-not (Test-Path $CF)) {
    Write-Host "THIEU: cloudflared.exe" -ForegroundColor Red
    Write-Host "Tai tai: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/" -ForegroundColor Yellow
    exit 1
}

# 2. Khoi dong PocketBase
Write-Host ""
Write-Host ">> Khoi dong PocketBase..." -ForegroundColor Green
$pbProcess = Start-Process -FilePath $PB -ArgumentList "serve --http=127.0.0.1:8090" -PassThru -WindowStyle Minimized
Start-Sleep -Seconds 2
Write-Host "   OK: http://127.0.0.1:8090" -ForegroundColor Green

# 3. Khoi dong Cloudflare Tunnel
Write-Host ""
Write-Host ">> Mo Cloudflare Tunnel..." -ForegroundColor Green

$tunnelLog = "$env:TEMP\cloudflared_tunnel.log"
if (Test-Path $tunnelLog) { Remove-Item $tunnelLog }

$cfProcess = Start-Process -FilePath $CF `
    -ArgumentList "tunnel --url http://127.0.0.1:8090 --no-autoupdate" `
    -PassThru -WindowStyle Minimized `
    -RedirectStandardError $tunnelLog

# Doi URL xuat hien (toi da 30 giay)
$tunnelUrl = ""
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    if (Test-Path $tunnelLog) {
        $content = Get-Content $tunnelLog -Raw -ErrorAction SilentlyContinue
        if ($content -match 'https://[a-z0-9-]+\.trycloudflare\.com') {
            $tunnelUrl = $Matches[0]
            break
        }
    }
}

if (-not $tunnelUrl) {
    Write-Host "LOI: Khong lay duoc tunnel URL" -ForegroundColor Red
    Write-Host "Xem log: $tunnelLog" -ForegroundColor Yellow
    Stop-Process -Id $pbProcess.Id -ErrorAction SilentlyContinue
    Stop-Process -Id $cfProcess.Id -ErrorAction SilentlyContinue
    exit 1
}

Write-Host "   OK: $tunnelUrl" -ForegroundColor Green

# 4. Doc GEMINI key tu .env cu
$geminiKey = ""
$envFile = "$ScriptDir\.env"
if (Test-Path $envFile) {
    $envContent = Get-Content $envFile
    foreach ($line in $envContent) {
        if ($line -match "VITE_GEMINI_API_KEY=(.+)") {
            $geminiKey = $Matches[1].Trim()
        }
    }
}

# 5. Ghi .env moi va build React
Write-Host ""
Write-Host ">> Build frontend..." -ForegroundColor Green

$envText = "VITE_PB_URL=" + $tunnelUrl + "`nVITE_GEMINI_API_KEY=" + $geminiKey
Set-Content -Path "$ScriptDir\.env" -Value $envText -Encoding UTF8

Set-Location $ScriptDir
npm run build | Out-Null
Write-Host "   OK: Build xong" -ForegroundColor Green

# 6. Chay preview server
Write-Host ""
Write-Host ">> Khoi dong web server..." -ForegroundColor Green
$webProcess = Start-Process -FilePath "npm" `
    -ArgumentList "run preview -- --host 0.0.0.0 --port 4173" `
    -PassThru -WindowStyle Minimized
Start-Sleep -Seconds 2

# Lay IP local
$localIP = (Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.InterfaceAlias -notmatch "Loopback" -and $_.IPAddress -notmatch "^169" } |
    Select-Object -First 1).IPAddress

Write-Host ""
Write-Host "==============================" -ForegroundColor Cyan
Write-Host "  San sang!" -ForegroundColor Green
Write-Host "==============================" -ForegroundColor Cyan
Write-Host ""
Write-Host "iPad/dien thoai (cung WiFi):" -ForegroundColor White
Write-Host "  http://${localIP}:4173" -ForegroundColor Yellow
Write-Host ""
Write-Host "PocketBase Admin:" -ForegroundColor White
Write-Host "  http://127.0.0.1:8090/_/" -ForegroundColor Yellow
Write-Host ""
Write-Host "Nhan Enter de tat tat ca..." -ForegroundColor Gray
Write-Host "==============================" -ForegroundColor Cyan

Read-Host | Out-Null

Write-Host "Dang tat..." -ForegroundColor Yellow
Stop-Process -Id $pbProcess.Id -ErrorAction SilentlyContinue
Stop-Process -Id $cfProcess.Id -ErrorAction SilentlyContinue
Stop-Process -Id $webProcess.Id -ErrorAction SilentlyContinue
Write-Host "Da tat." -ForegroundColor Green
