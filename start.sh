#!/bin/bash
# start.sh — Chạy 1 lần là xong, không cần làm gì thêm
# Dùng: ./start.sh
# Yêu cầu: pocketbase binary và cloudflared binary cùng thư mục

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PB_BIN="$SCRIPT_DIR/pocketbase"
CF_BIN="$SCRIPT_DIR/cloudflared"
FRONTEND_DIR="$SCRIPT_DIR"   # thư mục chứa package.json

echo "=============================="
echo "  Sổ Tạp Hoá — Khởi động"
echo "=============================="

# 1. Kiểm tra file cần thiết
if [ ! -f "$PB_BIN" ]; then
  echo "❌ Không tìm thấy 'pocketbase'. Tải tại: https://pocketbase.io/docs/"
  exit 1
fi
if [ ! -f "$CF_BIN" ]; then
  echo "❌ Không tìm thấy 'cloudflared'. Tải tại: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/"
  exit 1
fi

# 2. Khởi động PocketBase nền
echo ""
echo "▶ Khởi động PocketBase..."
"$PB_BIN" serve --http="127.0.0.1:8090" &
PB_PID=$!
sleep 2
echo "  ✓ PocketBase chạy tại http://127.0.0.1:8090"

# 3. Khởi động Cloudflare Tunnel, bắt URL
echo ""
echo "▶ Mở Cloudflare Tunnel..."
TUNNEL_LOG=$(mktemp)
"$CF_BIN" tunnel --url http://127.0.0.1:8090 --no-autoupdate 2>"$TUNNEL_LOG" &
CF_PID=$!

# Đợi URL xuất hiện trong log (tối đa 30 giây)
TUNNEL_URL=""
for i in $(seq 1 30); do
  TUNNEL_URL=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$TUNNEL_LOG" | head -1)
  [ -n "$TUNNEL_URL" ] && break
  sleep 1
done

if [ -z "$TUNNEL_URL" ]; then
  echo "❌ Không lấy được URL tunnel. Xem log: $TUNNEL_LOG"
  kill $PB_PID $CF_PID 2>/dev/null
  exit 1
fi

echo "  ✓ Tunnel URL: $TUNNEL_URL"

# 4. Ghi URL vào .env rồi build React
echo ""
echo "▶ Build frontend với URL mới..."
cd "$FRONTEND_DIR"

# Đọc GEMINI key từ .env hiện tại nếu có
GEMINI_KEY=""
if [ -f .env ]; then
  GEMINI_KEY=$(grep VITE_GEMINI_API_KEY .env | cut -d '=' -f2)
fi

# Ghi .env mới
cat > .env << ENVEOF
VITE_PB_URL=$TUNNEL_URL
VITE_GEMINI_API_KEY=$GEMINI_KEY
ENVEOF

npm run build > /dev/null 2>&1
echo "  ✓ Build xong"

# 5. Chạy preview server (iPad truy cập qua IP local)
echo ""
echo "▶ Khởi động web server..."
npm run preview -- --host 0.0.0.0 --port 4173 &
WEB_PID=$!
sleep 1

# Lấy IP local
LOCAL_IP=$(hostname -I 2>/dev/null | awk '{print $1}')
[ -z "$LOCAL_IP" ] && LOCAL_IP="(IP máy tính của bạn)"

echo ""
echo "=============================="
echo "✅ Sổ Tạp Hoá đã sẵn sàng!"
echo "=============================="
echo ""
echo "📱 iPad/điện thoại cùng WiFi:"
echo "   http://$LOCAL_IP:4173"
echo ""
echo "🌐 Truy cập từ bất kỳ đâu (qua internet):"
echo "   $TUNNEL_URL  ← NHƯNG cần rebuild khi mở lại"
echo ""
echo "🔧 PocketBase Admin:"
echo "   http://127.0.0.1:8090/_/"
echo ""
echo "Nhấn Ctrl+C để tắt tất cả"
echo "=============================="

# Dọn dẹp khi Ctrl+C
cleanup() {
  echo ""
  echo "Đang tắt..."
  kill $PB_PID $CF_PID $WEB_PID 2>/dev/null
  rm -f "$TUNNEL_LOG"
  echo "Đã tắt."
}
trap cleanup EXIT INT TERM

# Giữ script chạy
wait
