-- Apply_AddSupplySettlement.sql
-- Bổ sung liên kết người cao tuổi và trạng thái thanh toán vật tư tại trung tâm trên bảng SupplyTransactions.
-- Chạy lặp lại an toàn (idempotent).
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.SupplyTransactions', N'ElderlyId') IS NULL
    ALTER TABLE dbo.SupplyTransactions ADD ElderlyId INT NULL;

IF COL_LENGTH(N'dbo.SupplyTransactions', N'PaymentStatus') IS NULL
    ALTER TABLE dbo.SupplyTransactions ADD PaymentStatus NVARCHAR(20) NOT NULL
        CONSTRAINT DF_SupplyTransactions_PaymentStatus DEFAULT N'Pending';

IF COL_LENGTH(N'dbo.SupplyTransactions', N'SettledAt') IS NULL
    ALTER TABLE dbo.SupplyTransactions ADD SettledAt DATETIME2(0) NULL;

IF COL_LENGTH(N'dbo.SupplyTransactions', N'SettledBy') IS NULL
    ALTER TABLE dbo.SupplyTransactions ADD SettledBy INT NULL;

IF COL_LENGTH(N'dbo.SupplyTransactions', N'PaymentMethod') IS NULL
    ALTER TABLE dbo.SupplyTransactions ADD PaymentMethod NVARCHAR(30) NULL;

IF COL_LENGTH(N'dbo.SupplyTransactions', N'PaymentNote') IS NULL
    ALTER TABLE dbo.SupplyTransactions ADD PaymentNote NVARCHAR(500) NULL;

IF OBJECT_ID(N'dbo.FK_SupplyTransactions_ElderlyMembers', N'F') IS NULL
    ALTER TABLE dbo.SupplyTransactions ADD CONSTRAINT FK_SupplyTransactions_ElderlyMembers
        FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers (ElderlyId);

IF OBJECT_ID(N'dbo.FK_SupplyTransactions_SettledBy', N'F') IS NULL
    ALTER TABLE dbo.SupplyTransactions ADD CONSTRAINT FK_SupplyTransactions_SettledBy
        FOREIGN KEY (SettledBy) REFERENCES dbo.Users (UserId);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.SupplyTransactions') AND name = N'IX_SupplyTransactions_Elderly_OccurredAt')
    CREATE INDEX IX_SupplyTransactions_Elderly_OccurredAt
        ON dbo.SupplyTransactions (ElderlyId, OccurredAt DESC);

-- Đồng bộ ElderlyId cho các dòng vật tư sự cố cũ đã tồn tại trước đó
UPDATE t
SET t.ElderlyId = i.ElderlyId
FROM dbo.SupplyTransactions t
INNER JOIN dbo.IncidentReports i ON i.IncidentId = t.IncidentId
WHERE t.ElderlyId IS NULL AND t.IncidentId IS NOT NULL;

COMMIT TRANSACTION;
