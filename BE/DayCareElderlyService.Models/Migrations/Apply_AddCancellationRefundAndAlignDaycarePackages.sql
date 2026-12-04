SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.ServiceRegistrations', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'CancellationPolicyAcceptedAt') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD CancellationPolicyAcceptedAt DATETIME2(0) NULL;
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'CancellationRequestedAt') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD CancellationRequestedAt DATETIME2(0) NULL;
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'CancellationReason') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD CancellationReason NVARCHAR(500) NULL;
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'CancellationFeeAmount') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD CancellationFeeAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_ServiceRegistrations_CancellationFeeAmount DEFAULT (0);
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'RefundAmount') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD RefundAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_ServiceRegistrations_RefundAmount DEFAULT (0);
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'RefundStatus') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD RefundStatus NVARCHAR(30) NOT NULL CONSTRAINT DF_ServiceRegistrations_RefundStatus DEFAULT (N'None');
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'RefundCompletedAt') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD RefundCompletedAt DATETIME2(0) NULL;
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'RefundTransferReference') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD RefundTransferReference NVARCHAR(100) NULL;
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'RefundBankName') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD RefundBankName NVARCHAR(120) NULL;
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'RefundAccountName') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD RefundAccountName NVARCHAR(120) NULL;
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'RefundAccountNumber') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD RefundAccountNumber NVARCHAR(34) NULL;

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.ServiceRegistrations') AND name = N'IX_ServiceRegistrations_RefundStatus')
        CREATE INDEX IX_ServiceRegistrations_RefundStatus ON dbo.ServiceRegistrations (RefundStatus, CancellationRequestedAt);
END;

IF OBJECT_ID(N'dbo.ServicePackages', N'U') IS NOT NULL
BEGIN
    UPDATE dbo.ServicePackages SET
        PackageName = N'Cơ bản',
        Description = N'Chăm sóc bán trú cho người cao tuổi còn tương đối tự lập, cần sinh hoạt an toàn và giao lưu ban ngày.',
        Price = 6400000, PricePerDay = 320000, PriceMonth3Days = 3840000, PriceMonthFullWeek = 6400000,
        Highlights = N'Chăm sóc bán trú 07:00–17:00;Bữa ăn và bữa phụ trong ngày;Theo dõi chỉ số sức khỏe cơ bản;Dưỡng sinh và hoạt động giao lưu',
        IncludedServices = N'Bán trú tiêu chuẩn;Bữa sáng, bữa trưa, bữa phụ;Theo dõi chỉ số cơ bản;Nhật ký chăm sóc gửi gia đình',
        TargetAudience = N'Người cao tuổi tự chủ phần lớn sinh hoạt, cần môi trường ban ngày an toàn và có bạn đồng hành',
        PricingNote = N'Chưa bao gồm đưa đón và hỗ trợ chăm sóc tăng cường.',
        EndOfLifeRoomIncluded = 0
    WHERE PackageId = 1;

    UPDATE dbo.ServicePackages SET
        PackageName = N'Phục hồi chức năng',
        Description = N'Chăm sóc ban ngày kết hợp bài tập vận động phù hợp với người lớn tuổi sau phẫu thuật hoặc suy giảm vận động.',
        Price = 9000000, PricePerDay = 450000, PriceMonth3Days = 5400000, PriceMonthFullWeek = 9000000,
        Highlights = N'Bài tập tầm vận động và thăng bằng;Buổi phục hồi theo lịch đã đăng ký;Theo dõi tiến triển;Báo cáo định kỳ cho gia đình',
        IncludedServices = N'Toàn bộ quyền lợi Gói Cơ bản;Bài tập phục hồi theo lịch;Dụng cụ tập phù hợp;Ghi nhận tiến triển vận động',
        TargetAudience = N'Người cao tuổi yếu vận động hoặc cần luyện tập phục hồi theo hướng dẫn chuyên môn',
        PricingNote = N'Phác đồ tập cần được trung tâm đánh giá trước khi bắt đầu.',
        EndOfLifeRoomIncluded = 0
    WHERE PackageId = 2;

    UPDATE dbo.ServicePackages SET
        PackageName = N'Sa sút trí tuệ',
        Description = N'Lịch sinh hoạt có cấu trúc, hỗ trợ an toàn và hoạt động kích thích nhận thức trong thời gian ban ngày.',
        Price = 10000000, PricePerDay = 500000, PriceMonth3Days = 6000000, PriceMonthFullWeek = 10000000,
        Highlights = N'Lịch sinh hoạt đều đặn;Hoạt động gợi nhớ và âm nhạc;Khu sinh hoạt có kiểm soát ra vào;Hướng dẫn giao tiếp riêng cho từng cụ',
        IncludedServices = N'Toàn bộ quyền lợi Gói Cơ bản;Hoạt động nhận thức phù hợp;Nhân viên được hướng dẫn hỗ trợ người suy giảm trí nhớ;Cập nhật tình hình cho gia đình',
        TargetAudience = N'Người cao tuổi suy giảm trí nhớ mức nhẹ đến trung bình, cần được quan sát trong ngày',
        PricingNote = N'Trung tâm đánh giá mức hỗ trợ an toàn trước khi xác nhận chỗ.',
        EndOfLifeRoomIncluded = 0
    WHERE PackageId = 3;

    UPDATE dbo.ServicePackages SET
        PackageName = N'Sau tai biến',
        Description = N'Hỗ trợ vận động, sinh hoạt và theo dõi trong ngày cho người cao tuổi có di chứng sau đột quỵ.',
        Price = 12000000, PricePerDay = 600000, PriceMonth3Days = 7200000, PriceMonthFullWeek = 12000000,
        Highlights = N'Tập vận động có hỗ trợ;Hỗ trợ di chuyển an toàn;Theo dõi dấu hiệu sức khỏe theo kế hoạch;Điều chỉnh bữa ăn theo hướng dẫn gia đình và chuyên môn',
        IncludedServices = N'Toàn bộ quyền lợi Gói Cơ bản;Hỗ trợ vận động và chuyển tư thế;Theo dõi theo kế hoạch chăm sóc;Báo cáo tình hình cho gia đình',
        TargetAudience = N'Người cao tuổi cần hỗ trợ sinh hoạt hoặc luyện tập nhẹ sau tai biến',
        PricingNote = N'Không thay thế khám chữa bệnh hoặc phục hồi chức năng tại cơ sở y tế.',
        EndOfLifeRoomIncluded = 0
    WHERE PackageId = 4;

    UPDATE dbo.ServicePackages SET
        PackageName = N'Chăm sóc tăng cường',
        Description = N'Chăm sóc ban ngày với hỗ trợ sinh hoạt cá nhân nhiều hơn và kế hoạch theo dõi phù hợp từng người.',
        Price = 14000000, PricePerDay = 700000, PriceMonth3Days = 8400000, PriceMonthFullWeek = 14000000,
        Highlights = N'Hỗ trợ ăn uống và di chuyển theo nhu cầu;Theo dõi sức khỏe theo kế hoạch cá nhân;Không gian nghỉ yên tĩnh;Cập nhật tình hình thường xuyên cho gia đình',
        IncludedServices = N'Toàn bộ quyền lợi Gói Cơ bản;Hỗ trợ sinh hoạt cá nhân tăng cường;Theo dõi và ghi chép riêng;Liên hệ gia đình khi có thay đổi đáng chú ý',
        TargetAudience = N'Người cao tuổi cần nhân viên hỗ trợ nhiều hơn trong sinh hoạt ban ngày',
        PricingNote = N'Dịch vụ ban ngày, không thay thế chăm sóc nội trú hoặc điều trị y tế.',
        EndOfLifeRoomIncluded = 0
    WHERE PackageId = 5;
END;

IF OBJECT_ID(N'dbo.__EFMigrationsHistory', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.__EFMigrationsHistory (
        MigrationId nvarchar(150) NOT NULL CONSTRAINT PK___EFMigrationsHistory PRIMARY KEY,
        ProductVersion nvarchar(32) NOT NULL
    );
END;

IF NOT EXISTS (SELECT 1 FROM dbo.__EFMigrationsHistory WHERE MigrationId = '20261204100000_AddCancellationRefundAndAlignDaycarePackages')
    INSERT INTO dbo.__EFMigrationsHistory (MigrationId, ProductVersion)
    VALUES ('20261204100000_AddCancellationRefundAndAlignDaycarePackages', '8.0.0');

COMMIT TRANSACTION;
