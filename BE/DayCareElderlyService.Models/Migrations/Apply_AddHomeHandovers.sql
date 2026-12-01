-- Bàn giao cụ tại nhà khi đi xe đưa đón + gia đình xác nhận (BR-HO-01..05)
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.HomeHandovers', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.HomeHandovers (
        HandoverId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_HomeHandovers PRIMARY KEY,
        ElderlyId INT NOT NULL,
        HandoverDate DATE NOT NULL,
        Direction NVARCHAR(20) NOT NULL,
        HandedAt DATETIME2(0) NOT NULL,
        HandledBy INT NOT NULL,
        Notes NVARCHAR(300) NULL,
        ConfirmStatus NVARCHAR(20) NOT NULL CONSTRAINT DF_HomeHandovers_ConfirmStatus DEFAULT N'Pending',
        ConfirmDeadline DATETIME2(0) NOT NULL,
        ConfirmedAt DATETIME2(0) NULL,
        ConfirmedBy INT NULL,
        DisputeReason NVARCHAR(500) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_HomeHandovers_CreatedAt DEFAULT SYSDATETIME(),
        CONSTRAINT FK_HomeHandovers_Elderly FOREIGN KEY (ElderlyId)
            REFERENCES dbo.ElderlyMembers (ElderlyId) ON DELETE CASCADE,
        CONSTRAINT FK_HomeHandovers_HandledBy FOREIGN KEY (HandledBy) REFERENCES dbo.Users (UserId),
        CONSTRAINT FK_HomeHandovers_ConfirmedBy FOREIGN KEY (ConfirmedBy) REFERENCES dbo.Users (UserId),
        CONSTRAINT CK_HomeHandovers_Direction CHECK (Direction IN (N'Pickup', N'Dropoff')),
        CONSTRAINT CK_HomeHandovers_ConfirmStatus CHECK (ConfirmStatus IN (N'Pending', N'Confirmed', N'AutoConfirmed', N'Disputed'))
    );
    CREATE UNIQUE INDEX UQ_HomeHandovers_Elderly_Date_Direction ON dbo.HomeHandovers (ElderlyId, HandoverDate, Direction);
    CREATE INDEX IX_HomeHandovers_Status_Deadline ON dbo.HomeHandovers (ConfirmStatus, ConfirmDeadline);
END

COMMIT TRANSACTION;
