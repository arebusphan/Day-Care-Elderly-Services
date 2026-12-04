# Database

- `schema-full.sql` — script tạo **toàn bộ** schema (38 bảng) sinh từ EF model hiện tại:
  `dotnet ef dbcontext script -p BE/DayCareElderlyService.Models -s BE/DayCareElderlyService.API -o database/schema-full.sql`.
  Dùng cho DB mới (chạy trên database rỗng). Đã kiểm tra chạy sạch trên SQL Server Express và Azure SQL.
- `seed-reference-data.sql` — dữ liệu gốc **sạch** cho DB mới, chạy sau `schema-full.sql`:
  4 vai trò, 1 tài khoản `admin@daycare.com` (mật khẩu mặc định `Admin@123456` — **đổi ngay sau lần đăng nhập đầu**),
  5 gói dịch vụ và 88 hoạt động của gói. Không có cụ / gia đình / nhân viên / vật tư test.
- DB mới hoàn toàn (ví dụ Azure SQL):
  `sqlcmd -S <server> -d <db> -U <user> -N -b -f 65001 -i database/schema-full.sql,database/seed-reference-data.sql`
- Sau khi tạo DB mới hoặc nâng cấp DB đang có, chạy các `BE/DayCareElderlyService.Models/Migrations/Apply_*.sql` còn thiếu (idempotent, chạy lại không sao).
  `OperationsSchema.EnsureAsync` là helper để áp dụng chúng, **không** tự chạy khi API khởi động.
- Sinh lại `schema-full.sql` mỗi khi đổi entity / cấu hình DbContext.
