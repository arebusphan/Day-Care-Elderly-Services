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

COMMIT TRANSACTION;
