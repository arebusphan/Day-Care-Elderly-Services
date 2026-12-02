-- Gia đình đăng ký dịch vụ đưa đón (bản gọn, chưa tính phí); quản lý duyệt
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.ShuttleRegistrations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ShuttleRegistrations (
        RegistrationId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ShuttleRegistrations PRIMARY KEY,
        ElderlyId INT NOT NULL,
        RequestedBy INT NOT NULL,
        PickupAddress NVARCHAR(300) NOT NULL,
        Direction NVARCHAR(10) NOT NULL CONSTRAINT DF_ShuttleRegistrations_Direction DEFAULT N'Both',
        Notes NVARCHAR(500) NULL,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_ShuttleRegistrations_Status DEFAULT N'Pending',
        ReviewedBy INT NULL,
        ReviewedAt DATETIME2(0) NULL,
        ReviewNote NVARCHAR(500) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_ShuttleRegistrations_CreatedAt DEFAULT SYSDATETIME(),
        CONSTRAINT FK_ShuttleRegistrations_Elderly FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers (ElderlyId) ON DELETE CASCADE,
        CONSTRAINT FK_ShuttleRegistrations_RequestedBy FOREIGN KEY (RequestedBy) REFERENCES dbo.Users (UserId),
        CONSTRAINT FK_ShuttleRegistrations_ReviewedBy FOREIGN KEY (ReviewedBy) REFERENCES dbo.Users (UserId),
        CONSTRAINT CK_ShuttleRegistrations_Direction CHECK (Direction IN (N'Pickup', N'Dropoff', N'Both')),
        CONSTRAINT CK_ShuttleRegistrations_Status CHECK (Status IN (N'Pending', N'Approved', N'Rejected', N'Cancelled'))
    );
    CREATE INDEX IX_ShuttleRegistrations_Elderly_Status ON dbo.ShuttleRegistrations (ElderlyId, Status);
END

COMMIT TRANSACTION;
