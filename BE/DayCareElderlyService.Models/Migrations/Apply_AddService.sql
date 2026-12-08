-- Tạo danh mục AddService và nạp sẵn các dịch vụ bổ sung.
-- Chạy lặp lại an toàn; nội dung danh mục cố định được đồng bộ theo Code.
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.AddService', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AddService (
        AddServiceId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AddService PRIMARY KEY,
        Code NVARCHAR(50) NOT NULL,
        ServiceName NVARCHAR(150) NOT NULL,
        Category NVARCHAR(80) NOT NULL,
        Description NVARCHAR(1000) NOT NULL,
        DetailsJson NVARCHAR(4000) NOT NULL CONSTRAINT DF_AddService_DetailsJson DEFAULT N'[]',
        TargetAudience NVARCHAR(500) NOT NULL,
        PriceNote NVARCHAR(200) NOT NULL,
        DisplayOrder INT NOT NULL CONSTRAINT DF_AddService_DisplayOrder DEFAULT 0,
        IsActive BIT NOT NULL CONSTRAINT DF_AddService_IsActive DEFAULT 1,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_AddService_CreatedAt DEFAULT SYSDATETIME()
    );
END;

-- DB cũ có thể còn cột Details; đồng bộ sang DetailsJson trước khi MERGE.
IF COL_LENGTH(N'dbo.AddService', N'DetailsJson') IS NULL
    ALTER TABLE dbo.AddService ADD DetailsJson NVARCHAR(4000) NULL;

IF COL_LENGTH(N'dbo.AddService', N'DetailsJson') IS NOT NULL AND COL_LENGTH(N'dbo.AddService', N'Details') IS NOT NULL
    EXEC(N'UPDATE dbo.AddService SET DetailsJson = COALESCE(NULLIF(LTRIM(RTRIM(DetailsJson)), N''''), Details, N''[]'') WHERE DetailsJson IS NULL OR LTRIM(RTRIM(DetailsJson)) = N'''';');

IF COL_LENGTH(N'dbo.AddService', N'DetailsJson') IS NOT NULL
    EXEC(N'UPDATE dbo.AddService SET DetailsJson = N''[]'' WHERE DetailsJson IS NULL;');

IF COL_LENGTH(N'dbo.AddService', N'PriceAmount') IS NULL
    ALTER TABLE dbo.AddService ADD PriceAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_AddService_PriceAmount DEFAULT 0;
IF COL_LENGTH(N'dbo.AddService', N'PriceUnit') IS NULL
    ALTER TABLE dbo.AddService ADD PriceUnit NVARCHAR(50) NOT NULL CONSTRAINT DF_AddService_PriceUnit DEFAULT N'mỗi ngày';

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AddService') AND name = N'UQ_AddService_Code')
    CREATE UNIQUE INDEX UQ_AddService_Code ON dbo.AddService (Code);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AddService') AND name = N'IX_AddService_Active_Order')
    CREATE INDEX IX_AddService_Active_Order ON dbo.AddService (IsActive, DisplayOrder);

IF OBJECT_ID(N'dbo.AddServiceRegistrations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AddServiceRegistrations (
        AddServiceRegistrationId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AddServiceRegistrations PRIMARY KEY,
        AddServiceId INT NOT NULL,
        ElderlyId INT NOT NULL,
        FamilyUserId INT NOT NULL,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_AddServiceRegistrations_Status DEFAULT N'Pending',
        RequestNote NVARCHAR(500) NULL,
        CenterNote NVARCHAR(500) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_AddServiceRegistrations_CreatedAt DEFAULT SYSDATETIME(),
        ReviewedAt DATETIME2(0) NULL,
        CONSTRAINT FK_AddServiceRegistrations_AddService FOREIGN KEY (AddServiceId) REFERENCES dbo.AddService (AddServiceId),
        CONSTRAINT FK_AddServiceRegistrations_Elderly FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers (ElderlyId) ON DELETE CASCADE,
        CONSTRAINT FK_AddServiceRegistrations_FamilyUser FOREIGN KEY (FamilyUserId) REFERENCES dbo.Users (UserId),
        CONSTRAINT CK_AddServiceRegistrations_Status CHECK (Status IN (N'Pending', N'Approved', N'Rejected', N'Cancelled', N'Completed'))
    );
    CREATE INDEX IX_AddServiceRegistrations_Family_Created ON dbo.AddServiceRegistrations (FamilyUserId, CreatedAt);
    CREATE INDEX IX_AddServiceRegistrations_Elderly_Status ON dbo.AddServiceRegistrations (ElderlyId, Status);
END;

MERGE dbo.AddService WITH (HOLDLOCK) AS target
USING (VALUES
    (N'DIABETES_CARE', N'Chăm sóc người mắc bệnh tiểu đường', N'Chăm sóc sức khỏe',
     N'Hỗ trợ theo dõi sinh hoạt và sức khỏe hằng ngày theo kế hoạch chăm sóc đã thống nhất với gia đình.',
     N'["Theo dõi và ghi nhận đường huyết theo lịch do bác sĩ hoặc gia đình cung cấp","Hỗ trợ bữa ăn theo chế độ đã thống nhất, ghi nhận lượng ăn","Nhắc thuốc theo đơn và hỗ trợ thuốc do gia đình chuẩn bị","Thông báo gia đình khi có dấu hiệu bất thường theo quy trình của trung tâm"]',
     N'Người cao tuổi mắc tiểu đường cần được hỗ trợ theo dõi trong ngày.', N'Liên hệ trung tâm để xác nhận phạm vi và chi phí.', 1),
    (N'HYPERTENSION_CARE', N'Chăm sóc người cao huyết áp', N'Chăm sóc sức khỏe',
     N'Theo dõi huyết áp và hỗ trợ sinh hoạt phù hợp với hướng dẫn chăm sóc cá nhân.',
     N'["Đo và ghi nhận huyết áp theo lịch hoặc ngưỡng gia đình cung cấp","Nhắc nghỉ ngơi, uống nước và vận động nhẹ theo khả năng","Nhắc thuốc theo đơn, không tự ý thay đổi liều","Báo gia đình khi chỉ số hoặc tình trạng có thay đổi đáng chú ý"]',
     N'Người cao tuổi cần theo dõi huyết áp thường xuyên trong ngày.', N'Liên hệ trung tâm để xác nhận phạm vi và chi phí.', 2),
    (N'HEART_CARE', N'Gói chăm sóc người mắc bệnh tim mạch', N'Chăm sóc sức khỏe',
     N'Gói hỗ trợ theo dõi sức khỏe, nghỉ ngơi và vận động nhẹ theo kế hoạch được gia đình cung cấp.',
     N'["Theo dõi các chỉ số được ghi trong kế hoạch chăm sóc cá nhân","Sắp xếp thời gian nghỉ và vận động nhẹ phù hợp khả năng","Nhắc thuốc theo đơn và lưu ý triệu chứng gia đình cần theo dõi","Cập nhật tình hình cho gia đình, liên hệ khi xuất hiện dấu hiệu cảnh báo"]',
     N'Người cao tuổi mắc bệnh tim mạch cần hỗ trợ và theo dõi trong ngày.', N'Liên hệ trung tâm để xác nhận phạm vi và chi phí.', 3),
    (N'RESPIRATORY_CARE', N'Chăm sóc bệnh hô hấp', N'Chăm sóc sức khỏe',
     N'Hỗ trợ theo dõi hô hấp và thực hiện hướng dẫn chăm sóc đã được gia đình hoặc bác sĩ thống nhất.',
     N'["Ghi nhận tình trạng ho, khó thở hoặc thay đổi hô hấp được gia đình lưu ý","Bố trí nghỉ ngơi và môi trường sinh hoạt thông thoáng","Nhắc thuốc hoặc dụng cụ hô hấp theo đúng hướng dẫn được cung cấp","Báo ngay cho gia đình khi có biểu hiện nặng lên hoặc dấu hiệu bất thường"]',
     N'Người cao tuổi mắc bệnh hô hấp cần được quan sát và hỗ trợ trong ngày.', N'Liên hệ trung tâm để xác nhận phạm vi và chi phí.', 4),
    (N'CHRONIC_CARE', N'Chăm sóc bệnh mạn', N'Chăm sóc sức khỏe',
     N'Hỗ trợ chăm sóc cá nhân hóa cho người có bệnh mạn tính theo thông tin và kế hoạch gia đình cung cấp.',
     N'["Ghi nhận tình trạng sức khỏe và sinh hoạt theo kế hoạch cá nhân","Nhắc thuốc theo đơn và lịch do gia đình cung cấp","Hỗ trợ ăn uống, nghỉ ngơi và vận động phù hợp khả năng","Cập nhật diễn biến trong ngày để gia đình tiện theo dõi"]',
     N'Người cao tuổi có bệnh mạn tính cần hỗ trợ sinh hoạt và theo dõi thường xuyên.', N'Liên hệ trung tâm để xác nhận phạm vi và chi phí.', 5),
    (N'SPECIAL_NUTRITION', N'Gói dinh dưỡng đặc biệt', N'Dinh dưỡng',
     N'Bữa ăn được trao đổi trước để phù hợp tình trạng sức khỏe, khả năng nhai nuốt và nhu cầu dinh dưỡng.',
     N'["Tiếp nhận thông tin dị ứng, món kiêng và chế độ ăn do gia đình cung cấp","Có thể trao đổi lựa chọn thức ăn mềm hoặc cách chế biến phù hợp","Thống nhất khẩu phần và thực đơn trước khi áp dụng","Ghi nhận lượng ăn và phản hồi của người cao tuổi"]',
     N'Người cao tuổi cần điều chỉnh món ăn, kết cấu thức ăn hoặc chế độ ăn riêng.', N'Liên hệ trung tâm để xác nhận thực đơn và chi phí.', 6),
    (N'SHUTTLE', N'Dịch vụ xe đưa đón', N'Đi lại',
     N'Đăng ký đón buổi sáng, trả buổi chiều hoặc cả hai chiều; trung tâm xác nhận tuyến và lịch trước khi duyệt.',
     N'["Đăng ký địa chỉ đón và chiều đưa đón cho từng người thân","Khai báo nhu cầu xe lăn hoặc hỗ trợ lên xuống xe","Theo dõi trạng thái đăng ký và thông tin xác nhận từ trung tâm","Tuyến xe và chi phí được trung tâm xác nhận trước khi áp dụng"]',
     N'Gia đình cần trung tâm hỗ trợ đưa đón người cao tuổi.', N'Tuyến xe và chi phí do trung tâm xác nhận.', 7),
    (N'MEDICATION_DELIVERY', N'Dịch vụ đưa thuốc', N'Hỗ trợ tiện ích',
     N'Hỗ trợ tiếp nhận và chuyển thuốc gia đình chuẩn bị đến trung tâm theo lịch đã thống nhất.',
     N'["Gia đình cung cấp thuốc còn nguyên bao bì và thông tin đơn thuốc","Ghi nhận việc bàn giao thuốc và các lưu ý sử dụng được cung cấp","Nhân viên hỗ trợ nhắc hoặc chuyển thuốc theo hướng dẫn có sẵn","Không kê thuốc, thay thuốc hoặc thay đổi liều sử dụng"]',
     N'Gia đình cần gửi thuốc đến trung tâm cho người thân đang sử dụng dịch vụ.', N'Liên hệ trung tâm để xác nhận cách bàn giao và chi phí.', 8),
    (N'EXTRA_MEAL', N'Dịch vụ phần ăn thêm', N'Dinh dưỡng',
     N'Đăng ký thêm bữa hoặc khẩu phần phụ theo lịch, đồng thời thông báo trước các lưu ý về dị ứng và chế độ ăn.',
     N'["Trao đổi loại bữa hoặc khẩu phần muốn bổ sung","Thông báo dị ứng, món kiêng và khả năng nhai nuốt","Trung tâm xác nhận thời gian phục vụ và chi phí trước khi áp dụng","Ghi nhận lượng ăn và phản hồi để gia đình tiện theo dõi"]',
     N'Gia đình muốn bổ sung bữa ăn hoặc khẩu phần phụ trong ngày.', N'Liên hệ trung tâm để xác nhận thực đơn và chi phí.', 9)
) AS source (Code, ServiceName, Category, Description, DetailsJson, TargetAudience, PriceNote, DisplayOrder)
ON target.Code = source.Code
WHEN MATCHED THEN UPDATE SET
    ServiceName = source.ServiceName,
    Category = source.Category,
    Description = source.Description,
    DetailsJson = source.DetailsJson,
    TargetAudience = source.TargetAudience,
    PriceNote = source.PriceNote,
    DisplayOrder = source.DisplayOrder,
    IsActive = 1
WHEN NOT MATCHED THEN INSERT (Code, ServiceName, Category, Description, DetailsJson, TargetAudience, PriceNote, DisplayOrder, IsActive)
    VALUES (source.Code, source.ServiceName, source.Category, source.Description, source.DetailsJson, source.TargetAudience, source.PriceNote, source.DisplayOrder, 1);

EXEC sys.sp_executesql N'
UPDATE dbo.AddService SET
    PriceAmount = CASE Code
        WHEN N''DIABETES_CARE'' THEN 150000 WHEN N''HYPERTENSION_CARE'' THEN 120000
        WHEN N''HEART_CARE'' THEN 180000 WHEN N''RESPIRATORY_CARE'' THEN 150000
        WHEN N''CHRONIC_CARE'' THEN 120000 WHEN N''SPECIAL_NUTRITION'' THEN 80000
        WHEN N''SHUTTLE'' THEN 50000 WHEN N''MEDICATION_DELIVERY'' THEN 30000
        WHEN N''EXTRA_MEAL'' THEN 45000 ELSE PriceAmount END,
    PriceUnit = CASE WHEN Code = N''SHUTTLE'' THEN N''mỗi lượt''
                     WHEN Code = N''MEDICATION_DELIVERY'' THEN N''mỗi lần''
                     WHEN Code = N''EXTRA_MEAL'' THEN N''mỗi suất''
                     ELSE N''mỗi ngày'' END,
    PriceNote = N''Giá tham khảo; trung tâm xác nhận lịch và phạm vi phục vụ.'';';

COMMIT TRANSACTION;
