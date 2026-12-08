IF OBJECT_ID(N'dbo.ServiceRegistrations', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'AdditionalServicesAmount') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD AdditionalServicesAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_ServiceRegistrations_AdditionalServicesAmount DEFAULT 0;
    IF COL_LENGTH(N'dbo.ServiceRegistrations', N'AdditionalServicesJson') IS NULL
        ALTER TABLE dbo.ServiceRegistrations ADD AdditionalServicesJson NVARCHAR(4000) NULL;
END;
