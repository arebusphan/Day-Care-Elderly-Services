-- Ghi nhớ đăng nhập: refresh token theo thiết bị (chỉ lưu bản băm)
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.RefreshTokens', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RefreshTokens (
        RefreshTokenId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_RefreshTokens PRIMARY KEY,
        UserId INT NOT NULL,
        TokenHash NVARCHAR(64) NOT NULL,
        PasswordStamp NVARCHAR(64) NOT NULL,
        DeviceName NVARCHAR(120) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_RefreshTokens_CreatedAt DEFAULT SYSUTCDATETIME(),
        ExpiresAt DATETIME2(0) NOT NULL,
        LastUsedAt DATETIME2(0) NULL,
        RevokedAt DATETIME2(0) NULL,
        CONSTRAINT FK_RefreshTokens_User FOREIGN KEY (UserId) REFERENCES dbo.Users (UserId) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX UX_RefreshTokens_TokenHash ON dbo.RefreshTokens (TokenHash);
    CREATE INDEX IX_RefreshTokens_User ON dbo.RefreshTokens (UserId, RevokedAt);
END

COMMIT TRANSACTION;
