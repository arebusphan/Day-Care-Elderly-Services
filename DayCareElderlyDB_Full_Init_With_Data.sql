-- ===================================================================================
-- TRUNG TÂM DƯỠNG LÃO BAN NGÀY (DAY-CARE ELDERLY SERVICE MANAGEMENT PLATFORM)
-- FILE SQL TẠO TOÀN BỘ CƠ SỞ DỮ LIỆU VÀ SEED DỮ LIỆU THỰC TẾ FULL 100%
-- Cơ sở dữ liệu: DayCareElderlyDB
-- Hệ quản trị CSDL: Microsoft SQL Server (2019 / 2022 / Express / LocalDB)
-- ===================================================================================

-- 1. TẠO CƠ SỞ DỮ LIỆU NẾU CHƯA CÓ
IF NOT EXISTS (SELECT 1 FROM sys.databases WHERE name = N'DayCareElderlyDB')
BEGIN
    CREATE DATABASE DayCareElderlyDB COLLATE SQL_Latin1_General_CP1_CI_AS;
    PRINT N'-> Đã tạo database DayCareElderlyDB thành công.';
END
GO

USE DayCareElderlyDB;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

PRINT N'--- Đang chuẩn bị cấu trúc bảng (Schema) ---';

-- 2. XÓA TOÀN BỘ KHÓA NGOẠI CŨ ĐỂ TÁI LẬP SẠCH BẢNG
DECLARE @sqlDropFk NVARCHAR(MAX) = N'';
SELECT @sqlDropFk += N'ALTER TABLE ' + QUOTENAME(OBJECT_SCHEMA_NAME(parent_object_id)) + N'.' + QUOTENAME(OBJECT_NAME(parent_object_id)) + 
                     N' DROP CONSTRAINT ' + QUOTENAME(name) + N';' + CHAR(13)
FROM sys.foreign_keys;
IF @sqlDropFk <> N'' EXEC sp_executesql @sqlDropFk;
GO

-- 3. XÓA TOÀN BỘ CÁC BẢNG CŨ (NẾU ĐÃ TỒN TẠI)
DECLARE @sqlDropTables NVARCHAR(MAX) = N'';
SELECT @sqlDropTables += N'DROP TABLE ' + QUOTENAME(TABLE_SCHEMA) + N'.' + QUOTENAME(TABLE_NAME) + N';' + CHAR(13)
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME <> '__EFMigrationsHistory';
IF @sqlDropTables <> N'' EXEC sp_executesql @sqlDropTables;
GO

-- ===================================================================================
-- 4. TẠO CÁC BẢNG HỆ THỐNG
-- ===================================================================================

-- Danh mục dịch vụ bổ sung cố định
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
CREATE UNIQUE INDEX UQ_AddService_Code ON dbo.AddService (Code);
CREATE INDEX IX_AddService_Active_Order ON dbo.AddService (IsActive, DisplayOrder);

-- 4.1 Bảng Roles
CREATE TABLE dbo.Roles (
    RoleId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Roles PRIMARY KEY,
    RoleName NVARCHAR(50) NOT NULL CONSTRAINT UQ_Roles_RoleName UNIQUE,
    Description NVARCHAR(255) NULL
);

-- 4.2 Bảng Users
CREATE TABLE dbo.Users (
    UserId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Users PRIMARY KEY,
    Email NVARCHAR(100) NOT NULL CONSTRAINT UQ_Users_Email UNIQUE,
    PasswordHash NVARCHAR(255) NOT NULL,
    FullName NVARCHAR(100) NOT NULL,
    PhoneNumber NVARCHAR(20) NULL,
    IsActive BIT NOT NULL CONSTRAINT DF_Users_IsActive DEFAULT 1,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT SYSDATETIME(),
    UpdatedAt DATETIME2(0) NULL
);

-- 4.3 Bảng UserRoles
CREATE TABLE dbo.UserRoles (
    UserId INT NOT NULL,
    RoleId INT NOT NULL,
    CONSTRAINT PK_UserRoles PRIMARY KEY (UserId, RoleId),
    CONSTRAINT FK_UserRoles_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
    CONSTRAINT FK_UserRoles_Roles FOREIGN KEY (RoleId) REFERENCES dbo.Roles(RoleId) ON DELETE CASCADE
);

-- 4.4 Bảng Centers (Trung tâm)
CREATE TABLE dbo.Centers (
    CenterId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Centers PRIMARY KEY,
    CenterName NVARCHAR(150) NOT NULL,
    Address NVARCHAR(255) NULL,
    PhoneNumber NVARCHAR(20) NULL,
    Email NVARCHAR(100) NULL,
    IsActive BIT NOT NULL CONSTRAINT DF_Centers_IsActive DEFAULT 1,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_Centers_CreatedAt DEFAULT SYSDATETIME()
);

-- 4.5 Bảng FamilyMembers (Thân nhân người cao tuổi)
CREATE TABLE dbo.FamilyMembers (
    FamilyMemberId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_FamilyMembers PRIMARY KEY,
    UserId INT NOT NULL CONSTRAINT UQ_FamilyMembers_UserId UNIQUE,
    Address NVARCHAR(255) NULL,
    EmergencyContact NVARCHAR(100) NULL,
    RelationshipToElderly NVARCHAR(50) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_FamilyMembers_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_FamilyMembers_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(UserId) ON DELETE CASCADE
);

-- 4.6 Bảng ElderlyMembers (Hồ sơ người cao tuổi)
CREATE TABLE dbo.ElderlyMembers (
    ElderlyId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ElderlyMembers PRIMARY KEY,
    CenterId INT NOT NULL,
    FullName NVARCHAR(100) NOT NULL,
    DateOfBirth DATE NULL,
    Gender NVARCHAR(10) NULL,
    Address NVARCHAR(255) NULL,
    EmergencyContactName NVARCHAR(100) NULL,
    EmergencyContactPhone NVARCHAR(20) NULL,
    Allergies NVARCHAR(1000) NULL,
    MedicalHistory NVARCHAR(1000) NULL,
    MedicalNotes NVARCHAR(1000) NULL,
    MobilityStatus NVARCHAR(50) NOT NULL CONSTRAINT DF_ElderlyMembers_MobilityStatus DEFAULT 'Normal',
    ChronicConditions NVARCHAR(255) NULL,
    CareNotes NVARCHAR(1000) NULL,
    EmergencyNotes NVARCHAR(1000) NULL,
    IsActive BIT NOT NULL CONSTRAINT DF_ElderlyMembers_IsActive DEFAULT 1,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_ElderlyMembers_CreatedAt DEFAULT SYSDATETIME(),
    UpdatedAt DATETIME2(0) NULL,
    CONSTRAINT FK_ElderlyMembers_Centers FOREIGN KEY (CenterId) REFERENCES dbo.Centers(CenterId)
);

-- 4.7 Bảng ElderlyFamilyRelationships (Mối quan hệ thân nhân - người cao tuổi)
CREATE TABLE dbo.ElderlyFamilyRelationships (
    RelationshipId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ElderlyFamilyRelationships PRIMARY KEY,
    ElderlyId INT NOT NULL,
    FamilyMemberId INT NOT NULL,
    Relationship NVARCHAR(50) NOT NULL,
    IsPrimaryContact BIT NOT NULL CONSTRAINT DF_ElderlyFamilyRelationships_IsPrimary DEFAULT 0,
    CanViewCareLogs BIT NOT NULL CONSTRAINT DF_ElderlyFamilyRelationships_CanViewCareLogs DEFAULT 1,
    CanReceiveNotifications BIT NOT NULL CONSTRAINT DF_ElderlyFamilyRelationships_CanReceiveNotifications DEFAULT 1,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_ElderlyFamilyRelationships_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_ElderlyFamilyRelationships_Elderly FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers(ElderlyId) ON DELETE CASCADE,
    CONSTRAINT FK_ElderlyFamilyRelationships_Family FOREIGN KEY (FamilyMemberId) REFERENCES dbo.FamilyMembers(FamilyMemberId) ON DELETE CASCADE,
    CONSTRAINT UQ_ElderlyFamilyRelationships UNIQUE (ElderlyId, FamilyMemberId)
);

-- 4.8 Bảng AuthorizedPickupPersons (Người được ủy quyền đón cụ lúc tan ca - BR-30)
CREATE TABLE dbo.AuthorizedPickupPersons (
    PickupPersonId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AuthorizedPickupPersons PRIMARY KEY,
    ElderlyId INT NOT NULL,
    FullName NVARCHAR(150) NOT NULL,
    Relationship NVARCHAR(50) NULL,
    PhoneNumber NVARCHAR(20) NOT NULL,
    IdCardLast4 NVARCHAR(4) NOT NULL,
    IsActive BIT NOT NULL CONSTRAINT DF_AuthorizedPickupPersons_IsActive DEFAULT 1,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_AuthorizedPickupPersons_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_AuthorizedPickupPersons_Elderly FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers(ElderlyId) ON DELETE CASCADE
);

-- 4.9 Bảng ServicePackages (5 Gói dịch vụ chính thức)
CREATE TABLE dbo.ServicePackages (
    PackageId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ServicePackages PRIMARY KEY,
    CenterId INT NOT NULL,
    PackageName NVARCHAR(100) NOT NULL,
    Description NVARCHAR(1000) NULL,
    Price DECIMAL(18,2) NOT NULL CONSTRAINT DF_ServicePackages_Price DEFAULT 0,
    BillingPeriod NVARCHAR(20) NOT NULL CONSTRAINT DF_ServicePackages_BillingPeriod DEFAULT 'Monthly',
    PricePerDay DECIMAL(18,2) NOT NULL CONSTRAINT DF_ServicePackages_PricePerDay DEFAULT 0,
    PriceMonth3Days DECIMAL(18,2) NOT NULL CONSTRAINT DF_ServicePackages_PriceMonth3Days DEFAULT 0,
    PriceMonthFullWeek DECIMAL(18,2) NOT NULL CONSTRAINT DF_ServicePackages_PriceMonthFullWeek DEFAULT 0,
    Highlights NVARCHAR(2000) NULL,
    IncludedServices NVARCHAR(2000) NULL,
    TargetAudience NVARCHAR(500) NULL,
    PricingNote NVARCHAR(500) NULL,
    TotalSlots INT NOT NULL CONSTRAINT DF_ServicePackages_TotalSlots DEFAULT 20,
    EndOfLifeRoomIncluded BIT NOT NULL CONSTRAINT DF_ServicePackages_EndOfLife DEFAULT 0,
    IsActive BIT NOT NULL CONSTRAINT DF_ServicePackages_IsActive DEFAULT 1,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_ServicePackages_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_ServicePackages_Centers FOREIGN KEY (CenterId) REFERENCES dbo.Centers(CenterId)
);

-- 4.10 Bảng ServiceRegistrations (Hợp đồng / Đăng ký gói)
CREATE TABLE dbo.ServiceRegistrations (
    RegistrationId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ServiceRegistrations PRIMARY KEY,
    CenterId INT NOT NULL,
    ElderlyId INT NOT NULL,
    PackageId INT NOT NULL,
    FamilyMemberId INT NULL,
    StartDate DATE NOT NULL,
    EndDate DATE NULL,
    Status NVARCHAR(30) NOT NULL CONSTRAINT DF_ServiceRegistrations_Status DEFAULT 'Pending',
    RegistrationCode NVARCHAR(50) NULL,
    RegistrationType NVARCHAR(30) NOT NULL CONSTRAINT DF_ServiceRegistrations_Type DEFAULT 'monthly',
    MonthlyPattern NVARCHAR(30) NULL,
    RoomType NVARCHAR(30) NOT NULL CONSTRAINT DF_ServiceRegistrations_RoomType DEFAULT 'large',
    TotalDays INT NOT NULL CONSTRAINT DF_ServiceRegistrations_TotalDays DEFAULT 1,
    SupportSurcharge DECIMAL(18,2) NOT NULL CONSTRAINT DF_ServiceRegistrations_SupportSurcharge DEFAULT 0,
    RoomSurcharge DECIMAL(18,2) NOT NULL CONSTRAINT DF_ServiceRegistrations_RoomSurcharge DEFAULT 0,
    TotalAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_ServiceRegistrations_TotalAmount DEFAULT 0,
    SelectedDatesJson NVARCHAR(4000) NULL,
    CancellationPolicyAcceptedAt DATETIME2(0) NULL,
    CancellationRequestedAt DATETIME2(0) NULL,
    CancellationReason NVARCHAR(500) NULL,
    CancellationFeeAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_ServiceRegistrations_CancellationFeeAmount DEFAULT 0,
    RefundAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_ServiceRegistrations_RefundAmount DEFAULT 0,
    RefundStatus NVARCHAR(30) NOT NULL CONSTRAINT DF_ServiceRegistrations_RefundStatus DEFAULT N'None',
    RefundCompletedAt DATETIME2(0) NULL,
    RefundTransferReference NVARCHAR(100) NULL,
    RefundBankName NVARCHAR(120) NULL,
    RefundAccountName NVARCHAR(120) NULL,
    RefundAccountNumber NVARCHAR(34) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_ServiceRegistrations_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_ServiceRegistrations_Centers FOREIGN KEY (CenterId) REFERENCES dbo.Centers(CenterId),
    CONSTRAINT FK_ServiceRegistrations_Elderly FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers(ElderlyId),
    CONSTRAINT FK_ServiceRegistrations_Packages FOREIGN KEY (PackageId) REFERENCES dbo.ServicePackages(PackageId),
    CONSTRAINT FK_ServiceRegistrations_FamilyMembers FOREIGN KEY (FamilyMemberId) REFERENCES dbo.FamilyMembers(FamilyMemberId)
);

-- 4.11 Bảng Invoices (Hóa đơn dịch vụ)
CREATE TABLE dbo.Invoices (
    InvoiceId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Invoices PRIMARY KEY,
    RegistrationId INT NOT NULL,
    InvoiceNo NVARCHAR(50) NOT NULL,
    InvoiceVatNo NVARCHAR(50) NULL,
    TotalAmount DECIMAL(18,2) NOT NULL,
    Status NVARCHAR(30) NOT NULL CONSTRAINT DF_Invoices_Status DEFAULT N'Pending',
    IssuedAt DATETIME2(0) NOT NULL CONSTRAINT DF_Invoices_IssuedAt DEFAULT SYSDATETIME(),
    DueAt DATETIME2(0) NULL,
    CONSTRAINT FK_Invoices_ServiceRegistrations FOREIGN KEY (RegistrationId) REFERENCES dbo.ServiceRegistrations(RegistrationId)
);

-- 4.12 Bảng Payments (Thanh toán giao dịch)
CREATE TABLE dbo.Payments (
    PaymentId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Payments PRIMARY KEY,
    RegistrationId INT NOT NULL,
    InvoiceId INT NULL,
    Amount DECIMAL(18,2) NOT NULL,
    PaymentDate DATETIME2(0) NOT NULL CONSTRAINT DF_Payments_PaymentDate DEFAULT SYSDATETIME(),
    PaymentMethod NVARCHAR(100) NOT NULL,
    Status NVARCHAR(30) NOT NULL CONSTRAINT DF_Payments_Status DEFAULT 'Completed',
    TransactionReference NVARCHAR(100) NULL,
    InvoiceNo NVARCHAR(50) NULL,
    InvoiceVatNo NVARCHAR(50) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_Payments_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_Payments_ServiceRegistrations FOREIGN KEY (RegistrationId) REFERENCES dbo.ServiceRegistrations(RegistrationId) ON DELETE CASCADE,
    CONSTRAINT FK_Payments_Invoices FOREIGN KEY (InvoiceId) REFERENCES dbo.Invoices(InvoiceId)
);

-- 4.13 Bảng MedicalSupplies (Danh mục vật tư y tế sơ cứu - WF-05 / F-14)
CREATE TABLE dbo.MedicalSupplies (
    SupplyId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedicalSupplies PRIMARY KEY,
    SupplyName NVARCHAR(100) NOT NULL,
    Unit NVARCHAR(20) NOT NULL,
    MinimumStock DECIMAL(18,2) NOT NULL CONSTRAINT DF_MedicalSupplies_MinimumStock DEFAULT 0,
    QuantityInStock DECIMAL(18,2) NOT NULL CONSTRAINT DF_MedicalSupplies_QuantityInStock DEFAULT 0,
    UnitPrice DECIMAL(18,2) NOT NULL CONSTRAINT DF_MedicalSupplies_UnitPrice DEFAULT 0,
    ExpiryDate DATE NULL,
    IsActive BIT NOT NULL CONSTRAINT DF_MedicalSupplies_IsActive DEFAULT 1,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_MedicalSupplies_CreatedAt DEFAULT SYSDATETIME()
);

-- 4.13b Bảng IncidentDefinitions (Danh mục sự cố chuẩn kèm mức độ & hướng dẫn xử trí)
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

-- 4.14 Bảng IncidentReports (Báo cáo & Xử lý sự cố y tế - WF-05 / F-13)
CREATE TABLE dbo.IncidentReports (
    IncidentId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_IncidentReports PRIMARY KEY,
    ElderlyId INT NOT NULL,
    ReportedBy INT NOT NULL,
    HandledBy INT NULL,
    IncidentDefinitionId INT NULL,
    IncidentType NVARCHAR(100) NOT NULL,
    Severity NVARCHAR(30) NOT NULL,
    Description NVARCHAR(2000) NOT NULL,
    HandlingActions NVARCHAR(2000) NULL,
    HospitalName NVARCHAR(200) NULL,
    HospitalTransferAt DATETIME2(0) NULL,
    HospitalEscort NVARCHAR(200) NULL,
    PhotoUrls NVARCHAR(MAX) NULL,
    SupplyChargeAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_IncidentReports_SupplyChargeAmount DEFAULT 0,
    IsSupplyConfirmed BIT NOT NULL CONSTRAINT DF_IncidentReports_IsSupplyConfirmed DEFAULT 0,
    OccurredAt DATETIME2(0) NOT NULL,
    ReportedAt DATETIME2(0) NOT NULL CONSTRAINT DF_IncidentReports_ReportedAt DEFAULT SYSDATETIME(),
    Status NVARCHAR(30) NOT NULL CONSTRAINT DF_IncidentReports_Status DEFAULT 'Open',
    ResolutionNotes NVARCHAR(2000) NULL,
    ResolvedAt DATETIME2(0) NULL,
    MedicalDecision NVARCHAR(50) NULL,
    DecisionBy INT NULL,
    DecisionNotes NVARCHAR(1500) NULL,
    DecisionAt DATETIME2(0) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_IncidentReports_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_IncidentReports_Elderly FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers(ElderlyId),
    CONSTRAINT FK_IncidentReports_Users FOREIGN KEY (ReportedBy) REFERENCES dbo.Users(UserId),
    CONSTRAINT FK_IncidentReports_HandledBy FOREIGN KEY (HandledBy) REFERENCES dbo.Users(UserId),
    CONSTRAINT FK_IncidentReports_Definition FOREIGN KEY (IncidentDefinitionId) REFERENCES dbo.IncidentDefinitions(DefinitionId) ON DELETE SET NULL,
    CONSTRAINT FK_IncidentReports_DecisionBy FOREIGN KEY (DecisionBy) REFERENCES dbo.Users(UserId)
);

-- 4.15 Bảng SupplyTransactions (Sổ cái bất biến ghi nhận biến động vật tư - D2 / F-14)
CREATE TABLE dbo.SupplyTransactions (
    SupplyTransactionId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SupplyTransactions PRIMARY KEY,
    SupplyId INT NOT NULL,
    IncidentId INT NULL,
    TransactionType NVARCHAR(30) NOT NULL, -- IN / OUT / INCIDENT
    Quantity DECIMAL(18,2) NOT NULL,
    UnitPrice DECIMAL(18,2) NULL,
    OccurredAt DATETIME2(0) NOT NULL CONSTRAINT DF_SupplyTransactions_OccurredAt DEFAULT SYSDATETIME(),
    RecordedBy INT NOT NULL,
    Notes NVARCHAR(500) NULL,
    CONSTRAINT FK_SupplyTransactions_Supplies FOREIGN KEY (SupplyId) REFERENCES dbo.MedicalSupplies(SupplyId),
    CONSTRAINT FK_SupplyTransactions_Incidents FOREIGN KEY (IncidentId) REFERENCES dbo.IncidentReports(IncidentId),
    CONSTRAINT FK_SupplyTransactions_Users FOREIGN KEY (RecordedBy) REFERENCES dbo.Users(UserId)
);

-- 4.16 Bảng AttendanceRecords (Điểm danh hàng ngày)
CREATE TABLE dbo.AttendanceRecords (
    AttendanceId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AttendanceRecords PRIMARY KEY,
    ElderlyId INT NOT NULL,
    RegistrationId INT NULL,
    AttendanceDate DATE NOT NULL,
    Status NVARCHAR(30) NOT NULL CONSTRAINT DF_AttendanceRecords_Status DEFAULT 'Present',
    CheckInTime TIME(0) NULL,
    CheckOutTime TIME(0) NULL,
    CheckedInBy INT NULL,
    CheckedOutBy INT NULL,
    PickupPersonId INT NULL,
    Notes NVARCHAR(500) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_AttendanceRecords_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_AttendanceRecords_Elderly FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers(ElderlyId),
    CONSTRAINT FK_AttendanceRecords_Registrations FOREIGN KEY (RegistrationId) REFERENCES dbo.ServiceRegistrations(RegistrationId),
    CONSTRAINT FK_AttendanceRecords_CheckedIn FOREIGN KEY (CheckedInBy) REFERENCES dbo.Users(UserId),
    CONSTRAINT FK_AttendanceRecords_CheckedOut FOREIGN KEY (CheckedOutBy) REFERENCES dbo.Users(UserId),
    CONSTRAINT FK_AttendanceRecords_PickupPerson FOREIGN KEY (PickupPersonId) REFERENCES dbo.AuthorizedPickupPersons(PickupPersonId)
);

-- 4.17 Bảng CareLogs (Nhật ký chăm sóc hàng ngày)
CREATE TABLE dbo.CareLogs (
    CareLogId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CareLogs PRIMARY KEY,
    ElderlyId INT NOT NULL,
    StaffId INT NOT NULL,
    CareDate DATE NOT NULL,
    CareType NVARCHAR(50) NOT NULL, -- MEAL, VITALS, ACTIVITY, NAP, NOTE, HYGIENE, MOOD
    Description NVARCHAR(1000) NULL,
    Notes NVARCHAR(500) NULL,
    Data NVARCHAR(MAX) NULL,
    IsInternal BIT NOT NULL CONSTRAINT DF_CareLogs_IsInternal DEFAULT 0,
    BloodPressure NVARCHAR(50) NULL,
    BloodGlucose DECIMAL(5,2) NULL,
    HeartRate INT NULL,
    Temperature DECIMAL(4,1) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_CareLogs_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_CareLogs_Elderly FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers(ElderlyId),
    CONSTRAINT FK_CareLogs_Users FOREIGN KEY (StaffId) REFERENCES dbo.Users(UserId)
);

-- 4.18 Bảng CareLogPhotos
CREATE TABLE dbo.CareLogPhotos (
    CareLogPhotoId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CareLogPhotos PRIMARY KEY,
    CareLogId INT NOT NULL,
    FileUrl NVARCHAR(1000) NOT NULL,
    UploadedAt DATETIME2(0) NOT NULL CONSTRAINT DF_CareLogPhotos_UploadedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_CareLogPhotos_CareLogs FOREIGN KEY (CareLogId) REFERENCES dbo.CareLogs(CareLogId) ON DELETE CASCADE
);

-- 4.19 Bảng DailySchedulePlans (Kế hoạch vận hành ngày)
CREATE TABLE dbo.DailySchedulePlans (
    PlanId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailySchedulePlans PRIMARY KEY,
    CenterId INT NOT NULL,
    PlanDate DATE NOT NULL,
    Status NVARCHAR(30) NOT NULL CONSTRAINT DF_DailySchedulePlans_Status DEFAULT 'Draft',
    ConfirmedAt DATETIME2(0) NULL,
    ConfirmedBy INT NULL,
    TotalStaff INT NOT NULL CONSTRAINT DF_DailySchedulePlans_TotalStaff DEFAULT 0,
    TotalElderly INT NOT NULL CONSTRAINT DF_DailySchedulePlans_TotalElderly DEFAULT 0,
    Notes NVARCHAR(1000) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_DailySchedulePlans_CreatedAt DEFAULT SYSDATETIME(),
    UpdatedAt DATETIME2(0) NULL,
    CONSTRAINT FK_DailySchedulePlans_Centers FOREIGN KEY (CenterId) REFERENCES dbo.Centers(CenterId),
    CONSTRAINT FK_DailySchedulePlans_Users FOREIGN KEY (ConfirmedBy) REFERENCES dbo.Users(UserId),
    CONSTRAINT UQ_DailySchedulePlans_Center_Date UNIQUE (CenterId, PlanDate)
);

-- 4.20 Bảng StaffCareAssignments
CREATE TABLE dbo.StaffCareAssignments (
    AssignmentId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_StaffCareAssignments PRIMARY KEY,
    PlanId INT NOT NULL,
    StaffId INT NOT NULL,
    ElderlyId INT NOT NULL,
    Notes NVARCHAR(500) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_StaffCareAssignments_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_StaffCareAssignments_Plans FOREIGN KEY (PlanId) REFERENCES dbo.DailySchedulePlans(PlanId) ON DELETE CASCADE,
    CONSTRAINT FK_StaffCareAssignments_Users FOREIGN KEY (StaffId) REFERENCES dbo.Users(UserId),
    CONSTRAINT FK_StaffCareAssignments_Elderly FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers(ElderlyId),
    CONSTRAINT UQ_StaffCareAssignments_Plan_Elderly UNIQUE (PlanId, ElderlyId)
);

-- 4.21 Bảng StaffSchedules (Lịch trực của nhân viên)
CREATE TABLE dbo.StaffSchedules (
    ScheduleId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_StaffSchedules PRIMARY KEY,
    StaffId INT NOT NULL,
    WorkDate DATE NOT NULL,
    IsWorking BIT NOT NULL CONSTRAINT DF_StaffSchedules_IsWorking DEFAULT 1,
    Note NVARCHAR(500) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_StaffSchedules_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_StaffSchedules_Users FOREIGN KEY (StaffId) REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
    CONSTRAINT UQ_StaffSchedules_Staff_Date UNIQUE (StaffId, WorkDate)
);

-- 4.22 Bảng StaffProfiles
CREATE TABLE dbo.StaffProfiles (
    UserId INT NOT NULL CONSTRAINT PK_StaffProfiles PRIMARY KEY,
    Position NVARCHAR(100) NULL,
    Qualification NVARCHAR(300) NULL,
    StartDate DATE NULL,
    UpdatedAt DATETIME2(0) NULL,
    CONSTRAINT FK_StaffProfiles_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(UserId) ON DELETE CASCADE
);

-- 4.23 Bảng StaffRequests (Đơn nghỉ / đổi ca)
CREATE TABLE dbo.StaffRequests (
    RequestId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_StaffRequests PRIMARY KEY,
    StaffId INT NOT NULL,
    RequestType NVARCHAR(20) NOT NULL,
    RequestDate DATE NOT NULL,
    SwapWithStaffId INT NULL,
    Reason NVARCHAR(500) NULL,
    Status NVARCHAR(20) NOT NULL CONSTRAINT DF_StaffRequests_Status DEFAULT N'Pending',
    ReviewedBy INT NULL,
    ReviewedAt DATETIME2(0) NULL,
    ReviewNote NVARCHAR(500) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_StaffRequests_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_StaffRequests_Staff FOREIGN KEY (StaffId) REFERENCES dbo.Users(UserId),
    CONSTRAINT FK_StaffRequests_SwapStaff FOREIGN KEY (SwapWithStaffId) REFERENCES dbo.Users(UserId),
    CONSTRAINT FK_StaffRequests_Reviewer FOREIGN KEY (ReviewedBy) REFERENCES dbo.Users(UserId)
);

-- 4.24 Bảng AbsenceReports (Báo vắng người cao tuổi)
CREATE TABLE dbo.AbsenceReports (
    AbsenceId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AbsenceReports PRIMARY KEY,
    ElderlyId INT NOT NULL,
    AbsenceDate DATE NOT NULL,
    Reason NVARCHAR(500) NULL,
    ReportedBy INT NOT NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_AbsenceReports_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_AbsenceReports_Elderly FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers(ElderlyId) ON DELETE CASCADE,
    CONSTRAINT FK_AbsenceReports_Users FOREIGN KEY (ReportedBy) REFERENCES dbo.Users(UserId),
    CONSTRAINT UQ_AbsenceReports_ElderlyDate UNIQUE (ElderlyId, AbsenceDate)
);

-- 4.25 Bảng MedicationPlans (Kế hoạch dùng thuốc)
CREATE TABLE dbo.MedicationPlans (
    MedicationPlanId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedicationPlans PRIMARY KEY,
    ElderlyId INT NOT NULL,
    MedicationName NVARCHAR(100) NOT NULL,
    Dosage NVARCHAR(50) NOT NULL,
    Frequency NVARCHAR(50) NOT NULL,
    StartDate DATE NOT NULL,
    EndDate DATE NULL,
    Instructions NVARCHAR(500) NULL,
    IsActive BIT NOT NULL CONSTRAINT DF_MedicationPlans_IsActive DEFAULT 1,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_MedicationPlans_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_MedicationPlans_Elderly FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers(ElderlyId)
);

-- 4.26 Bảng MedicationRecords (Lịch sử uống thuốc thực tế)
CREATE TABLE dbo.MedicationRecords (
    MedicationRecordId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedicationRecords PRIMARY KEY,
    MedicationPlanId INT NOT NULL,
    AdministeredDate DATE NOT NULL,
    AdministeredTime TIME(0) NOT NULL,
    Status NVARCHAR(30) NOT NULL CONSTRAINT DF_MedicationRecords_Status DEFAULT 'Scheduled',
    StaffId INT NULL,
    Notes NVARCHAR(500) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_MedicationRecords_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_MedicationRecords_Plans FOREIGN KEY (MedicationPlanId) REFERENCES dbo.MedicationPlans(MedicationPlanId),
    CONSTRAINT FK_MedicationRecords_Users FOREIGN KEY (StaffId) REFERENCES dbo.Users(UserId)
);

-- 4.27 Bảng Notifications (Thông báo)
CREATE TABLE dbo.Notifications (
    NotificationId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Notifications PRIMARY KEY,
    UserId INT NOT NULL,
    Title NVARCHAR(150) NOT NULL,
    Message NVARCHAR(1000) NOT NULL,
    NotificationType NVARCHAR(50) NOT NULL CONSTRAINT DF_Notifications_Type DEFAULT 'General',
    RelatedEntityType NVARCHAR(50) NULL,
    RelatedEntityId INT NULL,
    IsRead BIT NOT NULL CONSTRAINT DF_Notifications_IsRead DEFAULT 0,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_Notifications_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_Notifications_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(UserId) ON DELETE CASCADE
);

-- 4.28 Bảng AuditLogs (Nhật ký kiểm toán hệ thống)
CREATE TABLE dbo.AuditLogs (
    AuditLogId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AuditLogs PRIMARY KEY,
    ActorUserId INT NULL,
    Action NVARCHAR(100) NOT NULL,
    EntityName NVARCHAR(100) NOT NULL,
    EntityId NVARCHAR(100) NULL,
    Details NVARCHAR(MAX) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_AuditLogs_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_AuditLogs_Users FOREIGN KEY (ActorUserId) REFERENCES dbo.Users(UserId) ON DELETE SET NULL
);

-- 4.29 Bảng PasswordResetCodes (Mã OTP quên mật khẩu qua Gmail/Email)
CREATE TABLE dbo.PasswordResetCodes (
    ResetId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PasswordResetCodes PRIMARY KEY,
    UserId INT NOT NULL,
    CodeHash NVARCHAR(64) NOT NULL,
    ExpiresAt DATETIME2(0) NOT NULL,
    Attempts INT NOT NULL CONSTRAINT DF_PasswordResetCodes_Attempts DEFAULT 0,
    UsedAt DATETIME2(0) NULL,
    CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_PasswordResetCodes_CreatedAt DEFAULT SYSDATETIME(),
    CONSTRAINT FK_PasswordResetCodes_User FOREIGN KEY (UserId) REFERENCES dbo.Users(UserId) ON DELETE CASCADE
);
CREATE INDEX IX_PasswordResetCodes_User_Created ON dbo.PasswordResetCodes (UserId, CreatedAt);
GO

PRINT N'-> Đã hoàn thành cấu trúc bảng.';

-- ===================================================================================
-- Bảng lưu yêu cầu dịch vụ bổ sung gắn với người thân của gia đình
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

-- 5. CHÈN DỮ LIỆU MẪU FULL THỰC TẾ (SEED DATA)
-- ===================================================================================
PRINT N'--- Bắt đầu chèn dữ liệu thực tế ---';

-- 5.1 SEED ROLES
SET IDENTITY_INSERT dbo.Roles ON;
INSERT INTO dbo.Roles (RoleId, RoleName, Description) VALUES
(1, N'Admin',        N'Quản trị viên toàn quyền hệ thống'),
(2, N'Center',       N'Quản lý trung tâm dưỡng lão'),
(3, N'Staff',        N'Nhân viên chăm sóc và điều dưỡng'),
(4, N'FamilyMember', N'Thành viên gia đình của người cao tuổi');
SET IDENTITY_INSERT dbo.Roles OFF;
PRINT N'-> Đã seed 4 Vai trò (Roles).';

-- 5.2 SEED USERS (Mật khẩu mặc định: 123456 hoặc Admin@123456)
-- Hash PBKDF2 chuẩn cho password '123456':
-- PBKDF2$100000$AEtmuxvxxLbtaAyi3gCI/g==$k5VJKi8W5iYEM7415QUxWNRu8esj4HV7YY9FInP+ZUg=
-- Fallback SHA256 cho '123456': 8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92
DECLARE @pwdHash123456 NVARCHAR(255) = N'PBKDF2$100000$AEtmuxvxxLbtaAyi3gCI/g==$k5VJKi8W5iYEM7415QUxWNRu8esj4HV7YY9FInP+ZUg=';
DECLARE @pwdHashAdmin NVARCHAR(255) = N'PBKDF2$100000$GdiKtRUCKhktycnotq39Lg==$hmW1vPVuOeNnH5+kO8nOgYie7vgrxySiPICmZwYy5tQ=';

SET IDENTITY_INSERT dbo.Users ON;
INSERT INTO dbo.Users (UserId, Email, PasswordHash, FullName, PhoneNumber, IsActive, CreatedAt) VALUES
(1, N'admin@daycare.com',       @pwdHash123456, N'Hệ Thống Quản Trị Viên', N'0901234567', 1, GETUTCDATE()),
(2, N'center_test@daycare.com', @pwdHash123456, N'Test Center Manager',     N'0900000002', 1, GETUTCDATE()),
(3, N'staff_test@daycare.com',  @pwdHash123456, N'Test Staff',             N'0900000001', 1, GETUTCDATE()),
(4, N'family_test@daycare.com', @pwdHash123456, N'Test Family',            N'0900000003', 1, GETUTCDATE());
SET IDENTITY_INSERT dbo.Users OFF;

-- Gán vai trò (UserRoles)
INSERT INTO dbo.UserRoles (UserId, RoleId) VALUES
(1, 1), -- admin -> Admin
(2, 2), -- center_test -> Center
(3, 3), -- staff_test -> Staff
(4, 4); -- family_test -> FamilyMember
PRINT N'-> Đã seed 4 Người dùng (admin, center_test, staff_test, family_test - mật khẩu: 123456).';

-- 5.3 SEED CENTERS (Cơ sở dưỡng lão)
SET IDENTITY_INSERT dbo.Centers ON;
INSERT INTO dbo.Centers (CenterId, CenterName, Address, PhoneNumber, Email, IsActive, CreatedAt) VALUES
(1, N'Trung tâm dưỡng lão ban ngày Bình An', N'Số 123 Đường Võ Văn Ngân, Phường Linh Chiểu, TP. Thủ Đức, TP. Hồ Chí Minh', N'02838999999', N'contact@daycarebinhan.vn', 1, GETUTCDATE());
SET IDENTITY_INSERT dbo.Centers OFF;
PRINT N'-> Đã seed Trung tâm dưỡng lão Bình An.';

-- 5.4 SEED FAMILY MEMBERS
SET IDENTITY_INSERT dbo.FamilyMembers ON;
INSERT INTO dbo.FamilyMembers (FamilyMemberId, UserId, Address, EmergencyContact, RelationshipToElderly, CreatedAt) VALUES
(1, 4, N'Số 45 Đường Đặng Văn Bi, TP. Thủ Đức, TP.HCM', N'0900000003', N'Con trai', GETUTCDATE());
SET IDENTITY_INSERT dbo.FamilyMembers OFF;

-- 5.5 SEED 5 GÓI DỊCH VỤ CHUẨN
SET IDENTITY_INSERT dbo.ServicePackages ON;
INSERT INTO dbo.ServicePackages (
    PackageId, CenterId, PackageName, Description, Price, BillingPeriod,
    PricePerDay, PriceMonth3Days, PriceMonthFullWeek, Highlights, IncludedServices,
    TargetAudience, PricingNote, TotalSlots, EndOfLifeRoomIncluded, IsActive, CreatedAt
) VALUES
(1, 1, N'Cơ bản', 
    N'Dành cho người cao tuổi khỏe mạnh hoặc giảm nhẹ vận động, cần giao lưu và sinh hoạt ban ngày.',
    6000000, N'Monthly', 300000, 3300000, 6000000,
    N'Chăm sóc bán trú 07:00 – 17:00;3 bữa ăn dinh dưỡng đầy đủ;Kiểm tra sức khỏe cơ bản mỗi sáng;Hoạt động thể dục dưỡng sinh, giải trí nhẹ',
    N'Bán trú tiêu chuẩn;Bữa sáng, bữa trưa, bữa phụ chiều;Theo dõi chỉ số sinh tồn;Nhật ký theo dõi hàng ngày',
    N'Người cao tuổi tự chủ sinh hoạt, cần môi trường giao lưu kết bạn',
    N'Phụ phí hỗ trợ tăng cường nếu cụ cần hỗ trợ di chuyển.', 45, 0, 1, GETUTCDATE()),

(2, 1, N'Phục hồi chức năng',
    N'Dành cho người cao tuổi sau phẫu thuật, gãy xương, suy giảm chức năng vận động hoặc có bệnh cơ xương khớp.',
    9000000, N'Monthly', 450000, 4950000, 9000000,
    N'Vật lý trị liệu chuyên biệt mỗi ngày;Phòng tập phục hồi chức năng hiện đại;Theo dõi tầm vận động khớp định kỳ;Kế hoạch tập luyện cá nhân hóa',
    N'Toàn bộ quyền lợi Gói Cơ bản;Buổi tập vật lý trị liệu hàng ngày;Đánh giá chức năng vận động hàng tuần',
    N'Người cao tuổi có chỉ định phục hồi chức năng, thoái hóa khớp',
    N'', 20, 0, 1, GETUTCDATE()),

(3, 1, N'Sa sút trí tuệ',
    N'Dành cho người cao tuổi suy giảm nhận thức, hay quên, Alzheimer nhẹ đến trung bình.',
    10000000, N'Monthly', 500000, 5500000, 10000000,
    N'Khuôn viên khép kín, an toàn tuyệt đối 24/7;Liệu pháp âm nhạc, mùi hương, gợi nhớ ký ức;Điều dưỡng viên chuyên trách sa sút trí tuệ;Lịch sinh hoạt cố định giúp tâm lý an ổn',
    N'Toàn bộ quyền lợi Gói Cơ bản;Điều dưỡng chuyên trách hỗ trợ 1-1;Liệu pháp kích thích nhận thức;Vườn an toàn khép kín',
    N'Người cao tuổi mắc bệnh Alzheimer, suy giảm trí nhớ từ nhẹ đến trung bình',
    N'', 15, 0, 1, GETUTCDATE()),

(4, 1, N'Sau tai biến',
    N'Dành cho người cao tuổi có di chứng tai biến mạch máu não, liệt nửa người, rối loạn nuốt hoặc phát âm.',
    11000000, N'Monthly', 550000, 6050000, 11000000,
    N'Tập chống co cứng cơ và phục hồi chức năng vận động;Âm ngữ trị liệu, tập nuốt an toàn;Y học cổ truyền: bấm huyệt, ngâm chân thảo mộc;Theo dõi chỉ số huyết áp, tim mạch liên tục',
    N'Toàn bộ quyền lợi Gói Cơ bản;Phục hồi chức năng tai biến chuyên sâu;Âm ngữ trị liệu và tập nuốt;Bấm huyệt thư giãn cơ',
    N'Người cao tuổi sau đột quỵ/tai biến dưới 1 năm',
    N'', 12, 0, 1, GETUTCDATE()),

(5, 1, N'Giai đoạn cuối',
    N'Dành cho người cao tuổi cần chăm sóc giảm nhẹ, tạo sự thoải mái tối đa và đồng hành tinh thần những năm tháng cuối đời.',
    14000000, N'Monthly', 700000, 7700000, 14000000,
    N'Phòng VIP 1–2 người yên tĩnh đã bao gồm trọn gói;Chăm sóc giảm nhẹ, xoa bóp lăn trở chống loét từng giờ;Đồng hành tinh thần, kết nối gia đình mọi lúc;Chế độ dinh dưỡng đặc biệt, nấu theo yêu cầu của cụ',
    N'Toàn bộ quyền lợi Gói Cơ bản;Phòng VIP 1–2 người riêng tư (đã bao gồm);Chăm sóc giảm đau, giảm nhẹ;Điều dưỡng túc trực 24/7',
    N'Người cao tuổi sức khỏe suy kiệt cần chăm sóc an dưỡng thoải mái',
    N'Lưu ý: Dịch vụ chăm sóc thoải mái, không thay thế cơ sở y tế chuyên khoa.', 8, 1, 1, GETUTCDATE());
SET IDENTITY_INSERT dbo.ServicePackages OFF;
PRINT N'-> Đã seed 5 Gói dịch vụ chuẩn của trung tâm.';

UPDATE dbo.ServicePackages SET PackageName = N'Cơ bản', Description = N'Chăm sóc bán trú cho người cao tuổi còn tương đối tự lập, cần sinh hoạt an toàn và giao lưu ban ngày.', Price = 6400000, PricePerDay = 320000, PriceMonth3Days = 3840000, PriceMonthFullWeek = 6400000, Highlights = N'Chăm sóc bán trú 07:00–17:00;Bữa ăn và bữa phụ trong ngày;Theo dõi chỉ số sức khỏe cơ bản;Dưỡng sinh và hoạt động giao lưu', IncludedServices = N'Bán trú tiêu chuẩn;Bữa sáng, bữa trưa, bữa phụ;Theo dõi chỉ số cơ bản;Nhật ký chăm sóc gửi gia đình', TargetAudience = N'Người cao tuổi tự chủ phần lớn sinh hoạt, cần môi trường ban ngày an toàn và có bạn đồng hành', PricingNote = N'Chưa bao gồm đưa đón và hỗ trợ chăm sóc tăng cường.', EndOfLifeRoomIncluded = 0 WHERE PackageId = 1;
UPDATE dbo.ServicePackages SET PackageName = N'Phục hồi chức năng', Description = N'Chăm sóc ban ngày kết hợp bài tập vận động phù hợp với người lớn tuổi sau phẫu thuật hoặc suy giảm vận động.', Price = 9000000, PricePerDay = 450000, PriceMonth3Days = 5400000, PriceMonthFullWeek = 9000000, Highlights = N'Bài tập tầm vận động và thăng bằng;Buổi phục hồi theo lịch đã đăng ký;Theo dõi tiến triển;Báo cáo định kỳ cho gia đình', IncludedServices = N'Toàn bộ quyền lợi Gói Cơ bản;Bài tập phục hồi theo lịch;Dụng cụ tập phù hợp;Ghi nhận tiến triển vận động', TargetAudience = N'Người cao tuổi yếu vận động hoặc cần luyện tập phục hồi theo hướng dẫn chuyên môn', PricingNote = N'Phác đồ tập cần được trung tâm đánh giá trước khi bắt đầu.', EndOfLifeRoomIncluded = 0 WHERE PackageId = 2;
UPDATE dbo.ServicePackages SET PackageName = N'Sa sút trí tuệ', Description = N'Lịch sinh hoạt có cấu trúc, hỗ trợ an toàn và hoạt động kích thích nhận thức trong thời gian ban ngày.', Price = 10000000, PricePerDay = 500000, PriceMonth3Days = 6000000, PriceMonthFullWeek = 10000000, Highlights = N'Lịch sinh hoạt đều đặn;Hoạt động gợi nhớ và âm nhạc;Khu sinh hoạt có kiểm soát ra vào;Hướng dẫn giao tiếp riêng cho từng cụ', IncludedServices = N'Toàn bộ quyền lợi Gói Cơ bản;Hoạt động nhận thức phù hợp;Nhân viên được hướng dẫn hỗ trợ người suy giảm trí nhớ;Cập nhật tình hình cho gia đình', TargetAudience = N'Người cao tuổi suy giảm trí nhớ mức nhẹ đến trung bình, cần được quan sát trong ngày', PricingNote = N'Trung tâm đánh giá mức hỗ trợ an toàn trước khi xác nhận chỗ.', EndOfLifeRoomIncluded = 0 WHERE PackageId = 3;
UPDATE dbo.ServicePackages SET PackageName = N'Sau tai biến', Description = N'Hỗ trợ vận động, sinh hoạt và theo dõi trong ngày cho người cao tuổi có di chứng sau đột quỵ.', Price = 12000000, PricePerDay = 600000, PriceMonth3Days = 7200000, PriceMonthFullWeek = 12000000, Highlights = N'Tập vận động có hỗ trợ;Hỗ trợ di chuyển an toàn;Theo dõi dấu hiệu sức khỏe theo kế hoạch;Điều chỉnh bữa ăn theo hướng dẫn gia đình và chuyên môn', IncludedServices = N'Toàn bộ quyền lợi Gói Cơ bản;Hỗ trợ vận động và chuyển tư thế;Theo dõi theo kế hoạch chăm sóc;Báo cáo tình hình cho gia đình', TargetAudience = N'Người cao tuổi cần hỗ trợ sinh hoạt hoặc luyện tập nhẹ sau tai biến', PricingNote = N'Không thay thế khám chữa bệnh hoặc phục hồi chức năng tại cơ sở y tế.', EndOfLifeRoomIncluded = 0 WHERE PackageId = 4;
UPDATE dbo.ServicePackages SET PackageName = N'Chăm sóc tăng cường', Description = N'Chăm sóc ban ngày với hỗ trợ sinh hoạt cá nhân nhiều hơn và kế hoạch theo dõi phù hợp từng người.', Price = 14000000, PricePerDay = 700000, PriceMonth3Days = 8400000, PriceMonthFullWeek = 14000000, Highlights = N'Hỗ trợ ăn uống và di chuyển theo nhu cầu;Theo dõi sức khỏe theo kế hoạch cá nhân;Không gian nghỉ yên tĩnh;Cập nhật tình hình thường xuyên cho gia đình', IncludedServices = N'Toàn bộ quyền lợi Gói Cơ bản;Hỗ trợ sinh hoạt cá nhân tăng cường;Theo dõi và ghi chép riêng;Liên hệ gia đình khi có thay đổi đáng chú ý', TargetAudience = N'Người cao tuổi cần nhân viên hỗ trợ nhiều hơn trong sinh hoạt ban ngày', PricingNote = N'Dịch vụ ban ngày, không thay thế chăm sóc nội trú hoặc điều trị y tế.', EndOfLifeRoomIncluded = 0 WHERE PackageId = 5;

-- 5.6 SEED 5 NGƯỜI CAO TUỔI THỰC TẾ
SET IDENTITY_INSERT dbo.ElderlyMembers ON;
INSERT INTO dbo.ElderlyMembers (
    ElderlyId, CenterId, FullName, DateOfBirth, Gender, Address,
    EmergencyContactName, EmergencyContactPhone, MobilityStatus,
    Allergies, MedicalHistory, MedicalNotes, ChronicConditions,
    IsActive, CreatedAt
) VALUES
(1, 1, N'Nguyễn Văn An',  '1948-05-12', N'Male',   N'Quận 9, TP. Thủ Đức, TP.HCM', N'Nguyễn Văn Thử Nghiệm', N'0987654321', N'Normal',  N'Dị ứng Penicillin', N'Tăng huyết áp độ 1', N'Hay đau đầu lúc đổi thời tiết', N'HYPERTENSION', 1, GETUTCDATE()),
(2, 1, N'Trần Thị Bình',  '1942-08-20', N'Female', N'Quận 2, TP. Thủ Đức, TP.HCM', N'Trần Tuấn Kiệt',       N'0912345678', N'Support', N'Không có',           N'Thoái hóa khớp gối, loãng xương', N'Cần dìu khi lên xuống bậc tam cấp', N'BONE', 1, GETUTCDATE()),
(3, 1, N'Lê Văn Cường',   '1945-11-03', N'Male',   N'Bình Thạnh, TP.HCM',         N'Lê Hoàng Phúc',        N'0933221100', N'Normal',  N'Dị ứng Aspirin',    N'Tiểu đường tuýp 2', N'Theo dõi đường huyết trước bữa ăn', N'DIABETES', 1, GETUTCDATE()),
(4, 1, N'Phạm Thị Dung',  '1951-03-15', N'Female', N'Thủ Đức, TP.HCM',            N'Phạm Thị Thảo',        N'0977889900', N'Support', N'Không có',           N'Tiền đình, hay chóng mặt', N'Không để cụ ngồi dậy đột ngột', N'VESTIBULAR', 1, GETUTCDATE()),
(5, 1, N'Hoàng Văn Em',   '1946-09-28', N'Male',   N'Quận 9, TP.HCM',             N'Hoàng Quốc Bảo',       N'0909876543', N'Normal',  N'Không có',           N'Sức khỏe ổn định', N'Tâm trạng vui vẻ, thích chơi cờ', N'HEALTHY', 1, GETUTCDATE());
SET IDENTITY_INSERT dbo.ElderlyMembers OFF;
PRINT N'-> Đã seed 5 Hồ sơ người cao tuổi thực tế.';

-- 5.7 LIÊN KẾT GIA ĐÌNH VỚI NGƯỜI CAO TUỔI (family_test -> Cụ Nguyễn Văn An)
INSERT INTO dbo.ElderlyFamilyRelationships (ElderlyId, FamilyMemberId, Relationship, IsPrimaryContact, CanViewCareLogs, CanReceiveNotifications) VALUES
(1, 1, N'Con trai', 1, 1, 1);

-- 5.8 NGƯỜI ĐƯỢC ỦY QUYỀN ĐÓN CỤ (BR-30)
INSERT INTO dbo.AuthorizedPickupPersons (ElderlyId, FullName, Relationship, PhoneNumber, IdCardLast4, IsActive) VALUES
(1, N'Nguyễn Văn Thử Nghiệm', N'Con trai', N'0987654321', N'1234', 1),
(2, N'Trần Tuấn Kiệt',       N'Cháu nội', N'0912345678', N'5678', 1);

-- 5.9 SEED 8 MẶT HÀNG VẬT TƯ Y TẾ SƠ CỨU (WF-05 / F-14 / SR-04)
SET IDENTITY_INSERT dbo.MedicalSupplies ON;
INSERT INTO dbo.MedicalSupplies (
    SupplyId, SupplyName, Unit, MinimumStock, QuantityInStock, UnitPrice, ExpiryDate, IsActive, CreatedAt
) VALUES
(1, N'Băng cuộn y tế tiệt trùng 10cm x 2m', N'Cuộn', 10.0, 45.0, 15000.0, '2027-12-31', 1, GETUTCDATE()),
(2, N'Gạc vô trùng đắp vết thương 10x10cm', N'Miếng', 20.0, 80.0, 5000.0,  '2028-01-01', 1, GETUTCDATE()),
(3, N'Cồn đỏ sát trùng Povidine 10% (20ml)', N'Chai', 5.0,  18.0, 25000.0, '2026-12-15', 1, GETUTCDATE()), -- Cận hạn ~18 ngày (SR-04 Warning)
(4, N'Nước muối sinh lý NaCl 0.9% (500ml)', N'Chai', 8.0,  25.0, 10000.0, '2027-10-20', 1, GETUTCDATE()),
(5, N'Bông gòn y tế Bạch Tuyết (50g)',       N'Gói',  5.0,  30.0, 12000.0, '2027-06-30', 1, GETUTCDATE()),
(6, N'Băng dán cá nhân thông khí Urgo',      N'Hộp',  3.0,  12.0, 35000.0, '2027-08-15', 1, GETUTCDATE()),
(7, N'Cồn y tế sát khuẩn 70 độ (500ml)',    N'Chai', 5.0,  15.0, 28000.0, '2026-11-30', 1, GETUTCDATE()), -- Cận hạn nguy cấp (SR-04 Critical)
(8, N'Nẹp cố định chấn thương tay chân',     N'Cái',  2.0,  8.0,  65000.0, '2029-12-31', 1, GETUTCDATE());
SET IDENTITY_INSERT dbo.MedicalSupplies OFF;
PRINT N'-> Đã seed 8 Mặt hàng kho vật tư y tế (kèm đơn giá, tồn kho và hạn dùng cảnh báo SR-04).';

-- 5.9b SEED DANH MỤC SỰ CỐ CHUẨN (IncidentDefinitions)
INSERT INTO dbo.IncidentDefinitions (Code, Name, Category, DefaultSeverity, Criteria, FirstAidGuide, RequiresDoctorDecision, DisplayOrder, IsActive)
VALUES
(N'SKIN_SCRATCH', N'Trầy xước / bầm tím nhẹ ngoài da', N'Chấn thương & Té ngã', N'Low',
    N'Xước da nông, không chảy máu nhiều, người cao tuổi tỉnh táo, không đau xương khớp.',
    N'Rửa sạch bằng nước muối sinh lý, sát khuẩn Povidine, dán băng cá nhân hoặc gạc mỏng.', 0, 1, 1),
(N'MILD_FEVER', N'Sốt nhẹ / cảm lạnh thông thường', N'Chỉ số sinh tồn', N'Low',
    N'Nhiệt độ 37.5°C - 38.2°C, mệt nhẹ hoặc ho hắt hơi, SpO2 >= 95%, mạch và huyết áp ổn.',
    N'Cho nghỉ tại phòng thoáng mát, nới lỏng quần áo, uống nước ấm, đo lại thân nhiệt sau 30 phút.', 0, 2, 1),
(N'MINOR_FALL', N'Té ngã nhẹ không chấn thương đầu', N'Chấn thương & Té ngã', N'Medium',
    N'Trượt chân ngã nhưng không đập đầu, không biến dạng chi, vẫn tự cử động được, hơi đau phần mềm.',
    N'Không kéo xốc cụ dậy ngay; kiểm tra phản ứng & vùng đau, chườm lạnh chỗ sưng và báo Điều dưỡng/Bác sĩ đánh giá.', 1, 3, 1),
(N'DIGESTIVE_UPSET', N'Rối loạn tiêu hóa / buồn nôn', N'Tiêu hóa & Chuyển hóa', N'Medium',
    N'Đau bụng nhẹ, nôn 1-2 lần hoặc đi ngoài lỏng, chưa có dấu hiệu mất nước nặng hay sốt cao.',
    N'Tạm ngừng thức ăn đặc, cho uống oresol từng ngụm nhỏ, theo dõi mạch - nhiệt độ và báo Y tế.', 1, 4, 1),
(N'GLUCOSE_FLUCTUATION', N'Hạ / tăng đường huyết', N'Tiêu hóa & Chuyển hóa', N'Medium',
    N'Run tay chân, đói lả, vã mồ hôi, đường huyết mao mạch < 3.9 mmol/L hoặc > 13.9 mmol/L.',
    N'Đo đường huyết mao mạch ngay; nếu hạ đường huyết còn tỉnh cho uống nước đường/sữa ngọt, báo Bác sĩ xử trí.', 1, 5, 1),
(N'HYPERTENSION_SPIKE', N'Tăng huyết áp cấp', N'Tim mạch & Hô hấp', N'High',
    N'Huyết áp >= 160/100 mmHg kèm đau đầu, hoa mắt, đỏ mặt hoặc hồi hộp.',
    N'Cho cụ nằm nghỉ đầu cao 30 độ ở nơi yên tĩnh, đo lại HA sau 10 phút, tuyệt đối không tự cho uống thuốc ngoài y lệnh Bác sĩ.', 1, 6, 1),
(N'HYPOTENSION_DIZZY', N'Tụt huyết áp / choáng váng nặng', N'Tim mạch & Hô hấp', N'High',
    N'Huyết áp tâm thu < 90 mmHg hoặc giảm > 20 mmHg, chóng mặt nhiều, da lạnh ẩm.',
    N'Đặt nằm đầu thấp kê chân cao nhẹ, nới lỏng quần áo, giữ ấm, theo dõi mạch/SpO2 và mời Bác sĩ khám ngay.', 1, 7, 1),
(N'FALL_INJURY', N'Té ngã nặng / nghi gãy xương - chấn thương đầu', N'Chấn thương & Té ngã', N'High',
    N'Ngã đập đầu, chảy máu nhiều, đau dữ dội không nhấc được chân tay hoặc biến dạng vùng chấn thương.',
    N'Giữ nguyên tư thế bất động vùng nghi chấn thương, cầm máu vô trùng, gọi Bác sĩ trung tâm quyết định chuyển viện.', 1, 8, 1),
(N'ALLERGIC_REACTION', N'Dị ứng thuốc / thức ăn mức độ vừa - nặng', N'Tiêu hóa & Chuyển hóa', N'High',
    N'Nổi mề đay lan nhanh, phù môi/mắt, ngứa dữ dội hoặc khò khè nhẹ sau ăn/uống thuốc.',
    N'Ngưng ngay tác nhân nghi ngờ, kiểm tra đường thở - mạch - HA và báo Bác sĩ trung tâm xử trí khẩn.', 1, 9, 1),
(N'VITALS_ALERT', N'Cảnh báo chỉ số sinh tồn bất thường', N'Chỉ số sinh tồn', N'High',
    N'Chỉ số HA, nhịp tim, nhiệt độ, đường huyết hoặc SpO2 vượt ngưỡng an toàn khi đo định kỳ.',
    N'Đo kiểm tra lại sau 5 phút để xác nhận thiết bị chuẩn, đánh giá triệu chứng lâm sàng và báo Bác sĩ.', 1, 10, 1),
(N'DYSPNEA_SPO2_DROP', N'Khó thở cấp / tụt SpO2 (< 92%)', N'Tim mạch & Hô hấp', N'Critical',
    N'SpO2 < 92%, thở dốc/co kéo, tím tái môi đầu chi, bứt rứt hoặc lơ mơ.',
    N'Cho ngồi hoặc nằm nửa ngồi đầu cao, hỗ trợ thở oxy theo y lệnh chuẩn bị sẵn, gọi Bác sĩ và chuẩn bị chuyển viện 115.', 1, 11, 1),
(N'CHEST_PAIN', N'Đau tức ngực nghi biến cố tim mạch', N'Tim mạch & Hô hấp', N'Critical',
    N'Đau thắt ngực trái lan lên vai/hàm > 5 phút, vã mồ hôi lạnh, khó thở, tụt/tăng HA kịch phát.',
    N'Bất động nghỉ tuyệt đối tại chỗ, nới lỏng cổ áo, theo dõi sát sinh hiệu và yêu cầu Bác sĩ kích hoạt chuyển viện khẩn.', 1, 12, 1),
(N'STROKE', N'Nghi đột quỵ (F.A.S.T: méo miệng, yếu liệt, nói khó)', N'Thần kinh & Ý thức', N'Critical',
    N'Méo miệng, yếu/liệt một bên tay chân, nói ngọng đột ngột, mất thăng bằng hoặc giảm ý thức.',
    N'Đặt nằm nghiêng an toàn đầu nâng nhẹ 15-30°, KHÔNG cho ăn/uống bất cứ thứ gì, ghi lại giờ khởi phát và chuyển cấp cứu ngay.', 1, 13, 1),
(N'UNCONSCIOUS', N'Ngất xỉu / mất ý thức / co giật', N'Thần kinh & Ý thức', N'Critical',
    N'Gọi hỏi không đáp ứng, mất trương lực đột ngột hoặc co giật toàn thân/cục bộ.',
    N'Đảm bảo thông thoáng đường thở, nằm nghiêng an toàn, không nhét vật cứng vào miệng, gọi Bác sĩ & 115 khẩn.', 1, 14, 1),
(N'LOST', N'Đi lạc khỏi khu vực giám sát', N'An ninh & Sinh hoạt', N'Critical',
    N'Không tìm thấy người cao tuổi tại phòng sinh hoạt, khuôn viên hoặc qua kiểm tra điểm danh đột xuất.',
    N'Kích hoạt báo động tìm kiếm toàn trung tâm, trích xuất camera/cổng, liên hệ người nhà & Quản lý/Bác sĩ phụ trách.', 1, 15, 1);

-- 5.10 SEED 3 CA SỰ CỐ Y TẾ MẪU (WF-05 / F-13)
SET IDENTITY_INSERT dbo.IncidentReports ON;
INSERT INTO dbo.IncidentReports (
    IncidentId, ElderlyId, ReportedBy, HandledBy, IncidentType, Severity, Description,
    HandlingActions, HospitalName, HospitalTransferAt, HospitalEscort, PhotoUrls,
    SupplyChargeAmount, IsSupplyConfirmed, OccurredAt, ReportedAt, Status, ResolutionNotes, ResolvedAt, CreatedAt
) VALUES
-- Ca 1: Sự cố té ngã đã xử lý, có trừ vật tư và tính phụ phí riêng cho gia đình (F-14 / D2)
(1, 1, 3, 3, N'Té ngã nhẹ tại hành lang', N'Medium',
    N'Cụ bị hụt chân ngã nhẹ ở hành lang phòng sinh hoạt chung, xây xát nhẹ ở đầu gối phải. Đã tiến hành sát trùng bằng Povidine và băng gạc vô trùng.',
    N'Đỡ cụ ngồi dậy an toàn, kiểm tra xương khớp không gãy, rửa vết thương bằng nước muối sinh lý, sát khuẩn Povidine và đắp gạc vô trùng.',
    NULL, NULL, NULL, NULL,
    35000.0, 1,
    DATEADD(DAY, -2, GETUTCDATE()), DATEADD(DAY, -2, GETUTCDATE()), N'Resolved',
    N'Cụ tỉnh táo hoàn toàn, đi lại bình thường, vết xước khô ráo, không sưng đau.',
    DATEADD(HOUR, 1, DATEADD(DAY, -2, GETUTCDATE())), GETUTCDATE()),

-- Ca 2: Sự cố chuyển viện khẩn cấp (SRS 3.9.1 / Mẫu phiếu in chuyển viện 05-YTE/BG-CV)
(2, 2, 3, 3, N'Tụt huyết áp & Khó thở cấp', N'Critical',
    N'Cụ có biểu hiện chóng mặt dữ dội, vã mồ hôi, huyết áp đo được 85/50 mmHg kèm thở dốc. Đã cho thở oxy hỗ trợ và lập tức điều xe chuyển viện cấp cứu.',
    N'Đặt cụ nằm đầu thấp, nới lỏng quần áo, hỗ trợ thở oxy mask 3L/phút, liên hệ khẩn cấp thân nhân và gọi xe cứu thương chuyển viện.',
    N'Bệnh viện Đa khoa Khu vực Thủ Đức', DATEADD(HOUR, -4, GETUTCDATE()), N'Y tá Trần Thị Thảo (Khoa Y tế)', NULL,
    0.0, 0,
    DATEADD(HOUR, -5, GETUTCDATE()), DATEADD(HOUR, -5, GETUTCDATE()), N'InProgress',
    N'Đang được các bác sĩ khoa Cấp cứu bệnh viện theo dõi và truyền dịch nâng huyết áp.',
    NULL, GETUTCDATE()),

-- Ca 3: Sự cố mới ghi nhận (Open)
(3, 3, 3, 3, N'Sốt nhẹ sau giờ ăn trưa', N'Low',
    N'Cụ có dấu hiệu mệt mỏi sau bữa trưa, đo nhiệt độ 38.2 độ C, không ho, không khó thở.',
    N'Cho cụ nằm nghỉ tại phòng y tế thoáng mát, chườm ấm trán và nách, cho uống 200ml nước ấm bù điện giải.',
    NULL, NULL, NULL, NULL,
    0.0, 0,
    DATEADD(HOUR, -2, GETUTCDATE()), DATEADD(HOUR, -2, GETUTCDATE()), N'Open',
    NULL,
    NULL, GETUTCDATE());
SET IDENTITY_INSERT dbo.IncidentReports OFF;
PRINT N'-> Đã seed 3 Ca sự cố y tế mẫu (Té ngã đã trừ vật tư, Chuyển viện khẩn cấp, Sốt nhẹ).';

-- 5.11 SEED SỔ CÁI BẤT BIẾN SUPPLY TRANSACTIONS (Ghi nhận trừ kho cho Ca sự cố 1 - Quyết định D2)
SET IDENTITY_INSERT dbo.SupplyTransactions ON;
INSERT INTO dbo.SupplyTransactions (
    SupplyTransactionId, SupplyId, IncidentId, TransactionType, Quantity, UnitPrice, OccurredAt, RecordedBy, Notes
) VALUES
(1, 3, 1, N'INCIDENT', 1.0, 25000.0, DATEADD(DAY, -2, GETUTCDATE()), 3, N'Xuất 1 lọ Povidine sát khuẩn vết thương cụ Nguyễn Văn An (Sự cố #1)'),
(2, 2, 1, N'INCIDENT', 2.0, 5000.0,  DATEADD(DAY, -2, GETUTCDATE()), 3, N'Xuất 2 miếng gạc vô trùng băng vết thương cụ Nguyễn Văn An (Sự cố #1)');
SET IDENTITY_INSERT dbo.SupplyTransactions OFF;
PRINT N'-> Đã seed Giao dịch trừ kho vào sổ cái SupplyTransactions.';

-- 5.12 SEED ĐĂNG KÝ GÓI & THANH TOÁN (Hợp đồng mẫu)
SET IDENTITY_INSERT dbo.ServiceRegistrations ON;
INSERT INTO dbo.ServiceRegistrations (
    RegistrationId, CenterId, ElderlyId, PackageId, FamilyMemberId, StartDate, EndDate,
    Status, RegistrationCode, RegistrationType, MonthlyPattern, RoomType, TotalDays,
    SupportSurcharge, RoomSurcharge, TotalAmount, CreatedAt
) VALUES
(1, 1, 1, 1, 1, '2026-11-01', '2026-11-30', N'Active', N'REG-2026-0001', N'monthly', N'fullWeek', N'large', 22, 0, 0, 6000000.0, GETUTCDATE()),
(2, 1, 2, 3, 1, '2026-11-01', '2026-11-30', N'Active', N'REG-2026-0002', N'monthly', N'fullWeek', N'large', 22, 0, 0, 10000000.0, GETUTCDATE());
SET IDENTITY_INSERT dbo.ServiceRegistrations OFF;

-- Hóa đơn
SET IDENTITY_INSERT dbo.Invoices ON;
INSERT INTO dbo.Invoices (InvoiceId, RegistrationId, InvoiceNo, InvoiceVatNo, TotalAmount, Status, IssuedAt) VALUES
(1, 1, N'HD-2026-0001', N'VAT-001', 6000000.0,  N'Paid', GETUTCDATE()),
(2, 2, N'HD-2026-0002', N'VAT-002', 10000000.0, N'Paid', GETUTCDATE());
SET IDENTITY_INSERT dbo.Invoices OFF;

-- Thanh toán
SET IDENTITY_INSERT dbo.Payments ON;
INSERT INTO dbo.Payments (PaymentId, RegistrationId, InvoiceId, Amount, PaymentDate, PaymentMethod, Status, TransactionReference, InvoiceNo) VALUES
(1, 1, 1, 6000000.0,  GETUTCDATE(), N'VNPay / Chuyển khoản', N'Completed', N'VNP20261101001', N'HD-2026-0001'),
(2, 2, 2, 10000000.0, GETUTCDATE(), N'VNPay / Chuyển khoản', N'Completed', N'VNP20261101002', N'HD-2026-0002');
SET IDENTITY_INSERT dbo.Payments OFF;
PRINT N'-> Đã seed Hợp đồng dịch vụ, Hóa đơn và Thanh toán.';

-- 5.13 SEED ĐIỂM DANH HÔM NAY (AttendanceRecords)
INSERT INTO dbo.AttendanceRecords (ElderlyId, RegistrationId, AttendanceDate, Status, CheckInTime, CheckedInBy, Notes) VALUES
(1, 1, CAST(GETUTCDATE() AS DATE), N'Present', '07:15:00', 3, N'Cụ đến đúng giờ, tinh thần vui vẻ'),
(2, 2, CAST(GETUTCDATE() AS DATE), N'Present', '07:30:00', 3, N'Cụ đi cùng cháu nội');

-- 5.14 SEED NHẬT KÝ CHĂM SÓC (CareLogs - Bữa ăn & Đo sinh hiệu)
INSERT INTO dbo.CareLogs (ElderlyId, StaffId, CareDate, CareType, Description, BloodPressure, BloodGlucose, HeartRate, Temperature, CreatedAt) VALUES
(1, 3, CAST(GETUTCDATE() AS DATE), N'VITALS', N'Đo chỉ số sinh tồn buổi sáng: Huyết áp ổn định, đường huyết tốt.', N'120/80', 5.6, 75, 36.6, GETUTCDATE()),
(1, 3, CAST(GETUTCDATE() AS DATE), N'MEAL',   N'Cụ dùng hết khẩu phần ăn sáng (cháo yến mạch thịt bằm).', NULL, NULL, NULL, NULL, GETUTCDATE()),
(2, 3, CAST(GETUTCDATE() AS DATE), N'VITALS', N'Đo chỉ số buổi sáng: Huyết áp hơi thấp nhẹ, cho cụ uống trà ấm.', N'105/70', 6.1, 72, 36.8, GETUTCDATE());

-- 5.15 SEED KẾ HOẠCH DÙNG THUỐC (MedicationPlans)
INSERT INTO dbo.MedicationPlans (ElderlyId, MedicationName, Dosage, Frequency, StartDate, Instructions, IsActive) VALUES
(1, N'Amlodipine 5mg', N'1 viên', N'Sáng sau ăn', '2026-11-01', N'Uống cố định 08:00 sáng sau khi ăn sáng', 1),
(3, N'Metformin 500mg', N'1 viên', N'Sau ăn sáng và tối', '2026-11-01', N'Uống ngay sau khi ăn no', 1);

-- 5.16 SEED LỊCH TRỰC NHÂN VIÊN & PHÂN CÔNG
INSERT INTO dbo.StaffSchedules (StaffId, WorkDate, IsWorking, Note) VALUES
(3, CAST(GETUTCDATE() AS DATE), 1, N'Ca trực chính ban ngày (07:00 - 17:00)');

SET IDENTITY_INSERT dbo.DailySchedulePlans ON;
INSERT INTO dbo.DailySchedulePlans (PlanId, CenterId, PlanDate, Status, TotalStaff, TotalElderly, ConfirmedBy, ConfirmedAt, Notes) VALUES
(1, 1, CAST(GETUTCDATE() AS DATE), N'Confirmed', 4, 5, 2, GETUTCDATE(), N'Kế hoạch vận hành ngày chuẩn');
SET IDENTITY_INSERT dbo.DailySchedulePlans OFF;

INSERT INTO dbo.StaffCareAssignments (PlanId, StaffId, ElderlyId, Notes) VALUES
(1, 3, 1, N'Phụ trách chăm sóc thường quy và nhắc thuốc cho cụ Nguyễn Văn An'),
(1, 3, 2, N'Hỗ trợ di chuyển và giám sát vận động cho cụ Trần Thị Bình');
PRINT N'-> Đã seed Điểm danh, Nhật ký chăm sóc, Kế hoạch thuốc và Phân công nhân viên.';

-- ===================================================================================
-- AddService: danh mục dịch vụ bổ sung cố định
INSERT INTO dbo.[AddService] ([Code], [ServiceName], [Category], [Description], [DetailsJson], [TargetAudience], [PriceNote], [DisplayOrder], [IsActive]) VALUES
(N'DIABETES_CARE', N'Chăm sóc người mắc bệnh tiểu đường', N'Chăm sóc sức khỏe', N'Hỗ trợ theo dõi sinh hoạt và sức khỏe hằng ngày theo kế hoạch chăm sóc đã thống nhất với gia đình.', N'["Theo dõi và ghi nhận đường huyết theo lịch do bác sĩ hoặc gia đình cung cấp","Hỗ trợ bữa ăn theo chế độ đã thống nhất, ghi nhận lượng ăn","Nhắc thuốc theo đơn và hỗ trợ thuốc do gia đình chuẩn bị","Thông báo gia đình khi có dấu hiệu bất thường theo quy trình của trung tâm"]', N'Người cao tuổi mắc tiểu đường cần được hỗ trợ theo dõi trong ngày.', N'Liên hệ trung tâm để xác nhận phạm vi và chi phí.', 1, 1),
(N'HYPERTENSION_CARE', N'Chăm sóc người cao huyết áp', N'Chăm sóc sức khỏe', N'Theo dõi huyết áp và hỗ trợ sinh hoạt phù hợp với hướng dẫn chăm sóc cá nhân.', N'["Đo và ghi nhận huyết áp theo lịch hoặc ngưỡng gia đình cung cấp","Nhắc nghỉ ngơi, uống nước và vận động nhẹ theo khả năng","Nhắc thuốc theo đơn, không tự ý thay đổi liều","Báo gia đình khi chỉ số hoặc tình trạng có thay đổi đáng chú ý"]', N'Người cao tuổi cần theo dõi huyết áp thường xuyên trong ngày.', N'Liên hệ trung tâm để xác nhận phạm vi và chi phí.', 2, 1),
(N'HEART_CARE', N'Gói chăm sóc người mắc bệnh tim mạch', N'Chăm sóc sức khỏe', N'Gói hỗ trợ theo dõi sức khỏe, nghỉ ngơi và vận động nhẹ theo kế hoạch được gia đình cung cấp.', N'["Theo dõi các chỉ số được ghi trong kế hoạch chăm sóc cá nhân","Sắp xếp thời gian nghỉ và vận động nhẹ phù hợp khả năng","Nhắc thuốc theo đơn và lưu ý triệu chứng gia đình cần theo dõi","Cập nhật tình hình cho gia đình, liên hệ khi xuất hiện dấu hiệu cảnh báo"]', N'Người cao tuổi mắc bệnh tim mạch cần hỗ trợ và theo dõi trong ngày.', N'Liên hệ trung tâm để xác nhận phạm vi và chi phí.', 3, 1),
(N'RESPIRATORY_CARE', N'Chăm sóc bệnh hô hấp', N'Chăm sóc sức khỏe', N'Hỗ trợ theo dõi hô hấp và thực hiện hướng dẫn chăm sóc đã được gia đình hoặc bác sĩ thống nhất.', N'["Ghi nhận tình trạng ho, khó thở hoặc thay đổi hô hấp được gia đình lưu ý","Bố trí nghỉ ngơi và môi trường sinh hoạt thông thoáng","Nhắc thuốc hoặc dụng cụ hô hấp theo đúng hướng dẫn được cung cấp","Báo ngay cho gia đình khi có biểu hiện nặng lên hoặc dấu hiệu bất thường"]', N'Người cao tuổi mắc bệnh hô hấp cần được quan sát và hỗ trợ trong ngày.', N'Liên hệ trung tâm để xác nhận phạm vi và chi phí.', 4, 1),
(N'CHRONIC_CARE', N'Chăm sóc bệnh mạn', N'Chăm sóc sức khỏe', N'Hỗ trợ chăm sóc cá nhân hóa cho người có bệnh mạn tính theo thông tin và kế hoạch gia đình cung cấp.', N'["Ghi nhận tình trạng sức khỏe và sinh hoạt theo kế hoạch cá nhân","Nhắc thuốc theo đơn và lịch do gia đình cung cấp","Hỗ trợ ăn uống, nghỉ ngơi và vận động phù hợp khả năng","Cập nhật diễn biến trong ngày để gia đình tiện theo dõi"]', N'Người cao tuổi có bệnh mạn tính cần hỗ trợ sinh hoạt và theo dõi thường xuyên.', N'Liên hệ trung tâm để xác nhận phạm vi và chi phí.', 5, 1),
(N'SPECIAL_NUTRITION', N'Gói dinh dưỡng đặc biệt', N'Dinh dưỡng', N'Bữa ăn được trao đổi trước để phù hợp tình trạng sức khỏe, khả năng nhai nuốt và nhu cầu dinh dưỡng.', N'["Tiếp nhận thông tin dị ứng, món kiêng và chế độ ăn do gia đình cung cấp","Có thể trao đổi lựa chọn thức ăn mềm hoặc cách chế biến phù hợp","Thống nhất khẩu phần và thực đơn trước khi áp dụng","Ghi nhận lượng ăn và phản hồi của người cao tuổi"]', N'Người cao tuổi cần điều chỉnh món ăn, kết cấu thức ăn hoặc chế độ ăn riêng.', N'Liên hệ trung tâm để xác nhận thực đơn và chi phí.', 6, 1),
(N'SHUTTLE', N'Dịch vụ xe đưa đón', N'Đi lại', N'Đăng ký đón buổi sáng, trả buổi chiều hoặc cả hai chiều; trung tâm xác nhận tuyến và lịch trước khi duyệt.', N'["Đăng ký địa chỉ đón và chiều đưa đón cho từng người thân","Khai báo nhu cầu xe lăn hoặc hỗ trợ lên xuống xe","Theo dõi trạng thái đăng ký và thông tin xác nhận từ trung tâm","Tuyến xe và chi phí được trung tâm xác nhận trước khi áp dụng"]', N'Gia đình cần trung tâm hỗ trợ đưa đón người cao tuổi.', N'Tuyến xe và chi phí do trung tâm xác nhận.', 7, 1),
(N'MEDICATION_DELIVERY', N'Dịch vụ đưa thuốc', N'Hỗ trợ tiện ích', N'Hỗ trợ tiếp nhận và chuyển thuốc gia đình chuẩn bị đến trung tâm theo lịch đã thống nhất.', N'["Gia đình cung cấp thuốc còn nguyên bao bì và thông tin đơn thuốc","Ghi nhận việc bàn giao thuốc và các lưu ý sử dụng được cung cấp","Nhân viên hỗ trợ nhắc hoặc chuyển thuốc theo hướng dẫn có sẵn","Không kê thuốc, thay thuốc hoặc thay đổi liều sử dụng"]', N'Gia đình cần gửi thuốc đến trung tâm cho người thân đang sử dụng dịch vụ.', N'Liên hệ trung tâm để xác nhận cách bàn giao và chi phí.', 8, 1),
(N'EXTRA_MEAL', N'Dịch vụ phần ăn thêm', N'Dinh dưỡng', N'Đăng ký thêm bữa hoặc khẩu phần phụ theo lịch, đồng thời thông báo trước các lưu ý về dị ứng và chế độ ăn.', N'["Trao đổi loại bữa hoặc khẩu phần muốn bổ sung","Thông báo dị ứng, món kiêng và khả năng nhai nuốt","Trung tâm xác nhận thời gian phục vụ và chi phí trước khi áp dụng","Ghi nhận lượng ăn và phản hồi để gia đình tiện theo dõi"]', N'Gia đình muốn bổ sung bữa ăn hoặc khẩu phần phụ trong ngày.', N'Liên hệ trung tâm để xác nhận thực đơn và chi phí.', 9, 1);
-- 6. HOÀN TẤT & TỔNG KẾT
-- ===================================================================================
PRINT N'===================================================================================';
PRINT N'ĐÃ TẠO TOÀN BỘ CƠ SỞ DỮ LIỆU DAYCAREELDERLYDB VÀ SEED DỮ LIỆU FULL 100% THÀNH CÔNG!';
PRINT N'Tài khoản đăng nhập sẵn có (Mật khẩu: 123456):';
PRINT N' 1. Quản trị viên: admin@daycare.com';
PRINT N' 2. Quản lý trung tâm: center_test@daycare.com';
PRINT N' 3. Nhân viên / Y tá: staff_test@daycare.com';
PRINT N' 4. Thân nhân gia đình: family_test@daycare.com';
PRINT N'===================================================================================';
GO
