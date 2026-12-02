# Deploy: BE lên Render, FE lên Vercel, DB trên Azure SQL

## 1. Database (Azure SQL) — đã làm 01/12/2026
- Server `daycareadmin.database.windows.net`, database `DayCareElderlyDB` (gói Free, tự tạm dừng khi hết hạn mức, không tính tiền).
- Đã chạy `database/schema-full.sql` + `database/seed-reference-data.sql` → dữ liệu sạch (xem `database/README.md`).
- Tường lửa: Azure portal → SQL server `daycareadmin` → Security → Networking → Firewall rules.
  Thêm IP gửi đi của Render (Render → service → **Connect** → **Outbound** liệt kê các IP), mỗi IP một dòng.

## 2. Backend → Render (Web Service, Docker)
- New → **Web Service** → chọn repo GitHub, nhánh cần deploy.
- **Root Directory**: `BE` · **Runtime/Language**: Docker · **Dockerfile Path**: `./Dockerfile` · Instance: Free.
- **Environment variables** (dấu `__` = dấu `:` trong appsettings):

| Key | Giá trị |
|---|---|
| `ConnectionStrings__DefaultConnection` | `Server=tcp:daycareadmin.database.windows.net,1433;Initial Catalog=DayCareElderlyDB;User ID=daycareadmin;Password=<MẬT KHẨU>;Encrypt=True;TrustServerCertificate=False;Connection Timeout=60;` |
| `JwtSettings__SecretKey` | chuỗi ngẫu nhiên ≥ 64 ký tự (bấm **Generate** trên Render). **Không** dùng key trong appsettings.json |
| `Cors__AllowedOrigins__0` | `https://<tên-app>.vercel.app` (không có `/` ở cuối) |
| `Cloudinary__CloudName` / `Cloudinary__ApiKey` / `Cloudinary__ApiSecret` | lấy ở Cloudinary dashboard (đang lưu trong user-secrets máy dev) |
| `PayOS__ClientId` / `PayOS__ApiKey` / `PayOS__ChecksumKey` | lấy ở PayOS dashboard (nên tạo key mới vì key cũ đã nằm trong git) |
| `Anthropic__ApiKey` | chưa dùng (phân ca đã bỏ AI); để dành cho chatbox AI sau này |
| `Logging__LogLevel__Default` | `Warning` — mặc định API in mọi câu SQL ra log, rất nhiều và chậm |

- Kiểm tra sau deploy: mở `https://<tên>.onrender.com/api/family/packages` → trả JSON (401 khi chưa đăng nhập
  là bình thường nếu endpoint chưa `[AllowAnonymous]`) nghĩa là API đã chạy; lỗi 502/503 là API chưa lên, xem tab Logs.
  Dòng log "Failed to determine the https port for redirect" là bình thường (Render lo HTTPS).
- PayOS dashboard → Webhook URL: `https://<tên>.onrender.com/api/payos/webhook`.
- Lưu ý gói Free của Render: ngủ sau 15 phút không có request, lần mở đầu chờ ~50 giây;
  trong lúc ngủ các job nền (nhắc thuốc, tự xác nhận bàn giao) cũng dừng.
- Khi deploy, API chạy `ASPNETCORE_ENVIRONMENT=Production` → **không** tạo dữ liệu demo, không có Swagger.

## 3. Frontend → Vercel
- Add New → Project → chọn repo.
- **Root Directory**: `FE/day-care-elderly-service` · Framework: **Vite** · Build: `npm run build` · Output: `dist`.
- **Environment Variables**: `VITE_API_BASE_URL` = `https://<tên>.onrender.com` (không có `/` ở cuối).
- `vercel.json` đã chuyển mọi đường dẫn về `index.html` để F5 ở `/dashboard/...` không bị 404.
- Deploy xong: lấy domain `https://<tên-app>.vercel.app` điền vào `Cors__AllowedOrigins__0` trên Render rồi deploy lại BE.

## 4. Sau khi chạy được
1. Đăng nhập `admin@daycare.com` / `Admin@123456` → **đổi mật khẩu ngay**.
2. Tạo tài khoản quản lý trung tâm, nhân viên; nhập vật tư y tế.
