# 📒 Sổ Tạp Hoá — Sổ ghi nợ AI cho tiệm tạp hoá nhỏ

Ứng dụng giúp các tiệm tạp hoá nhỏ lẻ số hoá việc ghi nợ khách hàng — thay vì ghi tay lên bảng bút lông mỗi tuần, chỉ cần **chụp ảnh bảng**, AI sẽ tự đọc và tính tổng tiền cần thu theo tháng cho từng khách.

Được thiết kế riêng cho người dùng lớn tuổi, không rành thao tác máy tính/điện thoại: luồng thao tác tối giản, không cần đăng nhập phức tạp, không cần gõ tay dữ liệu.

## ✨ Tính năng

- **Chụp ảnh → AI đọc bảng ghi nợ viết tay**, tự nhận diện tên khách, ngày, số tiền
- **Màn hình xác nhận & sửa lỗi**: AI gắn cờ `confident: false` cho phần đọc không chắc, người dùng chỉ cần sửa đúng chỗ đó thay vì gõ lại từ đầu
- **Tự động khớp khách hàng đã có** để tránh tạo trùng khi quét nhiều tuần
- **Báo cáo công nợ theo tháng**: tổng phát sinh, đã trả, còn thiếu — theo từng khách
- Xuất/copy báo cáo để gửi Zalo cho khách

## 🛠️ Tech stack

| Phần | Công nghệ |
|---|---|
| Frontend | React 18, Vite, TanStack Query, react-hot-toast |
| Backend + DB | [PocketBase](https://pocketbase.io) (SQLite tích hợp, tự host) |
| AI đọc ảnh | Google Gemini 2.5 Flash (Vision) |
| Chi phí vận hành | $0/tháng (Gemini free tier ~1500 req/ngày) |

## 📁 Cấu trúc thư mục

```
src/
  lib/         Kết nối PocketBase & gọi Gemini API
  hooks/       React Query hooks (customers, transactions, scan logs)
  pages/       3 tab chính: Chụp ảnh · Khách hàng · Báo cáo
pocketbase-schema/   Định nghĩa collections cần tạo trong PocketBase
pb_migrations/       Migration scripts cho PocketBase
```

## 🚀 Cài đặt

### 1. Lấy Gemini API Key (miễn phí)

Vào [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → **Create API Key**.

> ⚠️ Không commit key này vào git. Xem phần [Bảo mật](#-bảo-mật) bên dưới.

### 2. Chạy PocketBase

```bash
# Tải PocketBase tại https://pocketbase.io/docs/
./pocketbase serve
# Mở http://127.0.0.1:8090/_/ để tạo tài khoản admin
```

Tạo các collections theo mô tả trong [`pocketbase-schema/README.md`](./pocketbase-schema/README.md), hoặc chạy migration có sẵn trong `pb_migrations/`.

### 3. Chạy frontend

```bash
cp .env.example .env
# Điền VITE_GEMINI_API_KEY và VITE_PB_URL vào .env

npm install
npm run dev
```

Mở `http://localhost:5173`.

### 4. Dùng trên điện thoại (cùng mạng WiFi)

```bash
# Tìm IP máy tính: ipconfig (Windows) / ifconfig (Mac)
# Đổi VITE_PB_URL=http://<ip-máy-tính>:8090 trong .env
npm run build && npm run preview
# Mở http://<ip-máy-tính>:<port> trên điện thoại
```

Muốn truy cập từ xa (ngoài mạng WiFi) có thể dùng Cloudflare Tunnel (`cloudflared`) hoặc deploy PocketBase lên Fly.io — xem `start.sh` / `start.ps1` để tham khảo luồng chạy tự động.

## 🔁 Luồng sử dụng hàng tuần

1. Cuối tuần, mở app trên điện thoại → tab **Chụp ảnh**
2. Chụp bảng bút lông ghi nợ
3. Đợi AI đọc (~5–10 giây)
4. Kiểm tra kết quả, sửa chỗ AI đánh dấu chưa chắc
5. Bấm **Xác nhận & Lưu** — xong, có thể xoá bảng để ghi tuần mới

Cuối tháng, vào tab **Báo cáo** → chọn tháng → xem tổng, bấm **In** hoặc **Copy gửi Zalo**.

## 🔒 Bảo mật

Repo này **không** commit:
- `.env` — chứa API key thật
- `pb_data/` — database PocketBase chứa dữ liệu khách hàng thật và tài khoản admin
- `pocketbase.exe`, `cloudflared.exe` — binary chạy local, tự tải về theo hướng dẫn ở trên

Nếu bạn fork/clone repo này để dùng cho tiệm của mình, nhớ tạo `.env` riêng và **không** commit `pb_data/` của bạn lên git — đó là dữ liệu khách hàng thật.

## 📄 License

Personal project — dùng tự do cho mục đích cá nhân/học tập.
