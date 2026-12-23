# DayCare – Chăm sóc người cao tuổi ban ngày

Hệ thống quản lý một trung tâm chăm sóc ban ngày: gia đình đăng ký gói và theo dõi người thân, nhân viên chăm sóc ghi nhận hằng ngày, quản lý điều phối toàn trung tâm.

## Tải app

**[⬇ Tải APK cho Android](https://github.com/arebusphan/Day-Care-Elderly-Services/releases/latest/download/DayCare.apk)**

1. Mở link trên bằng điện thoại Android và tải file.
2. Mở file vừa tải. Nếu máy hỏi, cho phép cài ứng dụng từ nguồn này.
3. Đăng nhập bằng tài khoản do trung tâm cấp.

App dành cho **gia đình** và **nhân viên**. iOS chưa có bản cài.

**Bản web:** https://day-care-elderly-servicess.vercel.app

## Vai trò

| Vai trò | Làm gì | Dùng trên |
|---|---|---|
| Gia đình | Hồ sơ người thân, mua gói, hóa đơn, theo dõi chăm sóc, báo vắng, đưa đón, tin nhắn, đánh giá | Web, app |
| Nhân viên | Điểm danh, nhật ký chăm sóc, cho uống thuốc, sự cố, vật tư, lịch và đơn nghỉ | Web, app |
| Quản lý trung tâm | Lập kế hoạch, chia nhóm, quản lý nhân viên, đưa đón, hoàn tiền, báo cáo | Web |
| Admin | Người dùng, gói dịch vụ, phòng, hóa đơn, cài đặt hệ thống | Web |

## Một ngày hoạt động

1. **Lập kế hoạch:** quản lý chia cụ thành nhóm, giao nhân viên rồi công bố lịch.
2. **Đón cụ:** nhân viên điểm danh đến.
3. **Chăm sóc:** ghi sinh hiệu, hoạt động, nhật ký, cho uống thuốc theo kế hoạch.
4. **Sự cố:** nhân viên báo cáo, trưởng bộ phận xử lý, gia đình được thông báo.
5. **Kết thúc:** điểm danh về, chốt nhật ký. Gia đình xem lại trên web hoặc app.

## Quy tắc chăm sóc

- Mỗi nhân viên chỉ chăm **một loại nhóm** trong ngày: *Normal* (tối đa 10 cụ) hoặc *Support* (tối đa 4 cụ).
- Nhân viên chỉ ghi nhật ký cho cụ mình phụ trách.
- **Điều dưỡng trưởng:** xem mọi cụ, xử lý sự cố, phân công khi có người nghỉ.
- **Bác sĩ trưởng:** lập kế hoạch thuốc, duyệt chuyển viện.

### Nhân viên nghỉ đột xuất

1. Nhân viên bấm **Báo nghỉ**, hoặc Điều dưỡng trưởng, quản lý báo hộ.
2. Trưởng và quản lý nhận thông báo số cụ chưa có người chăm.
3. Trưởng **Tôi nhận** hoặc **Giao cho** người cùng loại nhóm, còn chỗ.
4. Người nhận ghi được nhật ký ngay. Người nghỉ đi làm lại thì được trả cụ.

## Công nghệ

| Phần | Công nghệ |
|---|---|
| Backend | ASP.NET Core 8, Entity Framework, SQL Server, SignalR, JWT |
| Web | React 19, TypeScript, Vite |
| Mobile | React Native (Expo) |
| Thanh toán | PayOS |

## Chạy trên máy (Windows)

Cần: .NET 8 SDK, Node.js, SQL Server.

1. Tạo database `DayCareElderlyDB` theo [database/README.md](database/README.md).
2. Cài thư viện cho web và app:
   ```
   cd FE/day-care-elderly-service && npm install
   cd ../../Mobile && npm install
   ```
3. Nếu SQL Server không phải `localhost`, tạo file `dev.local.cmd` ở thư mục gốc với dòng `set DB_SERVER=.\SQLEXPRESS`.
4. Chạy tại thư mục gốc:
   ```
   npm run dev
   ```

| Phần | Địa chỉ |
|---|---|
| Backend | http://localhost:5075 |
| Web | http://localhost:5174 |
| App | Quét mã QR trong cửa sổ Mobile bằng Expo Go (cổng 8082) |
