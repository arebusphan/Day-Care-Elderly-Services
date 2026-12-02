-- Quên mật khẩu: mã 6 số gửi qua email (chỉ lưu bản băm)
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.PasswordResetCodes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PasswordResetCodes (
        ResetId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PasswordResetCodes PRIMARY KEY,
        UserId INT NOT NULL,
        CodeHash NVARCHAR(64) NOT NULL,
        ExpiresAt DATETIME2(0) NOT NULL,
        Attempts INT NOT NULL CONSTRAINT DF_PasswordResetCodes_Attempts DEFAULT 0,
        UsedAt DATETIME2(0) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_PasswordResetCodes_CreatedAt DEFAULT SYSDATETIME(),
        CONSTRAINT FK_PasswordResetCodes_User FOREIGN KEY (UserId) REFERENCES dbo.Users (UserId) ON DELETE CASCADE
    );
    CREATE INDEX IX_PasswordResetCodes_User_Created ON dbo.PasswordResetCodes (UserId, CreatedAt);
END

COMMIT TRANSACTION;
