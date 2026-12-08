using DayCareElderlyService.Models.Data;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Common;

/// <summary>
/// Đồng bộ idempotent bảng IncidentDefinitions và các cột quyết định y tế / bác sĩ trên IncidentReports
/// cho cả môi trường Development lẫn Production.
/// </summary>
public static class MedicalIncidentSchema
{
    private static bool _ready;
    private static readonly SemaphoreSlim SyncLock = new(1, 1);

    public static async Task EnsureSchemaAndSeedAsync(AppDbContext context)
    {
        if (_ready || !OperationsSchema.IsSqlServerProvider(context)) return;

        await SyncLock.WaitAsync();
        try
        {
            if (_ready) return;

            var sql = @"
                IF OBJECT_ID(N'dbo.StaffProfiles', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.StaffProfiles (
                        UserId INT NOT NULL CONSTRAINT PK_StaffProfiles PRIMARY KEY,
                        Position NVARCHAR(100) NULL,
                        Qualification NVARCHAR(300) NULL,
                        StartDate DATE NULL,
                        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_StaffProfiles_UpdatedAt DEFAULT SYSDATETIME(),
                        CONSTRAINT FK_StaffProfiles_Users FOREIGN KEY (UserId) REFERENCES dbo.Users (UserId) ON DELETE CASCADE
                    );
                END

                IF OBJECT_ID(N'dbo.IncidentDefinitions', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.IncidentDefinitions (
                        DefinitionId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_IncidentDefinitions PRIMARY KEY,
                        Code NVARCHAR(50) NOT NULL,
                        Name NVARCHAR(150) NOT NULL,
                        Category NVARCHAR(80) NOT NULL,
                        DefaultSeverity NVARCHAR(30) NOT NULL CONSTRAINT DF_IncidentDefinitions_Severity DEFAULT N'Medium',
                        Criteria NVARCHAR(1000) NULL,
                        FirstAidGuide NVARCHAR(1000) NULL,
                        RequiresDoctorDecision BIT NOT NULL CONSTRAINT DF_IncidentDefinitions_RequiresDoctor DEFAULT 1,
                        DisplayOrder INT NOT NULL CONSTRAINT DF_IncidentDefinitions_Order DEFAULT 0,
                        IsActive BIT NOT NULL CONSTRAINT DF_IncidentDefinitions_IsActive DEFAULT 1,
                        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_IncidentDefinitions_CreatedAt DEFAULT SYSDATETIME(),
                        CONSTRAINT UQ_IncidentDefinitions_Code UNIQUE (Code)
                    );
                END

                IF OBJECT_ID(N'dbo.IncidentReports', N'U') IS NOT NULL
                BEGIN
                    IF COL_LENGTH('dbo.IncidentReports', 'IncidentDefinitionId') IS NULL
                        ALTER TABLE dbo.IncidentReports ADD IncidentDefinitionId INT NULL;

                    IF COL_LENGTH('dbo.IncidentReports', 'MedicalDecision') IS NULL
                        ALTER TABLE dbo.IncidentReports ADD MedicalDecision NVARCHAR(50) NULL;

                    IF COL_LENGTH('dbo.IncidentReports', 'DecisionBy') IS NULL
                        ALTER TABLE dbo.IncidentReports ADD DecisionBy INT NULL;

                    IF COL_LENGTH('dbo.IncidentReports', 'DecisionNotes') IS NULL
                        ALTER TABLE dbo.IncidentReports ADD DecisionNotes NVARCHAR(1500) NULL;

                    IF COL_LENGTH('dbo.IncidentReports', 'DecisionAt') IS NULL
                        ALTER TABLE dbo.IncidentReports ADD DecisionAt DATETIME2(0) NULL;

                    IF OBJECT_ID(N'dbo.FK_IncidentReports_Definition', N'F') IS NULL
                        ALTER TABLE dbo.IncidentReports ADD CONSTRAINT FK_IncidentReports_Definition
                            FOREIGN KEY (IncidentDefinitionId) REFERENCES dbo.IncidentDefinitions (DefinitionId) ON DELETE SET NULL;

                    IF OBJECT_ID(N'dbo.FK_IncidentReports_DecisionBy', N'F') IS NULL
                        ALTER TABLE dbo.IncidentReports ADD CONSTRAINT FK_IncidentReports_DecisionBy
                            FOREIGN KEY (DecisionBy) REFERENCES dbo.Users (UserId);
                END

                IF NOT EXISTS (SELECT 1 FROM dbo.IncidentDefinitions)
                BEGIN
                    INSERT INTO dbo.IncidentDefinitions (Code, Name, Category, DefaultSeverity, Criteria, FirstAidGuide, RequiresDoctorDecision, DisplayOrder, IsActive)
                    VALUES
                    (N'SKIN_SCRATCH', N'Trầy xước / bầm tím nhẹ ngoài da', N'Chấn thương & Té ngã', N'Low',
                        N'Xước da nông, không chảy máu nhiều, người cao tuổi tỉnh táo, không đau xương khớp.',
                        N'Rửa sạch bằng nước muối sinh lý, sát khuẩn Povidine, dán băng cá nhân hoặc gạc mỏng.',
                        0, 1, 1),
                    (N'MILD_FEVER', N'Sốt nhẹ / cảm lạnh thông thường', N'Chỉ số sinh tồn', N'Low',
                        N'Nhiệt độ 37.5°C - 38.2°C, mệt nhẹ hoặc ho hắt hơi, SpO2 >= 95%, mạch và huyết áp ổn.',
                        N'Cho nghỉ tại phòng thoáng mát, nới lỏng quần áo, uống nước ấm, đo lại thân nhiệt sau 30 phút.',
                        0, 2, 1),
                    (N'MINOR_FALL', N'Té ngã nhẹ không chấn thương đầu', N'Chấn thương & Té ngã', N'Medium',
                        N'Trượt chân ngã nhưng không đập đầu, không biến dạng chi, vẫn tự cử động được, hơi đau phần mềm.',
                        N'Không kéo xốc cụ dậy ngay; kiểm tra phản ứng & vùng đau, chườm lạnh chỗ sưng và báo Điều dưỡng/Bác sĩ đánh giá.',
                        1, 3, 1),
                    (N'DIGESTIVE_UPSET', N'Rối loạn tiêu hóa / buồn nôn', N'Tiêu hóa & Chuyển hóa', N'Medium',
                        N'Đau bụng nhẹ, nôn 1-2 lần hoặc đi ngoài lỏng, chưa có dấu hiệu mất nước nặng hay sốt cao.',
                        N'Tạm ngừng thức ăn đặc, cho uống oresol từng ngụm nhỏ, theo dõi mạch - nhiệt độ và báo Y tế.',
                        1, 4, 1),
                    (N'GLUCOSE_FLUCTUATION', N'Hạ / tăng đường huyết', N'Tiêu hóa & Chuyển hóa', N'Medium',
                        N'Run tay chân, đói lả, vã mồ hôi, đường huyết mao mạch < 3.9 mmol/L hoặc > 13.9 mmol/L.',
                        N'Đo đường huyết mao mạch ngay; nếu hạ đường huyết còn tỉnh cho uống nước đường/sữa ngọt, báo Bác sĩ xử trí.',
                        1, 5, 1),
                    (N'HYPERTENSION_SPIKE', N'Tăng huyết áp cấp', N'Tim mạch & Hô hấp', N'High',
                        N'Huyết áp >= 160/100 mmHg kèm đau đầu, hoa mắt, đỏ mặt hoặc hồi hộp.',
                        N'Cho cụ nằm nghỉ đầu cao 30 độ ở nơi yên tĩnh, đo lại HA sau 10 phút, tuyệt đối không tự cho uống thuốc ngoài y lệnh Bác sĩ.',
                        1, 6, 1),
                    (N'HYPOTENSION_DIZZY', N'Tụt huyết áp / choáng váng nặng', N'Tim mạch & Hô hấp', N'High',
                        N'Huyết áp tâm thu < 90 mmHg hoặc giảm > 20 mmHg, chóng mặt nhiều, da lạnh ẩm.',
                        N'Đặt nằm đầu thấp kê chân cao nhẹ, nới lỏng quần áo, giữ ấm, theo dõi mạch/SpO2 và mời Bác sĩ khám ngay.',
                        1, 7, 1),
                    (N'FALL_INJURY', N'Té ngã nặng / nghi gãy xương - chấn thương đầu', N'Chấn thương & Té ngã', N'High',
                        N'Ngã đập đầu, chảy máu nhiều, đau dữ dội không nhấc được chân tay hoặc biến dạng vùng chấn thương.',
                        N'Giữ nguyên tư thế bất động vùng nghi chấn thương, cầm máu vô trùng, gọi Bác sĩ trung tâm quyết định chuyển viện.',
                        1, 8, 1),
                    (N'ALLERGIC_REACTION', N'Dị ứng thuốc / thức ăn mức độ vừa - nặng', N'Tiêu hóa & Chuyển hóa', N'High',
                        N'Nổi mề đay lan nhanh, phù môi/mắt, ngứa dữ dội hoặc khò khè nhẹ sau ăn/uống thuốc.',
                        N'Ngưng ngay tác nhân nghi ngờ, kiểm tra đường thở - mạch - HA và báo Bác sĩ trung tâm xử trí khẩn.',
                        1, 9, 1),
                    (N'VITALS_ALERT', N'Cảnh báo chỉ số sinh tồn bất thường', N'Chỉ số sinh tồn', N'High',
                        N'Chỉ số HA, nhịp tim, nhiệt độ, đường huyết hoặc SpO2 vượt ngưỡng an toàn khi đo định kỳ.',
                        N'Đo kiểm tra lại sau 5 phút để xác nhận thiết bị chuẩn, đánh giá triệu chứng lâm sàng và báo Bác sĩ.',
                        1, 10, 1),
                    (N'DYSPNEA_SPO2_DROP', N'Khó thở cấp / tụt SpO2 (< 92%)', N'Tim mạch & Hô hấp', N'Critical',
                        N'SpO2 < 92%, thở dốc/co kéo, tím tái môi đầu chi, bứt rứt hoặc lơ mơ.',
                        N'Cho ngồi hoặc nằm nửa ngồi đầu cao, hỗ trợ thở oxy theo y lệnh chuẩn bị sẵn, gọi Bác sĩ và chuẩn bị chuyển viện 115.',
                        1, 11, 1),
                    (N'CHEST_PAIN', N'Đau tức ngực nghi biến cố tim mạch', N'Tim mạch & Hô hấp', N'Critical',
                        N'Đau thắt ngực trái lan lên vai/hàm > 5 phút, vã mồ hôi lạnh, khó thở, tụt/tăng HA kịch phát.',
                        N'Bất động nghỉ tuyệt đối tại chỗ, nới lỏng cổ áo, theo dõi sát sinh hiệu và yêu cầu Bác sĩ kích hoạt chuyển viện khẩn.',
                        1, 12, 1),
                    (N'STROKE', N'Nghi đột quỵ (F.A.S.T: méo miệng, yếu liệt, nói khó)', N'Thần kinh & Ý thức', N'Critical',
                        N'Méo miệng, yếu/liệt một bên tay chân, nói ngọng đột ngột, mất thăng bằng hoặc giảm ý thức.',
                        N'Đặt nằm nghiêng an toàn đầu nâng nhẹ 15-30°, KHÔNG cho ăn/uống bất cứ thứ gì, ghi lại giờ khởi phát và chuyển cấp cứu ngay.',
                        1, 13, 1),
                    (N'UNCONSCIOUS', N'Ngất xỉu / mất ý thức / co giật', N'Thần kinh & Ý thức', N'Critical',
                        N'Gọi hỏi không đáp ứng, mất trương lực đột ngột hoặc co giật toàn thân/cục bộ.',
                        N'Đảm bảo thông thoáng đường thở, nằm nghiêng an toàn, không nhét vật cứng vào miệng, gọi Bác sĩ & 115 khẩn.',
                        1, 14, 1),
                    (N'LOST', N'Đi lạc khỏi khu vực giám sát', N'An ninh & Sinh hoạt', N'Critical',
                        N'Không tìm thấy người cao tuổi tại phòng sinh hoạt, khuôn viên hoặc qua kiểm tra điểm danh đột xuất.',
                        N'Kích hoạt báo động tìm kiếm toàn trung tâm, trích xuất camera/cổng, liên hệ người nhà & Quản lý/Bác sĩ phụ trách.',
                        1, 15, 1);
                END
            ";

            await context.Database.ExecuteSqlRawAsync(sql);
            _ready = true;
        }
        finally
        {
            SyncLock.Release();
        }
    }
}
