<#
.SYNOPSIS
  Cài và khởi tạo MySQL 8.4 native cho dev local trên Windows (không dùng Docker).

.DESCRIPTION
  - Nếu chưa có MySQL Server: cài Oracle.MySQL qua winget (sẽ hiện UAC, cần bấm Yes).
  - Data dir, config, pid file nằm trong .local/mysql (đã gitignore), không đụng MySQL cài theo hệ thống.
  - Khởi tạo data dir nếu chưa có, chạy mysqld nền ở 127.0.0.1:3306, tạo database aether + aether_test
    và user aether/aether khớp DATABASE_URL trong .env.example.
  - Chạy lại nhiều lần an toàn (idempotent): không init lại data dir cũ, không tạo trùng database/user.
  - CẢNH BÁO: root không mật khẩu (initialize-insecure) và chỉ bind 127.0.0.1 — chỉ dùng cho máy dev cá nhân.

.PARAMETER Stop
  Dừng tiến trình mysqld của script này (theo pid file trong .local/mysql).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/setup-local-mysql.ps1
  powershell -ExecutionPolicy Bypass -File scripts/setup-local-mysql.ps1 -Stop
#>
[CmdletBinding()]
param([switch]$Stop)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$localRoot = Join-Path $repoRoot '.local\mysql'
$dataDir = Join-Path $localRoot 'data'
$configFile = Join-Path $localRoot 'my.ini'
$pidFile = Join-Path $localRoot 'mysql.pid'
$port = 3306

function Find-MySqlBin {
  $cmd = Get-Command mysqld -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $candidates = @(Get-ChildItem 'C:\Program Files\MySQL\MySQL Server *\bin\mysqld.exe' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending)
  if ($candidates.Count -gt 0) { return $candidates[0].FullName }
  return $null
}

if ($Stop) {
  if (-not (Test-Path $pidFile)) {
    Write-Host 'Không tìm thấy pid file, không có mysqld nào của script này đang chạy.'
    return
  }
  $pidValue = [int](Get-Content $pidFile -Raw).Trim()
  if (Get-Process -Id $pidValue -ErrorAction SilentlyContinue) {
    Stop-Process -Id $pidValue
    Write-Host "Đã dừng mysqld (PID $pidValue)."
  } else {
    Write-Host "mysqld (PID $pidValue) không còn chạy."
  }
  return
}

$mysqld = Find-MySqlBin
if (-not $mysqld) {
  Write-Host 'Chưa thấy MySQL Server. Đang cài Oracle.MySQL 8.4 qua winget (có thể hiện UAC, hãy bấm Yes)...'
  winget install --id Oracle.MySQL -e --silent --accept-package-agreements --accept-source-agreements
  if ($LASTEXITCODE -ne 0) {
    throw "winget install thất bại (mã $LASTEXITCODE). Hãy chạy lại script từ PowerShell có quyền admin, hoặc cài tay tại https://dev.mysql.com/downloads/mysql/ rồi chạy lại script."
  }
  $mysqld = Find-MySqlBin
  if (-not $mysqld) {
    throw 'Cài xong nhưng không tìm thấy mysqld.exe. Hãy đóng/mở lại terminal rồi chạy lại script.'
  }
}

$binDir = Split-Path -Parent $mysqld
$mysqlExe = Join-Path $binDir 'mysql.exe'
$mysqlAdminExe = Join-Path $binDir 'mysqladmin.exe'
$basedir = (Split-Path -Parent $binDir).Replace('\', '/')
$dataDirUri = $dataDir.Replace('\', '/')
$pidFileUri = $pidFile.Replace('\', '/')

New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

if (-not (Test-Path $configFile)) {
  @"
[mysqld]
basedir="$basedir"
datadir="$dataDirUri"
pid-file="$pidFileUri"
port=$port
bind-address=127.0.0.1
mysqlx=OFF
character-set-server=utf8mb4
[client]
host=127.0.0.1
port=$port
default-character-set=utf8mb4
"@ | Set-Content -Path $configFile -Encoding ascii
}

if (-not (Test-Path (Join-Path $dataDir 'mysql'))) {
  Write-Host "Đang khởi tạo data dir tại $dataDir ..."
  & $mysqld "--defaults-file=$configFile" --initialize-insecure
  if ($LASTEXITCODE -ne 0) { throw 'mysqld --initialize-insecure thất bại.' }
}

$runningPid = 0
if (Test-Path $pidFile) {
  $runningPid = [int](Get-Content $pidFile -Raw).Trim()
}
$isRunning = $runningPid -gt 0 -and [bool](Get-Process -Id $runningPid -ErrorAction SilentlyContinue)

if (-not $isRunning) {
  $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($listener) {
    throw "Cổng $port đang được tiến trình khác chiếm (PID $($listener.OwningProcess)). Hãy dừng tiến trình đó trước, hoặc kiểm tra xem MySQL service hệ thống đã chạy chưa."
  }
  Write-Host 'Đang khởi động mysqld nền...'
  Start-Process -FilePath $mysqld -ArgumentList "--defaults-file=$configFile" -WindowStyle Hidden
}

$ready = $false
for ($i = 0; $i -lt 60; $i++) {
  & $mysqlAdminExe --host=127.0.0.1 "--port=$port" --user=root ping 2>$null | Out-Null
  if ($LASTEXITCODE -eq 0) { $ready = $true; break }
  Start-Sleep -Seconds 1
}
if (-not $ready) {
  throw "mysqld không sẵn sàng sau 60 giây. Xem log trong $dataDir (file *.err)."
}

$sql = @"
CREATE DATABASE IF NOT EXISTS aether;
CREATE DATABASE IF NOT EXISTS aether_test;
CREATE USER IF NOT EXISTS 'aether'@'localhost' IDENTIFIED BY 'aether';
CREATE USER IF NOT EXISTS 'aether'@'127.0.0.1' IDENTIFIED BY 'aether';
ALTER USER 'aether'@'localhost' IDENTIFIED BY 'aether';
ALTER USER 'aether'@'127.0.0.1' IDENTIFIED BY 'aether';
GRANT ALL PRIVILEGES ON aether.* TO 'aether'@'localhost';
GRANT ALL PRIVILEGES ON aether.* TO 'aether'@'127.0.0.1';
GRANT ALL PRIVILEGES ON aether_test.* TO 'aether'@'localhost';
GRANT ALL PRIVILEGES ON aether_test.* TO 'aether'@'127.0.0.1';
FLUSH PRIVILEGES;
"@
$sql | & $mysqlExe --host=127.0.0.1 "--port=$port" --user=root
if ($LASTEXITCODE -ne 0) { throw 'Tạo database/user thất bại.' }

& $mysqlExe --host=127.0.0.1 "--port=$port" --user=aether --password=aether -N -e 'SELECT 1' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Đăng nhập bằng user aether/aether thất bại sau khi cấp quyền.' }

Write-Host "MySQL 8.4 đang chạy ở 127.0.0.1:$port (data: $dataDir)"
Write-Host 'Database: aether (user aether/aether), aether_test'
if (-not (Test-Path (Join-Path $repoRoot '.env'))) {
  Write-Host 'Chưa có .env: tạo bằng .env.example (DATABASE_URL trong file mẫu đã đúng cho MySQL native), rồi chạy pnpm db:migrate, pnpm db:seed, pnpm dev.'
} else {
  Write-Host 'Bước tiếp theo: pnpm db:migrate, pnpm db:seed, pnpm dev.'
}
Write-Host 'Dừng MySQL: powershell -ExecutionPolicy Bypass -File scripts/setup-local-mysql.ps1 -Stop'
