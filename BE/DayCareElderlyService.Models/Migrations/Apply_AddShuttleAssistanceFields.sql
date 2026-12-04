SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.ShuttleRegistrations', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'dbo.ShuttleRegistrations', N'HasWheelchair') IS NULL
        ALTER TABLE dbo.ShuttleRegistrations ADD HasWheelchair BIT NOT NULL CONSTRAINT DF_ShuttleRegistrations_HasWheelchair DEFAULT (0);
    IF COL_LENGTH(N'dbo.ShuttleRegistrations', N'NeedsBoardingAssistance') IS NULL
        ALTER TABLE dbo.ShuttleRegistrations ADD NeedsBoardingAssistance BIT NOT NULL CONSTRAINT DF_ShuttleRegistrations_NeedsBoardingAssistance DEFAULT (0);
END;

IF OBJECT_ID(N'dbo.__EFMigrationsHistory', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.__EFMigrationsHistory (
        MigrationId nvarchar(150) NOT NULL CONSTRAINT PK___EFMigrationsHistory PRIMARY KEY,
        ProductVersion nvarchar(32) NOT NULL
    );
END;

IF NOT EXISTS (SELECT 1 FROM dbo.__EFMigrationsHistory WHERE MigrationId = '20261204101000_AddShuttleAssistanceFields')
    INSERT INTO dbo.__EFMigrationsHistory (MigrationId, ProductVersion)
    VALUES ('20261204101000_AddShuttleAssistanceFields', '8.0.0');

COMMIT TRANSACTION;
