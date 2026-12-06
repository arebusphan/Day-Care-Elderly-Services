# Deploy: BE lên Render, FE lên Vercel, DB trên Azure SQL

## 1. Database (Azure SQL) — đã làm 01/12/2026
- Server `daycareadmin.database.windows.net`, database `DayCareElderlyDB` (gói Free, tự tạm dừng khi hết hạn mức, không tính tiền).
- Đã chạy `database/schema-full.sql` + `database/seed-reference-data.sql` → dữ liệu sạch (xem `database/README.md`).
- Khi BE khởi động, các script `Apply_AddService.sql`, `Apply_AddInvoices.sql` và `Apply_AddShuttleAssistanceFields.sql` tự đồng bộ bảng dịch vụ bổ sung, hóa đơn và hai cột hỗ trợ xe lăn/lên xuống xe trên cả Development và Production.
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
| `Cors__AllowedOrigins__0` | `https://day-care-elderly-servicess.vercel.app` (không có `/` ở cuối) |
| `Cloudinary__CloudName` / `Cloudinary__ApiKey` / `Cloudinary__ApiSecret` | lấy ở Cloudinary dashboard (đang lưu trong user-secrets máy dev) |
| `PayOS__ClientId` / `PayOS__ApiKey` / `PayOS__ChecksumKey` | lấy ở PayOS dashboard (nên tạo key mới vì key cũ đã nằm trong git) |
| `Anthropic__ApiKey` | chưa dùng (phân ca đã bỏ AI); để dành cho chatbox AI sau này |
| `Google__ClientId` | OAuth 2.0 Client ID từ Google Cloud Console (cho nút Đăng nhập / Đăng ký bằng Gmail) |
| `Email__Provider` | `Auto` (mặc định: ưu tiên SMTP nếu có `SmtpPassword`, hoặc `Brevo` trên Render) |
| `Email__SmtpHost` / `Email__SmtpPort` | `smtp.gmail.com` / `587` (nếu gửi qua Gmail SMTP + App Password 16 ký tự) |
| `Email__SmtpUsername` / `Email__SmtpPassword` | Gmail gửi mã + Google App Password 16 ký tự |
| `Email__BrevoApiKey` / `Email__SenderEmail` | Dùng API web Brevo (khuyên dùng khi deploy Render nếu cổng SMTP bị chặn) |
| `Logging__LogLevel__Default` | `Warning` — mặc định API in mọi câu SQL ra log, rất nhiều và chậm |

### Checklist deploy để Đăng nhập Gmail & Quên mật khẩu chạy ổn định:
1. **Google Cloud Console (OAuth 2.0 Client ID - Web application):**
   - Trong **Authorized JavaScript origins**, khai báo đủ:
     - `https://<tên-app>.vercel.app` (bắt buộc cho bản deploy)
     - `http://localhost:5173` và `http://localhost:5174` (cho chạy local)
   - Dán Client ID vào `Google__ClientId` trên Render **và** `VITE_GOOGLE_CLIENT_ID` trên Vercel (giúp nút Google hiển thị tức thì kể cả lúc Render Free đang ngủ).
2. **Gửi mã OTP Quên mật khẩu về Gmail khi deploy Render:**
   - Gói Free của Render **chặn cổng SMTP (587/465)** nên dùng `Brevo` (HTTPS cổng 443) là ổn định nhất: tạo API Key miễn phí trên Brevo, xác minh địa chỉ Gmail gửi thư (Senders), rồi điền `Email__BrevoApiKey` + `Email__SenderEmail` lên Render (giữ `Email__Provider=Auto`).
   - Trên máy local: chỉ cần điền `Email__SmtpUsername` + `Email__SmtpPassword` (Google App Password 16 ký tự) là gửi thẳng qua Gmail SMTP.
   - Bảng `PasswordResetCodes` sẽ được BE tự động kiểm tra/tạo nếu DB Azure SQL chưa chạy script bổ sung.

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
- **Environment Variables**:
  - `VITE_API_BASE_URL` = `https://<tên>.onrender.com` (không có `/` ở cuối).
  - `VITE_GOOGLE_CLIENT_ID` = Google OAuth Client ID (tùy chọn — nếu bỏ trống, FE tự đọc từ BE `/api/Auth/google-config`).
- `vercel.json` đã chuyển mọi đường dẫn về `index.html` để F5 ở `/dashboard/...` không bị 404.
- Domain FE chính thức: `https://day-care-elderly-servicess.vercel.app`. `vercel.json` chuyển domain cũ có một chữ `s` sang domain này; nếu Vercel Project Settings đang đặt domain cũ làm đích chuyển hướng, hãy đổi domain chính sang `servicess` và gỡ redirect ngược.

## 4. Sau khi chạy được
1. Đăng nhập `admin@daycare.com` / `Admin@123456` → **đổi mật khẩu ngay**.
2. Tạo tài khoản quản lý trung tâm, nhân viên; nhập vật tư y tế.
