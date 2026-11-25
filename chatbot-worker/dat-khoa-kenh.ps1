# dat-khoa-kenh.ps1: đặt khóa cho các kênh nhận tin (Messenger, Zalo OA, Telegram) và bật kênh cho chatbot-worker.
# - Khóa nhập bằng ô ẩn, KHÔNG hiện trên màn hình, KHÔNG lưu vào tệp, KHÔNG ghi vào lịch sử lệnh. Token Cloudflare chỉ tồn tại trong cửa sổ này.
# - Mỗi khóa Enter trống = bỏ qua (giữ khóa cũ trên Worker). Chạy được nhiều lần.
# - Bật kênh (CHANNELS_ENABLED) là bước RIÊNG ở cuối, phải gõ DEPLOY. Chưa bật thì Worker nhận tin nhưng không trả lời ai.
# Chạy: .\dat-khoa-kenh.cmd   (trong thư mục chatbot-worker)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Read-Secret([string]$prompt) {
  $s = Read-Host -Prompt $prompt -AsSecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
function Clean([string]$v) { return $v.Trim().Trim('"').Trim("'").Trim() }

Write-Host '== Bước 1: API token Cloudflare (tài khoản chứa Worker, mẫu "Edit Cloudflare Workers") ==' -ForegroundColor Cyan
$token = ''
$clip = ''
try { $clip = Clean ((Get-Clipboard -Raw) -as [string]) } catch { $clip = '' }
if ($clip -match '^[A-Za-z0-9_\-]{35,80}$') {
  Write-Host ("Khay nhớ tạm có chuỗi dài {0} ký tự đúng dạng token (không hiển thị)." -f $clip.Length) -ForegroundColor Yellow
  $use = Read-Host 'Enter để dùng chuỗi này, hoặc gõ N rồi Enter để dán token khác'
  if ($use -notmatch '^[Nn]') { $token = $clip }
}
$clip = $null
while (-not $token) {
  $typed = Clean (Read-Secret 'Bấm Copy token ở trang Cloudflare rồi nhấn Enter (hoặc dán token rồi Enter; chữ không hiện)')
  if ($typed -match '^[A-Za-z0-9_\-]{35,80}$') { $token = $typed }
  else { try { $c2 = Clean ((Get-Clipboard -Raw) -as [string]) } catch { $c2 = '' }; if ($c2 -match '^[A-Za-z0-9_\-]{35,80}$') { $token = $c2 } }
}
$env:CLOUDFLARE_API_TOKEN = $token
Write-Host ("Đã nhận token dài {0} ký tự." -f $token.Length) -ForegroundColor Green
& npx.cmd wrangler whoami
if ($LASTEXITCODE -ne 0) { throw 'Token chưa dùng được. Kiểm tra quyền và đúng tài khoản chứa Worker, rồi chạy lại.' }

Write-Host ''
Write-Host '== Bước 2: đặt khóa kênh (Enter trống để bỏ qua từng khóa) ==' -ForegroundColor Cyan
Write-Host 'Messenger: lấy ở developers.facebook.com (ứng dụng Meta) và Trang Facebook. Zalo: ở developers.zalo.me (ứng dụng) và oa.zalo.me. Telegram: @BotFather và id nhóm.'
$items = @(
  @('PAGE_ACCESS_TOKEN', 'Messenger: mã truy cập Trang (Page access token)'),
  @('META_APP_SECRET', 'Messenger: khóa bí mật ứng dụng Meta (App Secret)'),
  @('MESSENGER_VERIFY_TOKEN', 'Messenger: mã xác minh webhook (tự đặt một chuỗi dài, nhớ để dán vào trang Meta; Enter trống để tự tạo)'),
  @('ZALO_APP_ID', 'Zalo: ID ứng dụng (App ID)'),
  @('ZALO_APP_SECRET', 'Zalo: khóa bí mật ứng dụng (Secret key của ứng dụng)'),
  @('ZALO_OA_SECRET', 'Zalo: khóa bí mật của OA (OA Secret key, dùng kiểm chữ ký webhook)'),
  @('ZALO_ACCESS_TOKEN', 'Zalo: access token của OA'),
  @('ZALO_REFRESH_TOKEN', 'Zalo: refresh token của OA (Worker tự làm mới token và lưu lại)'),
  @('TELEGRAM_BOT_TOKEN', 'Telegram: token bot báo cho sale'),
  @('TELEGRAM_CHAT_ID', 'Telegram: id nhóm hoặc người nhận (số, nhóm thường bắt đầu bằng dấu trừ)')
)
foreach ($it in $items) {
  $name = $it[0]
  $v = Clean (Read-Secret ("{0} ({1})" -f $name, $it[1]))
  if (-not $v -and $name -eq 'MESSENGER_VERIFY_TOKEN') {
    $v = -join ((48..57) + (97..122) | Get-Random -Count 28 | ForEach-Object { [char]$_ })
    Write-Host ("Đã tự tạo mã xác minh Messenger. Dán đúng chuỗi này vào ô 'Verify token' ở trang Meta: {0}" -f $v) -ForegroundColor Yellow
  }
  if ($v) {
    $v | & npx.cmd wrangler secret put $name
    if ($LASTEXITCODE -ne 0) { Write-Host "Không đặt được $name" -ForegroundColor Red } else { Write-Host "Đã đặt $name" -ForegroundColor Green }
  } else { Write-Host "Bỏ qua $name" }
  $v = $null
}

Write-Host ''
Write-Host '== Bước 3: bật kênh (BƯỚC RIÊNG, ảnh hưởng khách thật) ==' -ForegroundColor Cyan
Write-Host 'Hiện tại Worker nhận tin nhưng KHÔNG trả lời cho đến khi bật. Chỉ bật sau khi anh đã duyệt kịch bản (file 19) và thử ở Command Center.'
$list = Read-Host 'Gõ danh sách kênh cần bật, cách nhau bằng dấu phẩy: messenger, zalo, web (Enter trống = giữ nguyên, chưa bật gì)'
$list = ($list -replace '\s', '').ToLower()
if ($list) {
  if ($list -notmatch '^(messenger|zalo|web)(,(messenger|zalo|web))*$') { throw 'Danh sách chỉ gồm messenger, zalo, web.' }
  $go = Read-Host ("Bật kênh: {0}. Khách thật sẽ nhận câu trả lời của AI. Gõ DEPLOY để làm" -f $list)
  if ($go -ceq 'DEPLOY') {
    $toml = Join-Path $PSScriptRoot 'wrangler.toml'
    $bak = "$toml.bak-" + (Get-Date -Format 'yyyyMMddHHmm')
    Copy-Item $toml $bak
    $t = Get-Content -Raw -LiteralPath $toml -Encoding UTF8
    $t2 = [regex]::Replace($t, '(?m)^CHANNELS_ENABLED\s*=\s*"[^"]*"', ('CHANNELS_ENABLED = "{0}"' -f $list))
    [IO.File]::WriteAllText($toml, $t2, (New-Object Text.UTF8Encoding($false)))
    & npx.cmd wrangler deploy
    if ($LASTEXITCODE -ne 0) { throw 'Deploy lỗi. Chép dòng lỗi gửi cho trợ lý (không gửi token).' }
    Write-Host ("Đã bật: {0}. Muốn tắt gấp: đặt CHANNELS_ENABLED = `"`" trong wrangler.toml rồi chạy lại .\deploy.cmd (bản sao lưu cũ: {1})." -f $list, $bak) -ForegroundColor Green
  } else { Write-Host 'Đã dừng, chưa bật gì.' }
} else { Write-Host 'Giữ nguyên, chưa bật kênh nào.' }
Remove-Item Env:CLOUDFLARE_API_TOKEN -ErrorAction SilentlyContinue
Write-Host ''
Write-Host 'Xong. Kiểm tra: mở https://vinakin-chatbot.vinakin.workers.dev/health để xem kênh nào đã đủ khóa (chỉ hiện đúng/sai).' -ForegroundColor Green
