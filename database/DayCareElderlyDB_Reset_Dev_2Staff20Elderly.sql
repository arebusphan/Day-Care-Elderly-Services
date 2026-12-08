/*
================================================================================
DayCareElderlyDB — RESET DEV/TEST (1 file)
Thứ tự:
  1) DROP database cũ
  2) CREATE database mới
  3) CREATE toàn bộ tables + PK/FK/Indexes/Constraints (schema-full)
  4) Patch cột attendance runtime
  5) Seed nền: Roles/Users/Packages/20 Elderly/Family/Staff
  6) Phân công hôm nay: staff1 = NCT 1–10, staff2 = NCT 11–20
  7) Check-in/out mẫu (staff1): 8 có mặt, 2 vắng; 4 gia đình tự đón, 4 xe đưa đón
  8) ShuttleRegistrations + HomeHandovers
  9) Notifications + AuditLogs

CHỈ CHẠY MÔI TRƯỜNG DEVELOPMENT/TEST — xóa toàn bộ dữ liệu DB cũ.
Password:
  admin@daycare.com / Admin@123456
  staff1@daycare.com, staff2@daycare.com, family1@daycare.com, family2@daycare.com / Demo@123456
================================================================================
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

USE master;
GO

IF DB_ID(N'DayCareElderlyDB') IS NOT NULL
BEGIN
    ALTER DATABASE DayCareElderlyDB SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE DayCareElderlyDB;
END
GO

CREATE DATABASE DayCareElderlyDB COLLATE SQL_Latin1_General_CP1_CI_AS;
GO

USE DayCareElderlyDB;
GO

PRINT N'=== [1-4] Schema ===';
GO

CREATE TABLE [AddService] (
    [AddServiceId] int NOT NULL IDENTITY,
    [Code] nvarchar(50) NOT NULL,
    [ServiceName] nvarchar(150) NOT NULL,
    [Category] nvarchar(80) NOT NULL,
    [Description] nvarchar(1000) NOT NULL,
    [Details] nvarchar(4000) NOT NULL DEFAULT N'[]',
    [TargetAudience] nvarchar(500) NOT NULL,
    [PriceNote] nvarchar(200) NOT NULL,
    [DisplayOrder] int NOT NULL DEFAULT 0,
    [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_AddService] PRIMARY KEY ([AddServiceId])
);
GO


CREATE TABLE [ElderlyMembers] (
    [ElderlyId] int NOT NULL IDENTITY,
    [FullName] nvarchar(150) NOT NULL,
    [DateOfBirth] date NULL,
    [Gender] nvarchar(20) NULL,
    [Address] nvarchar(500) NULL,
    [EmergencyContactName] nvarchar(100) NULL,
    [EmergencyContactPhone] nvarchar(20) NULL,
    [Allergies] nvarchar(1000) NULL,
    [MedicalHistory] nvarchar(1000) NULL,
    [MedicalNotes] nvarchar(max) NULL,
    [MobilityStatus] nvarchar(50) NULL DEFAULT N'Bình thường',
    [ChronicConditions] nvarchar(200) NULL,
    [CareNotes] nvarchar(1000) NULL,
    [EmergencyNotes] nvarchar(max) NULL,
    [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [UpdatedAt] datetime2 NULL,
    CONSTRAINT [PK_ElderlyMembers] PRIMARY KEY ([ElderlyId])
);
GO


CREATE TABLE [MedicalSupplies] (
    [SupplyId] int NOT NULL IDENTITY,
    [SupplyName] nvarchar(200) NOT NULL,
    [Unit] nvarchar(50) NOT NULL,
    [MinimumStock] decimal(18,2) NOT NULL,
    [QuantityInStock] decimal(18,2) NOT NULL DEFAULT 0.0,
    [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [UnitPrice] decimal(18,2) NOT NULL DEFAULT 0.0,
    [ExpiryDate] date NULL,
    CONSTRAINT [PK_MedicalSupplies] PRIMARY KEY ([SupplyId])
);
GO


CREATE TABLE [Roles] (
    [RoleId] int NOT NULL IDENTITY,
    [RoleName] nvarchar(50) NOT NULL,
    [Description] nvarchar(255) NULL,
    CONSTRAINT [PK_Roles] PRIMARY KEY ([RoleId])
);
GO


CREATE TABLE [ServicePackages] (
    [PackageId] int NOT NULL IDENTITY,
    [PackageName] nvarchar(100) NOT NULL,
    [Description] nvarchar(max) NULL,
    [Price] decimal(18,2) NOT NULL,
    [BillingPeriod] nvarchar(30) NOT NULL,
    [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [PricePerDay] decimal(18,2) NOT NULL,
    [PriceMonth3Days] decimal(18,2) NOT NULL,
    [PriceMonthFullWeek] decimal(18,2) NOT NULL,
    [Highlights] nvarchar(2000) NULL,
    [IncludedServices] nvarchar(2000) NULL,
    [TargetAudience] nvarchar(500) NULL,
    [PricingNote] nvarchar(500) NULL,
    [TotalSlots] int NOT NULL,
    [EndOfLifeRoomIncluded] bit NOT NULL,
    CONSTRAINT [PK_ServicePackages] PRIMARY KEY ([PackageId])
);
GO


CREATE TABLE [Users] (
    [UserId] int NOT NULL IDENTITY,
    [Email] nvarchar(256) NOT NULL,
    [PasswordHash] nvarchar(500) NOT NULL,
    [FullName] nvarchar(150) NOT NULL,
    [PhoneNumber] nvarchar(20) NULL,
    [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [UpdatedAt] datetime2(0) NULL,
    CONSTRAINT [PK_Users] PRIMARY KEY ([UserId])
);
GO


CREATE TABLE [AuthorizedPickupPersons] (
    [PickupPersonId] int NOT NULL IDENTITY,
    [ElderlyId] int NOT NULL,
    [FullName] nvarchar(150) NOT NULL,
    [Relationship] nvarchar(50) NULL,
    [PhoneNumber] nvarchar(20) NOT NULL,
    [IdCardLast4] nvarchar(4) NOT NULL,
    [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_AuthorizedPickupPersons] PRIMARY KEY ([PickupPersonId]),
    CONSTRAINT [FK_AuthorizedPickupPersons_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]) ON DELETE CASCADE
);
GO


CREATE TABLE [MedicationPlans] (
    [MedicationPlanId] int NOT NULL IDENTITY,
    [ElderlyId] int NOT NULL,
    [MedicationName] nvarchar(200) NOT NULL,
    [Dosage] nvarchar(100) NOT NULL,
    [Instructions] nvarchar(1000) NULL,
    [StartDate] date NOT NULL,
    [EndDate] date NULL,
    [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_MedicationPlans] PRIMARY KEY ([MedicationPlanId]),
    CONSTRAINT [FK_MedicationPlans_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId])
);
GO


CREATE TABLE [PackageActivities] (
    [PackageActivityId] int NOT NULL IDENTITY,
    [PackageId] int NOT NULL,
    [ActivityTemplateId] int NULL,
    [DayOfWeek] tinyint NULL,
    [StartTime] time(0) NOT NULL,
    [EndTime] time(0) NOT NULL,
    [DisplayOrder] int NOT NULL,
    [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
    [ActivityName] nvarchar(150) NOT NULL,
    [Purpose] nvarchar(500) NULL,
    [CareType] nvarchar(30) NOT NULL,
    [TargetMinutes] int NULL,
    [PerformerRole] nvarchar(20) NOT NULL,
    [IsRequired] bit NOT NULL,
    [ConditionCode] nvarchar(30) NULL,
    [Source] nvarchar(200) NULL,
    CONSTRAINT [PK_PackageActivities] PRIMARY KEY ([PackageActivityId]),
    CONSTRAINT [FK_PackageActivities_Packages] FOREIGN KEY ([PackageId]) REFERENCES [ServicePackages] ([PackageId])
);
GO


CREATE TABLE [ServiceRegistrations] (
    [RegistrationId] int NOT NULL IDENTITY,
    [ElderlyId] int NOT NULL,
    [PackageId] int NOT NULL,
    [StartDate] date NOT NULL,
    [EndDate] date NULL,
    [PriceAtPurchase] decimal(18,2) NOT NULL,
    [Status] nvarchar(30) NOT NULL DEFAULT N'Pending',
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [RegistrationCode] nvarchar(50) NOT NULL,
    [RegistrationType] nvarchar(30) NOT NULL,
    [MonthlyPattern] nvarchar(30) NULL,
    [RoomType] nvarchar(30) NOT NULL,
    [TotalDays] int NOT NULL,
    [SupportSurcharge] decimal(18,2) NOT NULL,
    [RoomSurcharge] decimal(18,2) NOT NULL,
    [TotalAmount] decimal(18,2) NOT NULL,
    [SelectedDatesJson] nvarchar(4000) NULL,
    [CancellationPolicyAcceptedAt] datetime2(0) NULL,
    [CancellationRequestedAt] datetime2(0) NULL,
    [CancellationReason] nvarchar(500) NULL,
    [CancellationFeeAmount] decimal(18,2) NOT NULL DEFAULT (0.0),
    [RefundAmount] decimal(18,2) NOT NULL DEFAULT (0.0),
    [RefundStatus] nvarchar(30) NOT NULL DEFAULT N'None',
    [RefundCompletedAt] datetime2(0) NULL,
    [RefundTransferReference] nvarchar(100) NULL,
    [RefundBankName] nvarchar(120) NULL,
    [RefundAccountName] nvarchar(120) NULL,
    [RefundAccountNumber] nvarchar(34) NULL,
    CONSTRAINT [PK_ServiceRegistrations] PRIMARY KEY ([RegistrationId]),
    CONSTRAINT [FK_ServiceRegistrations_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]),
    CONSTRAINT [FK_ServiceRegistrations_Package] FOREIGN KEY ([PackageId]) REFERENCES [ServicePackages] ([PackageId])
);
GO


CREATE TABLE [AbsenceReports] (
    [AbsenceId] int NOT NULL IDENTITY,
    [ElderlyId] int NOT NULL,
    [AbsenceDate] date NOT NULL,
    [Reason] nvarchar(500) NULL,
    [ReportedBy] int NOT NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_AbsenceReports] PRIMARY KEY ([AbsenceId]),
    CONSTRAINT [FK_AbsenceReports_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]) ON DELETE CASCADE,
    CONSTRAINT [FK_AbsenceReports_Users] FOREIGN KEY ([ReportedBy]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [AuditLogs] (
    [AuditLogId] bigint NOT NULL IDENTITY,
    [ActorUserId] int NULL,
    [Action] nvarchar(100) NOT NULL,
    [EntityName] nvarchar(100) NOT NULL,
    [EntityId] nvarchar(100) NULL,
    [Details] nvarchar(max) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_AuditLogs] PRIMARY KEY ([AuditLogId]),
    CONSTRAINT [FK_AuditLogs_Users] FOREIGN KEY ([ActorUserId]) REFERENCES [Users] ([UserId]) ON DELETE SET NULL
);
GO


CREATE TABLE [Conversations] (
    [ConversationId] int NOT NULL IDENTITY,
    [ElderlyId] int NOT NULL,
    [FamilyUserId] int NOT NULL,
    [StaffUserId] int NOT NULL,
    [IsClosed] bit NOT NULL DEFAULT CAST(0 AS bit),
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [UpdatedAt] datetime2(0) NULL,
    [LastMessageAt] datetime2(0) NULL,
    CONSTRAINT [PK_Conversations] PRIMARY KEY ([ConversationId]),
    CONSTRAINT [FK_Conversations_ElderlyMembers] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]),
    CONSTRAINT [FK_Conversations_FamilyUsers] FOREIGN KEY ([FamilyUserId]) REFERENCES [Users] ([UserId]),
    CONSTRAINT [FK_Conversations_StaffUsers] FOREIGN KEY ([StaffUserId]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [DailySchedulePlans] (
    [PlanId] int NOT NULL IDENTITY,
    [PlanDate] date NOT NULL,
    [Status] nvarchar(30) NOT NULL DEFAULT N'Draft',
    [ConfirmedAt] datetime2(0) NULL,
    [ConfirmedBy] int NULL,
    [TotalStaff] int NOT NULL,
    [TotalElderly] int NOT NULL,
    [Notes] nvarchar(1000) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [UpdatedAt] datetime2(0) NULL,
    CONSTRAINT [PK_DailySchedulePlans] PRIMARY KEY ([PlanId]),
    CONSTRAINT [FK_DailySchedulePlans_Users] FOREIGN KEY ([ConfirmedBy]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [FamilyMembers] (
    [FamilyMemberId] int NOT NULL IDENTITY,
    [UserId] int NOT NULL,
    [Address] nvarchar(500) NULL,
    [EmergencyContact] nvarchar(20) NULL,
    CONSTRAINT [PK_FamilyMembers] PRIMARY KEY ([FamilyMemberId]),
    CONSTRAINT [FK_FamilyMembers_Users] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [HomeHandovers] (
    [HandoverId] int NOT NULL IDENTITY,
    [ElderlyId] int NOT NULL,
    [HandoverDate] date NOT NULL,
    [Direction] nvarchar(20) NOT NULL,
    [HandedAt] datetime2(0) NOT NULL,
    [HandledBy] int NOT NULL,
    [Notes] nvarchar(300) NULL,
    [ConfirmStatus] nvarchar(20) NOT NULL DEFAULT N'Pending',
    [ConfirmDeadline] datetime2(0) NOT NULL,
    [ConfirmedAt] datetime2(0) NULL,
    [ConfirmedBy] int NULL,
    [DisputeReason] nvarchar(500) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_HomeHandovers] PRIMARY KEY ([HandoverId]),
    CONSTRAINT [FK_HomeHandovers_ConfirmedBy] FOREIGN KEY ([ConfirmedBy]) REFERENCES [Users] ([UserId]),
    CONSTRAINT [FK_HomeHandovers_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]) ON DELETE CASCADE,
    CONSTRAINT [FK_HomeHandovers_HandledBy] FOREIGN KEY ([HandledBy]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [IncidentDefinitions] (
    [DefinitionId] int NOT NULL IDENTITY,
    [Code] nvarchar(50) NOT NULL,
    [Name] nvarchar(150) NOT NULL,
    [Category] nvarchar(80) NOT NULL,
    [DefaultSeverity] nvarchar(30) NOT NULL DEFAULT N'Medium',
    [Criteria] nvarchar(1000) NULL,
    [FirstAidGuide] nvarchar(1000) NULL,
    [RequiresDoctorDecision] bit NOT NULL DEFAULT CAST(1 AS bit),
    [DisplayOrder] int NOT NULL DEFAULT 0,
    [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_IncidentDefinitions] PRIMARY KEY ([DefinitionId]),
    CONSTRAINT [UQ_IncidentDefinitions_Code] UNIQUE ([Code])
);
GO


CREATE TABLE [IncidentReports] (
    [IncidentId] int NOT NULL IDENTITY,
    [ElderlyId] int NOT NULL,
    [ReportedBy] int NOT NULL,
    [IncidentDefinitionId] int NULL,
    [IncidentType] nvarchar(100) NOT NULL,
    [Severity] nvarchar(30) NOT NULL,
    [Description] nvarchar(max) NOT NULL,
    [OccurredAt] datetime2(0) NOT NULL,
    [ReportedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [Status] nvarchar(30) NOT NULL DEFAULT N'Open',
    [ResolutionNotes] nvarchar(max) NULL,
    [ResolvedAt] datetime2(0) NULL,
    [IsSupplyConfirmed] bit NOT NULL DEFAULT CAST(0 AS bit),
    [HandledBy] int NULL,
    [HandlingActions] nvarchar(2000) NULL,
    [HospitalName] nvarchar(200) NULL,
    [HospitalTransferAt] datetime2(0) NULL,
    [HospitalEscort] nvarchar(200) NULL,
    [PhotoUrls] nvarchar(max) NULL,
    [SupplyChargeAmount] decimal(18,2) NOT NULL DEFAULT 0.0,
    [MedicalDecision] nvarchar(50) NULL,
    [DecisionBy] int NULL,
    [DecisionNotes] nvarchar(1500) NULL,
    [DecisionAt] datetime2(0) NULL,
    CONSTRAINT [PK_IncidentReports] PRIMARY KEY ([IncidentId]),
    CONSTRAINT [FK_IncidentReports_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]),
    CONSTRAINT [FK_IncidentReports_HandledBy] FOREIGN KEY ([HandledBy]) REFERENCES [Users] ([UserId]),
    CONSTRAINT [FK_IncidentReports_Definition] FOREIGN KEY ([IncidentDefinitionId]) REFERENCES [IncidentDefinitions] ([DefinitionId]) ON DELETE SET NULL,
    CONSTRAINT [FK_IncidentReports_DecisionBy] FOREIGN KEY ([DecisionBy]) REFERENCES [Users] ([UserId]),
    CONSTRAINT [FK_IncidentReports_Users] FOREIGN KEY ([ReportedBy]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [Notifications] (
    [NotificationId] int NOT NULL IDENTITY,
    [UserId] int NOT NULL,
    [Title] nvarchar(200) NOT NULL,
    [Message] nvarchar(max) NOT NULL,
    [NotificationType] nvarchar(50) NOT NULL,
    [RelatedEntityType] nvarchar(100) NULL,
    [RelatedEntityId] int NULL,
    [IsRead] bit NOT NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_Notifications] PRIMARY KEY ([NotificationId]),
    CONSTRAINT [FK_Notifications_Users] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [PasswordResetCodes] (
    [ResetId] int NOT NULL IDENTITY,
    [UserId] int NOT NULL,
    [CodeHash] nvarchar(64) NOT NULL,
    [ExpiresAt] datetime2(0) NOT NULL,
    [Attempts] int NOT NULL,
    [UsedAt] datetime2(0) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_PasswordResetCodes] PRIMARY KEY ([ResetId]),
    CONSTRAINT [FK_PasswordResetCodes_User] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE CASCADE
);
GO


CREATE TABLE [ServiceFeedbacks] (
    [FeedbackId] int NOT NULL IDENTITY,
    [ElderlyId] int NOT NULL,
    [FamilyUserId] int NOT NULL,
    [Month] date NOT NULL,
    [OverallRating] int NOT NULL,
    [CareRating] int NOT NULL,
    [MealRating] int NOT NULL,
    [AttitudeRating] int NOT NULL,
    [HygieneRating] int NOT NULL,
    [Comment] nvarchar(1000) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [UpdatedAt] datetime2(0) NULL,
    [AnswersJson] nvarchar(2000) NULL,
    [OverallScore] int NULL,
    [ExpectationPercent] int NULL,
    [Recommend] nvarchar(10) NULL,
    [BestThing] nvarchar(1000) NULL,
    [ImproveThing] nvarchar(1000) NULL,
    [RespondentRelation] nvarchar(50) NULL,
    CONSTRAINT [PK_ServiceFeedbacks] PRIMARY KEY ([FeedbackId]),
    CONSTRAINT [FK_ServiceFeedbacks_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]) ON DELETE CASCADE,
    CONSTRAINT [FK_ServiceFeedbacks_FamilyUser] FOREIGN KEY ([FamilyUserId]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [ShuttleRegistrations] (
    [RegistrationId] int NOT NULL IDENTITY,
    [ElderlyId] int NOT NULL,
    [RequestedBy] int NOT NULL,
    [PickupAddress] nvarchar(300) NOT NULL,
    [Direction] nvarchar(10) NOT NULL DEFAULT N'Both',
    [Notes] nvarchar(500) NULL,
    [Status] nvarchar(20) NOT NULL DEFAULT N'Pending',
    [ReviewedBy] int NULL,
    [ReviewedAt] datetime2(0) NULL,
    [ReviewNote] nvarchar(500) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [HasWheelchair] bit NOT NULL DEFAULT (CONVERT(bit, (0))),
    [NeedsBoardingAssistance] bit NOT NULL DEFAULT (CONVERT(bit, (0))),
    CONSTRAINT [PK_ShuttleRegistrations] PRIMARY KEY ([RegistrationId]),
    CONSTRAINT [FK_ShuttleRegistrations_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]) ON DELETE CASCADE,
    CONSTRAINT [FK_ShuttleRegistrations_RequestedBy] FOREIGN KEY ([RequestedBy]) REFERENCES [Users] ([UserId]),
    CONSTRAINT [FK_ShuttleRegistrations_ReviewedBy] FOREIGN KEY ([ReviewedBy]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [StaffProfiles] (
    [UserId] int NOT NULL,
    [Position] nvarchar(100) NULL,
    [Qualification] nvarchar(300) NULL,
    [StartDate] date NULL,
    [UpdatedAt] datetime2(0) NULL,
    CONSTRAINT [PK_StaffProfiles] PRIMARY KEY ([UserId]),
    CONSTRAINT [FK_StaffProfiles_Users] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE CASCADE
);
GO


CREATE TABLE [StaffRequests] (
    [RequestId] int NOT NULL IDENTITY,
    [StaffId] int NOT NULL,
    [RequestType] nvarchar(20) NOT NULL,
    [RequestDate] date NOT NULL,
    [SwapWithStaffId] int NULL,
    [Reason] nvarchar(500) NULL,
    [Status] nvarchar(20) NOT NULL DEFAULT N'Pending',
    [ReviewedBy] int NULL,
    [ReviewedAt] datetime2(0) NULL,
    [ReviewNote] nvarchar(500) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_StaffRequests] PRIMARY KEY ([RequestId]),
    CONSTRAINT [FK_StaffRequests_Reviewer] FOREIGN KEY ([ReviewedBy]) REFERENCES [Users] ([UserId]),
    CONSTRAINT [FK_StaffRequests_Staff] FOREIGN KEY ([StaffId]) REFERENCES [Users] ([UserId]),
    CONSTRAINT [FK_StaffRequests_SwapStaff] FOREIGN KEY ([SwapWithStaffId]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [StaffSchedules] (
    [ScheduleId] int NOT NULL IDENTITY,
    [StaffId] int NOT NULL,
    [WorkDate] date NOT NULL,
    [IsWorking] bit NOT NULL DEFAULT CAST(1 AS bit),
    [Availability] nvarchar(20) NOT NULL DEFAULT N'Working',
    [Note] nvarchar(500) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_StaffSchedules] PRIMARY KEY ([ScheduleId]),
    CONSTRAINT [FK_StaffSchedules_Users] FOREIGN KEY ([StaffId]) REFERENCES [Users] ([UserId]) ON DELETE CASCADE
);
GO


CREATE TABLE [UserRoles] (
    [UserId] int NOT NULL,
    [RoleId] int NOT NULL,
    CONSTRAINT [PK_UserRoles] PRIMARY KEY ([UserId], [RoleId]),
    CONSTRAINT [FK_UserRoles_Roles] FOREIGN KEY ([RoleId]) REFERENCES [Roles] ([RoleId]),
    CONSTRAINT [FK_UserRoles_Users] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [MedicationRecords] (
    [MedicationRecordId] int NOT NULL IDENTITY,
    [MedicationPlanId] int NOT NULL,
    [StaffId] int NULL,
    [ScheduledAt] datetime2(0) NOT NULL,
    [AdministeredDate] date NOT NULL,
    [AdministeredTime] time NOT NULL,
    [RecordedAt] datetime2(0) NULL,
    [Status] nvarchar(30) NOT NULL DEFAULT N'Pending',
    [Notes] nvarchar(1000) NULL,
    CONSTRAINT [PK_MedicationRecords] PRIMARY KEY ([MedicationRecordId]),
    CONSTRAINT [FK_MedicationRecords_Plans] FOREIGN KEY ([MedicationPlanId]) REFERENCES [MedicationPlans] ([MedicationPlanId]),
    CONSTRAINT [FK_MedicationRecords_Users] FOREIGN KEY ([StaffId]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [CareLogs] (
    [CareLogId] int NOT NULL IDENTITY,
    [ElderlyId] int NOT NULL,
    [StaffId] int NOT NULL,
    [RecordedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [CareType] nvarchar(50) NOT NULL,
    [Description] nvarchar(max) NOT NULL,
    [Notes] nvarchar(max) NULL,
    [Data] nvarchar(max) NULL,
    [BloodPressure] nvarchar(20) NULL,
    [BloodGlucose] decimal(5,2) NULL,
    [IsInternal] bit NOT NULL,
    [PackageActivityId] int NULL,
    CONSTRAINT [PK_CareLogs] PRIMARY KEY ([CareLogId]),
    CONSTRAINT [FK_CareLogs_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]),
    CONSTRAINT [FK_CareLogs_PackageActivities] FOREIGN KEY ([PackageActivityId]) REFERENCES [PackageActivities] ([PackageActivityId]),
    CONSTRAINT [FK_CareLogs_Users] FOREIGN KEY ([StaffId]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [AttendanceRecords] (
    [AttendanceId] int NOT NULL IDENTITY,
    [ElderlyId] int NOT NULL,
    [RegistrationId] int NULL,
    [AttendanceDate] date NOT NULL,
    [Status] nvarchar(30) NOT NULL DEFAULT N'Present',
    [CheckInTime] time NULL,
    [CheckOutTime] time NULL,
    [CheckInAt] datetime2 NULL,
    [CheckOutAt] datetime2 NULL,
    [CheckedInBy] int NULL,
    [CheckedOutBy] int NULL,
    [Notes] nvarchar(500) NULL,
    [CreatedAt] datetime2 NOT NULL DEFAULT ((sysdatetime())),
    [UpdatedAt] datetime2 NULL,
    [UpdatedBy] int NULL,
    [CorrectionReason] nvarchar(500) NULL,
    [PickupPersonId] int NULL,
    CONSTRAINT [PK_AttendanceRecords] PRIMARY KEY ([AttendanceId]),
    CONSTRAINT [FK_AttendanceRecords_CheckedInBy_Users] FOREIGN KEY ([CheckedInBy]) REFERENCES [Users] ([UserId]),
    CONSTRAINT [FK_AttendanceRecords_CheckedOutBy_Users] FOREIGN KEY ([CheckedOutBy]) REFERENCES [Users] ([UserId]),
    CONSTRAINT [FK_AttendanceRecords_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]),
    CONSTRAINT [FK_AttendanceRecords_PickupPerson] FOREIGN KEY ([PickupPersonId]) REFERENCES [AuthorizedPickupPersons] ([PickupPersonId]),
    CONSTRAINT [FK_AttendanceRecords_Registration] FOREIGN KEY ([RegistrationId]) REFERENCES [ServiceRegistrations] ([RegistrationId])
);
GO


CREATE TABLE [Invoices] (
    [InvoiceId] int NOT NULL IDENTITY,
    [RegistrationId] int NOT NULL,
    [InvoiceNo] nvarchar(50) NOT NULL,
    [InvoiceVatNo] nvarchar(50) NULL,
    [TotalAmount] decimal(18,2) NOT NULL,
    [Status] nvarchar(30) NOT NULL DEFAULT N'Pending',
    [IssuedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [DueAt] datetime2(0) NULL,
    CONSTRAINT [PK_Invoices] PRIMARY KEY ([InvoiceId]),
    CONSTRAINT [FK_Invoices_ServiceRegistrations] FOREIGN KEY ([RegistrationId]) REFERENCES [ServiceRegistrations] ([RegistrationId])
);
GO


CREATE TABLE [Messages] (
    [MessageId] int NOT NULL IDENTITY,
    [ConversationId] int NOT NULL,
    [SenderUserId] int NOT NULL,
    [Content] nvarchar(4000) NOT NULL,
    [SentAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [ReadAt] datetime2(0) NULL,
    CONSTRAINT [PK_Messages] PRIMARY KEY ([MessageId]),
    CONSTRAINT [FK_Messages_Conversations] FOREIGN KEY ([ConversationId]) REFERENCES [Conversations] ([ConversationId]) ON DELETE CASCADE,
    CONSTRAINT [FK_Messages_Users] FOREIGN KEY ([SenderUserId]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [DailyAttendanceForecasts] (
    [ForecastId] int NOT NULL IDENTITY,
    [PlanId] int NOT NULL,
    [ElderlyId] int NOT NULL,
    [AttendanceStatus] nvarchar(20) NOT NULL DEFAULT N'Attending',
    [Reason] nvarchar(500) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [UpdatedAt] datetime2(0) NULL,
    CONSTRAINT [PK_DailyAttendanceForecasts] PRIMARY KEY ([ForecastId]),
    CONSTRAINT [FK_DailyAttendanceForecast_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]) ON DELETE CASCADE,
    CONSTRAINT [FK_DailyAttendanceForecast_Plans] FOREIGN KEY ([PlanId]) REFERENCES [DailySchedulePlans] ([PlanId]) ON DELETE CASCADE
);
GO


CREATE TABLE [DailyCareGroups] (
    [GroupId] int NOT NULL IDENTITY,
    [PlanId] int NOT NULL,
    [GroupName] nvarchar(100) NOT NULL,
    [GroupType] nvarchar(20) NOT NULL DEFAULT N'Normal',
    [StaffId] int NULL,
    [MaxNormalCapacity] int NOT NULL DEFAULT 10,
    [MaxSupportCapacity] int NOT NULL DEFAULT 4,
    [Notes] nvarchar(500) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_DailyCareGroups] PRIMARY KEY ([GroupId]),
    CONSTRAINT [FK_DailyCareGroups_Plans] FOREIGN KEY ([PlanId]) REFERENCES [DailySchedulePlans] ([PlanId]) ON DELETE CASCADE,
    CONSTRAINT [FK_DailyCareGroups_Users] FOREIGN KEY ([StaffId]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [StaffCareAssignments] (
    [AssignmentId] int NOT NULL IDENTITY,
    [PlanId] int NOT NULL,
    [StaffId] int NOT NULL,
    [ElderlyId] int NOT NULL,
    [Notes] nvarchar(500) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    CONSTRAINT [PK_StaffCareAssignments] PRIMARY KEY ([AssignmentId]),
    CONSTRAINT [FK_StaffCareAssignments_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]),
    CONSTRAINT [FK_StaffCareAssignments_Plans] FOREIGN KEY ([PlanId]) REFERENCES [DailySchedulePlans] ([PlanId]) ON DELETE CASCADE,
    CONSTRAINT [FK_StaffCareAssignments_Users] FOREIGN KEY ([StaffId]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [ElderlyFamilyRelationships] (
    [ElderlyId] int NOT NULL,
    [FamilyMemberId] int NOT NULL,
    [Relationship] nvarchar(50) NOT NULL,
    [IsPrimaryContact] bit NOT NULL,
    [CanViewCareLogs] bit NOT NULL DEFAULT CAST(1 AS bit),
    [CanReceiveNotifications] bit NOT NULL DEFAULT CAST(1 AS bit),
    CONSTRAINT [PK_ElderlyFamilyRelationships] PRIMARY KEY ([ElderlyId], [FamilyMemberId]),
    CONSTRAINT [FK_EFR_ElderlyMembers] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]),
    CONSTRAINT [FK_EFR_FamilyMembers] FOREIGN KEY ([FamilyMemberId]) REFERENCES [FamilyMembers] ([FamilyMemberId])
);
GO


CREATE TABLE [SupplyTransactions] (
    [SupplyTransactionId] int NOT NULL IDENTITY,
    [IncidentId] int NULL,
    [UnitPrice] decimal(18,2) NULL,
    [SupplyId] int NOT NULL,
    [TransactionType] nvarchar(30) NOT NULL,
    [Quantity] decimal(18,2) NOT NULL,
    [OccurredAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [RecordedBy] int NOT NULL,
    [Notes] nvarchar(1000) NULL,
    CONSTRAINT [PK_SupplyTransactions] PRIMARY KEY ([SupplyTransactionId]),
    CONSTRAINT [FK_SupplyTransactions_IncidentReports] FOREIGN KEY ([IncidentId]) REFERENCES [IncidentReports] ([IncidentId]),
    CONSTRAINT [FK_SupplyTransactions_Supplies] FOREIGN KEY ([SupplyId]) REFERENCES [MedicalSupplies] ([SupplyId]),
    CONSTRAINT [FK_SupplyTransactions_Users] FOREIGN KEY ([RecordedBy]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [ServiceFeedbackStaffRatings] (
    [RatingId] int NOT NULL IDENTITY,
    [FeedbackId] int NOT NULL,
    [StaffId] int NOT NULL,
    [Stars] int NOT NULL,
    [Comment] nvarchar(500) NULL,
    [Tags] nvarchar(200) NULL,
    CONSTRAINT [PK_ServiceFeedbackStaffRatings] PRIMARY KEY ([RatingId]),
    CONSTRAINT [FK_ServiceFeedbackStaffRatings_Feedback] FOREIGN KEY ([FeedbackId]) REFERENCES [ServiceFeedbacks] ([FeedbackId]) ON DELETE CASCADE,
    CONSTRAINT [FK_ServiceFeedbackStaffRatings_Staff] FOREIGN KEY ([StaffId]) REFERENCES [Users] ([UserId])
);
GO


CREATE TABLE [CareLogPhotos] (
    [CareLogPhotoId] int NOT NULL IDENTITY,
    [CareLogId] int NOT NULL,
    [FileUrl] nvarchar(1000) NOT NULL,
    [UploadedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [MediaType] nvarchar(10) NOT NULL DEFAULT N'Image',
    [DurationSec] int NULL,
    [PublicId] nvarchar(300) NULL,
    CONSTRAINT [PK_CareLogPhotos] PRIMARY KEY ([CareLogPhotoId]),
    CONSTRAINT [FK_CareLogPhotos_CareLogs] FOREIGN KEY ([CareLogId]) REFERENCES [CareLogs] ([CareLogId])
);
GO


CREATE TABLE [Payments] (
    [PaymentId] int NOT NULL IDENTITY,
    [RegistrationId] int NOT NULL,
    [InvoiceId] int NULL,
    [Amount] decimal(18,2) NOT NULL,
    [PaymentMethod] nvarchar(100) NOT NULL,
    [PaymentStatus] nvarchar(30) NOT NULL DEFAULT N'Pending',
    [TransactionReference] nvarchar(200) NULL,
    [PaidAt] datetime2(0) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [InvoiceNo] nvarchar(50) NULL,
    [InvoiceVatNo] nvarchar(50) NULL,
    CONSTRAINT [PK_Payments] PRIMARY KEY ([PaymentId]),
    CONSTRAINT [FK_Payments_Invoices] FOREIGN KEY ([InvoiceId]) REFERENCES [Invoices] ([InvoiceId]),
    CONSTRAINT [FK_Payments_ServiceRegistrations] FOREIGN KEY ([RegistrationId]) REFERENCES [ServiceRegistrations] ([RegistrationId])
);
GO


CREATE TABLE [CareGroupMembers] (
    [GroupMemberId] int NOT NULL IDENTITY,
    [GroupId] int NOT NULL,
    [ElderlyId] int NOT NULL,
    [AssignedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [Notes] nvarchar(500) NULL,
    CONSTRAINT [PK_CareGroupMembers] PRIMARY KEY ([GroupMemberId]),
    CONSTRAINT [FK_CareGroupMembers_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]),
    CONSTRAINT [FK_CareGroupMembers_Groups] FOREIGN KEY ([GroupId]) REFERENCES [DailyCareGroups] ([GroupId]) ON DELETE CASCADE
);
GO


CREATE TABLE [AddServiceRegistrations] (
    [AddServiceRegistrationId] int NOT NULL IDENTITY,
    [AddServiceId] int NOT NULL,
    [ElderlyId] int NOT NULL,
    [FamilyUserId] int NOT NULL,
    [Status] nvarchar(20) NOT NULL DEFAULT N'Pending',
    [RequestNote] nvarchar(500) NULL,
    [CenterNote] nvarchar(500) NULL,
    [CreatedAt] datetime2(0) NOT NULL DEFAULT ((sysdatetime())),
    [ReviewedAt] datetime2(0) NULL,
    CONSTRAINT [PK_AddServiceRegistrations] PRIMARY KEY ([AddServiceRegistrationId]),
    CONSTRAINT [FK_AddServiceRegistrations_AddService] FOREIGN KEY ([AddServiceId]) REFERENCES [AddService] ([AddServiceId]),
    CONSTRAINT [FK_AddServiceRegistrations_Elderly] FOREIGN KEY ([ElderlyId]) REFERENCES [ElderlyMembers] ([ElderlyId]) ON DELETE CASCADE,
    CONSTRAINT [FK_AddServiceRegistrations_FamilyUser] FOREIGN KEY ([FamilyUserId]) REFERENCES [Users] ([UserId]),
    CONSTRAINT [CK_AddServiceRegistrations_Status] CHECK ([Status] IN (N'Pending', N'Approved', N'Rejected', N'Cancelled', N'Completed'))
);
GO


CREATE INDEX [IX_AddServiceRegistrations_Family_Created] ON [AddServiceRegistrations] ([FamilyUserId], [CreatedAt]);
GO


CREATE INDEX [IX_AddServiceRegistrations_Elderly_Status] ON [AddServiceRegistrations] ([ElderlyId], [Status]);
GO


CREATE INDEX [IX_AbsenceReports_ReportedBy] ON [AbsenceReports] ([ReportedBy]);
GO


CREATE UNIQUE INDEX [UQ_AbsenceReports_ElderlyDate] ON [AbsenceReports] ([ElderlyId], [AbsenceDate]);
GO


CREATE INDEX [IX_AttendanceRecords_CheckedInBy] ON [AttendanceRecords] ([CheckedInBy]);
GO


CREATE INDEX [IX_AttendanceRecords_CheckedOutBy] ON [AttendanceRecords] ([CheckedOutBy]);
GO


CREATE INDEX [IX_AttendanceRecords_Date] ON [AttendanceRecords] ([AttendanceDate]);
GO


CREATE INDEX [IX_AttendanceRecords_PickupPersonId] ON [AttendanceRecords] ([PickupPersonId]);
GO


CREATE INDEX [IX_AttendanceRecords_RegistrationId] ON [AttendanceRecords] ([RegistrationId]);
GO


CREATE UNIQUE INDEX [UX_AttendanceRecords_Elderly_Date] ON [AttendanceRecords] ([ElderlyId], [AttendanceDate]);
GO


CREATE INDEX [IX_AuditLogs_Actor_CreatedAt] ON [AuditLogs] ([ActorUserId], [CreatedAt]);
GO


CREATE INDEX [IX_AuditLogs_Entity_CreatedAt] ON [AuditLogs] ([EntityName], [EntityId], [CreatedAt]);
GO


CREATE INDEX [IX_AuthorizedPickupPersons_ElderlyId] ON [AuthorizedPickupPersons] ([ElderlyId]);
GO


CREATE INDEX [IX_CareGroupMembers_ElderlyId] ON [CareGroupMembers] ([ElderlyId]);
GO


CREATE INDEX [IX_CareGroupMembers_GroupId] ON [CareGroupMembers] ([GroupId]);
GO


CREATE UNIQUE INDEX [UQ_CareGroupMembers_Group_Elderly] ON [CareGroupMembers] ([GroupId], [ElderlyId]);
GO


CREATE INDEX [IX_CareLogPhotos_CareLogId] ON [CareLogPhotos] ([CareLogId]);
GO


CREATE INDEX [IX_CareLogs_ElderlyRecordedAt] ON [CareLogs] ([ElderlyId], [RecordedAt] DESC);
GO


CREATE INDEX [IX_CareLogs_PackageActivityId] ON [CareLogs] ([PackageActivityId]);
GO


CREATE INDEX [IX_CareLogs_StaffId] ON [CareLogs] ([StaffId]);
GO


CREATE INDEX [IX_Conversations_FamilyUserId] ON [Conversations] ([FamilyUserId]);
GO


CREATE INDEX [IX_Conversations_LastMessageAt] ON [Conversations] ([LastMessageAt]);
GO


CREATE INDEX [IX_Conversations_StaffUserId] ON [Conversations] ([StaffUserId]);
GO


CREATE UNIQUE INDEX [UQ_Conversations_Elderly_Family_Staff] ON [Conversations] ([ElderlyId], [FamilyUserId], [StaffUserId]);
GO


CREATE INDEX [IX_DailyAttendanceForecast_PlanId] ON [DailyAttendanceForecasts] ([PlanId]);
GO


CREATE INDEX [IX_DailyAttendanceForecasts_ElderlyId] ON [DailyAttendanceForecasts] ([ElderlyId]);
GO


CREATE UNIQUE INDEX [UQ_DailyAttendanceForecast_Plan_Elderly] ON [DailyAttendanceForecasts] ([PlanId], [ElderlyId]);
GO


CREATE INDEX [IX_DailyCareGroups_PlanId] ON [DailyCareGroups] ([PlanId]);
GO


CREATE INDEX [IX_DailyCareGroups_StaffId] ON [DailyCareGroups] ([StaffId]);
GO


CREATE INDEX [IX_DailySchedulePlans_ConfirmedBy] ON [DailySchedulePlans] ([ConfirmedBy]);
GO


CREATE UNIQUE INDEX [UQ_DailySchedulePlans_Date] ON [DailySchedulePlans] ([PlanDate]);
GO


CREATE INDEX [IX_ElderlyFamilyRelationships_FamilyMemberId] ON [ElderlyFamilyRelationships] ([FamilyMemberId]);
GO


CREATE UNIQUE INDEX [UQ_FamilyMembers_UserId] ON [FamilyMembers] ([UserId]);
GO


CREATE INDEX [IX_HomeHandovers_ConfirmedBy] ON [HomeHandovers] ([ConfirmedBy]);
GO


CREATE INDEX [IX_HomeHandovers_HandledBy] ON [HomeHandovers] ([HandledBy]);
GO


CREATE INDEX [IX_HomeHandovers_Status_Deadline] ON [HomeHandovers] ([ConfirmStatus], [ConfirmDeadline]);
GO


CREATE UNIQUE INDEX [UQ_HomeHandovers_Elderly_Date_Direction] ON [HomeHandovers] ([ElderlyId], [HandoverDate], [Direction]);
GO


CREATE INDEX [IX_IncidentReports_ElderlyId] ON [IncidentReports] ([ElderlyId]);
GO


CREATE INDEX [IX_IncidentReports_HandledBy] ON [IncidentReports] ([HandledBy]);
GO


CREATE INDEX [IX_IncidentReports_ReportedBy] ON [IncidentReports] ([ReportedBy]);
GO


CREATE INDEX [IX_IncidentReports_Status] ON [IncidentReports] ([Status]);
GO


CREATE INDEX [IX_Invoices_InvoiceNo] ON [Invoices] ([InvoiceNo]);
GO


CREATE UNIQUE INDEX [UQ_Invoices_RegistrationId] ON [Invoices] ([RegistrationId]);
GO


CREATE INDEX [IX_MedicationPlans_ElderlyId] ON [MedicationPlans] ([ElderlyId]);
GO


CREATE INDEX [IX_MedicationRecords_PlanScheduledAt] ON [MedicationRecords] ([MedicationPlanId], [ScheduledAt]);
GO


CREATE INDEX [IX_MedicationRecords_StaffId] ON [MedicationRecords] ([StaffId]);
GO


CREATE INDEX [IX_Messages_Conversation_SentAt] ON [Messages] ([ConversationId], [SentAt]);
GO


CREATE INDEX [IX_Messages_SenderUserId] ON [Messages] ([SenderUserId]);
GO


CREATE INDEX [IX_Notifications_UserReadCreated] ON [Notifications] ([UserId], [IsRead], [CreatedAt] DESC);
GO


CREATE INDEX [IX_PackageActivities_PackageId] ON [PackageActivities] ([PackageId]);
GO


CREATE INDEX [IX_PasswordResetCodes_User_Created] ON [PasswordResetCodes] ([UserId], [CreatedAt]);
GO


CREATE INDEX [IX_Payments_InvoiceId] ON [Payments] ([InvoiceId]);
GO


CREATE INDEX [IX_Payments_RegistrationId] ON [Payments] ([RegistrationId]);
GO


CREATE UNIQUE INDEX [UQ_Roles_RoleName] ON [Roles] ([RoleName]);
GO


CREATE INDEX [IX_ServiceFeedbacks_FamilyUserId] ON [ServiceFeedbacks] ([FamilyUserId]);
GO


CREATE INDEX [IX_ServiceFeedbacks_Month] ON [ServiceFeedbacks] ([Month]);
GO


CREATE UNIQUE INDEX [UQ_ServiceFeedbacks_Elderly_Family_Month] ON [ServiceFeedbacks] ([ElderlyId], [FamilyUserId], [Month]);
GO


CREATE INDEX [IX_ServiceFeedbackStaffRatings_StaffId] ON [ServiceFeedbackStaffRatings] ([StaffId]);
GO


CREATE UNIQUE INDEX [UQ_ServiceFeedbackStaffRatings_Feedback_Staff] ON [ServiceFeedbackStaffRatings] ([FeedbackId], [StaffId]);
GO


CREATE INDEX [IX_ServiceRegistrations_ElderlyId] ON [ServiceRegistrations] ([ElderlyId]);
GO


CREATE INDEX [IX_ServiceRegistrations_PackageId] ON [ServiceRegistrations] ([PackageId]);
GO


CREATE INDEX [IX_ServiceRegistrations_RefundStatus] ON [ServiceRegistrations] ([RefundStatus], [CancellationRequestedAt]);
GO


CREATE INDEX [IX_ShuttleRegistrations_Elderly_Status] ON [ShuttleRegistrations] ([ElderlyId], [Status]);
GO


CREATE INDEX [IX_ShuttleRegistrations_RequestedBy] ON [ShuttleRegistrations] ([RequestedBy]);
GO


CREATE INDEX [IX_ShuttleRegistrations_ReviewedBy] ON [ShuttleRegistrations] ([ReviewedBy]);
GO


CREATE INDEX [IX_StaffCareAssignments_ElderlyId] ON [StaffCareAssignments] ([ElderlyId]);
GO


CREATE INDEX [IX_StaffCareAssignments_Plan_Staff] ON [StaffCareAssignments] ([PlanId], [StaffId]);
GO


CREATE INDEX [IX_StaffCareAssignments_StaffId] ON [StaffCareAssignments] ([StaffId]);
GO


CREATE UNIQUE INDEX [UQ_StaffCareAssignments_Plan_Elderly] ON [StaffCareAssignments] ([PlanId], [ElderlyId]);
GO


CREATE INDEX [IX_StaffRequests_ReviewedBy] ON [StaffRequests] ([ReviewedBy]);
GO


CREATE INDEX [IX_StaffRequests_StaffDate] ON [StaffRequests] ([StaffId], [RequestDate]);
GO


CREATE INDEX [IX_StaffRequests_SwapWithStaffId] ON [StaffRequests] ([SwapWithStaffId]);
GO


CREATE INDEX [IX_StaffSchedules_StaffId] ON [StaffSchedules] ([StaffId]);
GO


CREATE INDEX [IX_StaffSchedules_WorkDate] ON [StaffSchedules] ([WorkDate]);
GO


CREATE UNIQUE INDEX [UQ_StaffSchedules_Staff_Date] ON [StaffSchedules] ([StaffId], [WorkDate]);
GO


CREATE INDEX [IX_SupplyTransactions_IncidentId] ON [SupplyTransactions] ([IncidentId]);
GO


CREATE INDEX [IX_SupplyTransactions_RecordedBy] ON [SupplyTransactions] ([RecordedBy]);
GO


CREATE INDEX [IX_SupplyTransactions_SupplyOccurredAt] ON [SupplyTransactions] ([SupplyId], [OccurredAt] DESC);
GO


CREATE INDEX [IX_UserRoles_RoleId] ON [UserRoles] ([RoleId]);
GO


CREATE UNIQUE INDEX [UQ_Users_Email] ON [Users] ([Email]);
GO



CREATE UNIQUE INDEX [UQ_AddService_Code] ON [AddService] ([Code]);
GO

CREATE INDEX [IX_AddService_Active_Order] ON [AddService] ([IsActive], [DisplayOrder]);
GO


PRINT N'=== Patch AttendanceRecords runtime columns ===';
GO
IF COL_LENGTH('dbo.AttendanceRecords', 'IsCheckInConfirmed') IS NULL
    ALTER TABLE dbo.AttendanceRecords ADD IsCheckInConfirmed BIT NOT NULL
        CONSTRAINT DF_Attendance_IsCheckInConfirmed DEFAULT (0);
IF COL_LENGTH('dbo.AttendanceRecords', 'IsDropoffConfirmationRequired') IS NULL
    ALTER TABLE dbo.AttendanceRecords ADD IsDropoffConfirmationRequired BIT NOT NULL
        CONSTRAINT DF_Attendance_IsDropoffConfirmationRequired DEFAULT (0);
GO

PRINT N'=== [5] Seed nền ===';
GO
BEGIN TRANSACTION;

------------------------------------------------------------
-- Roles
------------------------------------------------------------
SET IDENTITY_INSERT dbo.Roles ON;
INSERT INTO dbo.Roles (RoleId, RoleName, Description) VALUES
 (1, N'Admin', N'Quản trị viên toàn quyền hệ thống'),
 (2, N'Staff', N'Nhân viên chăm sóc và điều dưỡng'),
 (3, N'FamilyMember', N'Thành viên gia đình của người cao tuổi'),
 (4, N'Center', N'Quản lý trung tâm');
SET IDENTITY_INSERT dbo.Roles OFF;

------------------------------------------------------------
-- Users (password hashed PBKDF2)
------------------------------------------------------------
SET IDENTITY_INSERT dbo.Users ON;
INSERT INTO dbo.Users (UserId, Email, PasswordHash, FullName, PhoneNumber, IsActive, CreatedAt) VALUES
 (1, N'admin@daycare.com',  N'PBKDF2$100000$eJDDYmgwjQ6xvucLpGsiGg==$y+sO7PKoM8zpO8likQjo/INoFBHUBivXQYbgfVp7iCg=', N'Hệ Thống Quản Trị Viên', N'0901234567', 1, SYSUTCDATETIME()),
 (2, N'staff1@daycare.com', N'PBKDF2$100000$aEFPScB31ua0NQ66QFJ7UQ==$seIXnwDx6lZLAoo0p9NAdCtNg8Tfk+bLSrgXu7R19OI=',  N'Nguyễn Thị Lan (Staff 1)', N'0911000001', 1, SYSUTCDATETIME()),
 (3, N'staff2@daycare.com', N'PBKDF2$100000$aEFPScB31ua0NQ66QFJ7UQ==$seIXnwDx6lZLAoo0p9NAdCtNg8Tfk+bLSrgXu7R19OI=',  N'Trần Văn Minh (Staff 2)', N'0911000002', 1, SYSUTCDATETIME()),
 (4, N'family1@daycare.com',N'PBKDF2$100000$aEFPScB31ua0NQ66QFJ7UQ==$seIXnwDx6lZLAoo0p9NAdCtNg8Tfk+bLSrgXu7R19OI=',  N'Phạm Quốc Anh (Family 1)', N'0922000001', 1, SYSUTCDATETIME()),
 (5, N'family2@daycare.com',N'PBKDF2$100000$aEFPScB31ua0NQ66QFJ7UQ==$seIXnwDx6lZLAoo0p9NAdCtNg8Tfk+bLSrgXu7R19OI=',  N'Hoàng Thị Mai (Family 2)', N'0922000002', 1, SYSUTCDATETIME());
SET IDENTITY_INSERT dbo.Users OFF;

INSERT INTO dbo.UserRoles (UserId, RoleId) VALUES
 (1, 1), (2, 2), (3, 2), (4, 3), (5, 3);

INSERT INTO dbo.StaffProfiles (UserId, Position, Qualification, StartDate, UpdatedAt) VALUES
 (2, N'Điều dưỡng', N'Demo seed', DATEADD(YEAR, -2, CAST(SYSUTCDATETIME() AS date)), SYSUTCDATETIME()),
 (3, N'Nhân viên chăm sóc', N'Demo seed', DATEADD(YEAR, -1, CAST(SYSUTCDATETIME() AS date)), SYSUTCDATETIME());

------------------------------------------------------------
-- FamilyMembers
------------------------------------------------------------
SET IDENTITY_INSERT dbo.FamilyMembers ON;
INSERT INTO dbo.FamilyMembers (FamilyMemberId, UserId, Address, EmergencyContact) VALUES
 (1, 4, N'Cầu Giấy, Hà Nội', N'0922000001'),
 (2, 5, N'Thanh Xuân, Hà Nội', N'0922000002');
SET IDENTITY_INSERT dbo.FamilyMembers OFF;

------------------------------------------------------------
-- Packages (gói Cơ bản đủ để đăng ký)
------------------------------------------------------------
SET IDENTITY_INSERT dbo.ServicePackages ON;
INSERT INTO dbo.ServicePackages
 (PackageId, PackageName, Description, Price, BillingPeriod, IsActive, CreatedAt,
  PricePerDay, PriceMonth3Days, PriceMonthFullWeek, Highlights, IncludedServices,
  TargetAudience, PricingNote, TotalSlots, EndOfLifeRoomIncluded)
VALUES
 (1, N'Cơ bản',
  N'Dành cho người cao tuổi khỏe mạnh hoặc giảm nhẹ vận động.',
  6000000, N'Monthly', 1, SYSUTCDATETIME(),
  300000, 3300000, 6000000,
  N'Chăm sóc bán trú 07:00 – 17:00;3 bữa ăn;Theo dõi sức khỏe cơ bản',
  N'Bán trú tiêu chuẩn;Bữa ăn;Nhật ký theo dõi',
  N'Người cao tuổi tự chủ sinh hoạt', N'', 45, 0);
SET IDENTITY_INSERT dbo.ServicePackages OFF;

------------------------------------------------------------
-- 20 ElderlyMembers (1–10 staff1, 11–20 staff2)
------------------------------------------------------------
DECLARE @names TABLE (Id INT PRIMARY KEY, FullName NVARCHAR(150), Gender NVARCHAR(20), Birth DATE, Mobility NVARCHAR(50));
INSERT INTO @names VALUES
 (1,  N'Cụ Nguyễn Văn An',   N'Male',   '1945-03-12', N'Normal'),
 (2,  N'Cụ Trần Thị Bình',   N'Female', '1948-07-21', N'Normal'),
 (3,  N'Cụ Lê Văn Cường',    N'Male',   '1942-01-08', N'Support'),
 (4,  N'Cụ Phạm Thị Dung',   N'Female', '1950-11-03', N'Normal'),
 (5,  N'Cụ Hoàng Văn Em',    N'Male',   '1940-05-19', N'Support'),
 (6,  N'Cụ Vũ Thị Phương',   N'Female', '1952-09-27', N'Normal'),
 (7,  N'Cụ Đặng Văn Giang',  N'Male',   '1947-02-14', N'Normal'),
 (8,  N'Cụ Bùi Thị Hoa',     N'Female', '1944-12-01', N'Support'),
 (9,  N'Cụ Đỗ Văn Ích',      N'Male',   '1949-06-30', N'Normal'),
 (10, N'Cụ Ngô Thị Kim',     N'Female', '1951-04-18', N'Normal'),
 (11, N'Cụ Dương Văn Long',  N'Male',   '1943-08-09', N'Support'),
 (12, N'Cụ Lý Thị My',       N'Female', '1953-10-22', N'Normal'),
 (13, N'Cụ Phan Văn Nam',    N'Male',   '1946-03-05', N'Normal'),
 (14, N'Cụ Tô Thị Oanh',     N'Female', '1941-07-16', N'Support'),
 (15, N'Cụ Cao Văn Phúc',    N'Male',   '1954-01-28', N'Normal'),
 (16, N'Cụ Hà Thị Quyên',    N'Female', '1948-05-11', N'Normal'),
 (17, N'Cụ Mai Văn Sơn',     N'Male',   '1945-09-02', N'Support'),
 (18, N'Cụ Trịnh Thị Tâm',   N'Female', '1950-12-25', N'Normal'),
 (19, N'Cụ Lương Văn Uy',    N'Male',   '1942-04-07', N'Normal'),
 (20, N'Cụ Đinh Thị Vân',    N'Female', '1949-08-15', N'Normal');

SET IDENTITY_INSERT dbo.ElderlyMembers ON;
INSERT INTO dbo.ElderlyMembers
 (ElderlyId, FullName, DateOfBirth, Gender, Address, EmergencyContactName, EmergencyContactPhone,
  MobilityStatus, CareNotes, IsActive, CreatedAt)
SELECT
 n.Id, n.FullName, n.Birth, n.Gender,
 CASE WHEN n.Id <= 10 THEN N'Cầu Giấy, Hà Nội' ELSE N'Thanh Xuân, Hà Nội' END,
 CASE WHEN n.Id <= 10 THEN N'Phạm Quốc Anh (Family 1)' ELSE N'Hoàng Thị Mai (Family 2)' END,
 CASE WHEN n.Id <= 10 THEN N'0922000001' ELSE N'0922000002' END,
 n.Mobility,
 N'[DEV_SEED] NCT demo scenario 2 staff x 20',
 1, SYSUTCDATETIME()
FROM @names n;
SET IDENTITY_INSERT dbo.ElderlyMembers OFF;

------------------------------------------------------------
-- Family links
------------------------------------------------------------
INSERT INTO dbo.ElderlyFamilyRelationships
 (ElderlyId, FamilyMemberId, Relationship, IsPrimaryContact, CanViewCareLogs, CanReceiveNotifications)
SELECT ElderlyId, CASE WHEN ElderlyId <= 10 THEN 1 ELSE 2 END, N'Con', 1, 1, 1
FROM dbo.ElderlyMembers;

------------------------------------------------------------
-- ServiceRegistrations Confirmed (đủ check-in hôm nay)
------------------------------------------------------------
DECLARE @today DATE = CAST(DATEADD(HOUR, 7, SYSUTCDATETIME()) AS date);
DECLARE @start DATE = DATEADD(DAY, -14, @today);
DECLARE @end DATE = DATEADD(MONTH, 2, @today);

SET IDENTITY_INSERT dbo.ServiceRegistrations ON;
INSERT INTO dbo.ServiceRegistrations
 (RegistrationId, ElderlyId, PackageId, StartDate, EndDate, PriceAtPurchase, Status, CreatedAt,
  RegistrationCode, RegistrationType, MonthlyPattern, RoomType, TotalDays,
  SupportSurcharge, RoomSurcharge, TotalAmount)
SELECT
 e.ElderlyId, e.ElderlyId, 1, @start, @end, 6000000, N'Confirmed', SYSUTCDATETIME(),
 CONCAT(N'DEV-REG-', RIGHT(CONCAT('00', e.ElderlyId), 2)), N'monthly', N'full_week', N'large', 22,
 CASE WHEN e.MobilityStatus = N'Support' THEN 500000 ELSE 0 END, 0,
 6000000 + CASE WHEN e.MobilityStatus = N'Support' THEN 500000 ELSE 0 END
FROM dbo.ElderlyMembers e;
SET IDENTITY_INSERT dbo.ServiceRegistrations OFF;

PRINT N'=== [6] Phân công hôm nay ===';

------------------------------------------------------------
-- DailySchedulePlan hôm nay (VN) Published
------------------------------------------------------------
SET IDENTITY_INSERT dbo.DailySchedulePlans ON;
INSERT INTO dbo.DailySchedulePlans
 (PlanId, PlanDate, Status, ConfirmedAt, ConfirmedBy, TotalStaff, TotalElderly, Notes, CreatedAt, UpdatedAt)
VALUES
 (1, @today, N'Published', DATEADD(HOUR, 7, SYSUTCDATETIME()), 1, 2, 20,
  N'[DEV_SEED] Kế hoạch phân công hôm nay', SYSUTCDATETIME(), SYSUTCDATETIME());
SET IDENTITY_INSERT dbo.DailySchedulePlans OFF;

------------------------------------------------------------
-- StaffCareAssignments + CareGroups
------------------------------------------------------------
SET IDENTITY_INSERT dbo.StaffCareAssignments ON;
INSERT INTO dbo.StaffCareAssignments (AssignmentId, PlanId, StaffId, ElderlyId, Notes, CreatedAt)
SELECT ElderlyId, 1, CASE WHEN ElderlyId <= 10 THEN 2 ELSE 3 END,
       ElderlyId, N'[DEV_SEED]', SYSUTCDATETIME()
FROM dbo.ElderlyMembers;
SET IDENTITY_INSERT dbo.StaffCareAssignments OFF;

SET IDENTITY_INSERT dbo.DailyCareGroups ON;
INSERT INTO dbo.DailyCareGroups (GroupId, PlanId, GroupName, GroupType, StaffId, MaxNormalCapacity, MaxSupportCapacity, Notes, CreatedAt) VALUES
 (1, 1, N'Nhóm Staff 1', N'Normal', 2, 10, 4, N'[DEV_SEED]', SYSUTCDATETIME()),
 (2, 1, N'Nhóm Staff 2', N'Normal', 3, 10, 4, N'[DEV_SEED]', SYSUTCDATETIME());
SET IDENTITY_INSERT dbo.DailyCareGroups OFF;

INSERT INTO dbo.CareGroupMembers (GroupId, ElderlyId, AssignedAt, Notes)
SELECT CASE WHEN ElderlyId <= 10 THEN 1 ELSE 2 END, ElderlyId, SYSUTCDATETIME(), N'[DEV_SEED]'
FROM dbo.ElderlyMembers;

------------------------------------------------------------
-- Forecasts: staff1 1-8 Attending, 9-10 Absent; staff2 all Attending (chưa điểm danh)
------------------------------------------------------------
INSERT INTO dbo.DailyAttendanceForecasts (PlanId, ElderlyId, AttendanceStatus, Reason, CreatedAt)
SELECT 1, ElderlyId,
       CASE WHEN ElderlyId IN (9, 10) THEN N'Absent' ELSE N'Attending' END,
       CASE WHEN ElderlyId IN (9, 10) THEN N'Gia đình báo vắng (seed)' ELSE NULL END,
       SYSUTCDATETIME()
FROM dbo.ElderlyMembers;

PRINT N'=== [7-9] Attendance / Shuttle / Handover (staff1) ===';

------------------------------------------------------------
-- AuthorizedPickupPersons cho NCT 1–4 (gia đình tự đón)
------------------------------------------------------------
SET IDENTITY_INSERT dbo.AuthorizedPickupPersons ON;
INSERT INTO dbo.AuthorizedPickupPersons
 (PickupPersonId, ElderlyId, FullName, Relationship, PhoneNumber, IdCardLast4, IsActive, CreatedAt)
SELECT ElderlyId, ElderlyId, N'Phạm Quốc Anh', N'Con', N'0922000001', N'1234', 1, SYSUTCDATETIME()
FROM dbo.ElderlyMembers WHERE ElderlyId BETWEEN 1 AND 4;
SET IDENTITY_INSERT dbo.AuthorizedPickupPersons OFF;

------------------------------------------------------------
-- Shuttle approved cho NCT 5–8 (xe đưa đón)
------------------------------------------------------------
SET IDENTITY_INSERT dbo.ShuttleRegistrations ON;
INSERT INTO dbo.ShuttleRegistrations
 (RegistrationId, ElderlyId, RequestedBy, PickupAddress, Direction, Notes, Status,
  ReviewedBy, ReviewedAt, ReviewNote, CreatedAt, HasWheelchair, NeedsBoardingAssistance)
SELECT
 ElderlyId, ElderlyId, 4,
 N'Số ' + CAST(ElderlyId AS nvarchar(10)) + N' Cầu Giấy, Hà Nội',
 N'Both', N'[DEV_SEED] Xe đưa đón', N'Approved',
 1, SYSUTCDATETIME(), N'Duyệt seed', SYSUTCDATETIME(), 0, 0
FROM dbo.ElderlyMembers WHERE ElderlyId BETWEEN 5 AND 8;
SET IDENTITY_INSERT dbo.ShuttleRegistrations OFF;

------------------------------------------------------------
-- HomeHandovers: đón sáng (Pickup) Confirmed cho xe 5–8
------------------------------------------------------------
SET IDENTITY_INSERT dbo.HomeHandovers ON;
INSERT INTO dbo.HomeHandovers
 (HandoverId, ElderlyId, HandoverDate, Direction, HandedAt, HandledBy, Notes,
  ConfirmStatus, ConfirmDeadline, ConfirmedAt, ConfirmedBy, CreatedAt)
SELECT
 ElderlyId, ElderlyId, @today, N'Pickup',
 DATETIMEFROMPARTS(YEAR(@today), MONTH(@today), DAY(@today), 7, 10 + ElderlyId, 0, 0),
 2, N'[DEV_SEED] Đón tại nhà bằng xe',
 N'Confirmed',
 DATETIMEFROMPARTS(YEAR(@today), MONTH(@today), DAY(@today), 8, 0, 0, 0),
 DATETIMEFROMPARTS(YEAR(@today), MONTH(@today), DAY(@today), 7, 40, 0, 0),
 4, SYSUTCDATETIME()
FROM dbo.ElderlyMembers WHERE ElderlyId BETWEEN 5 AND 8;
SET IDENTITY_INSERT dbo.HomeHandovers OFF;

------------------------------------------------------------
-- Attendance hôm nay — staff1
-- 1–8 Present (đã check-in), 9–10 Absent
-- 1–4 gia đình tự đón: 1–2 đã checkout kèm PickupPerson; 3–4 còn Present
-- 5–8 xe: Present, chờ gia đình checkout xe
------------------------------------------------------------
DECLARE @ciBase datetime2 = DATETIMEFROMPARTS(YEAR(@today), MONTH(@today), DAY(@today), 7, 45, 0, 0);

SET IDENTITY_INSERT dbo.AttendanceRecords ON;

-- Present 1–8
INSERT INTO dbo.AttendanceRecords
 (AttendanceId, ElderlyId, RegistrationId, AttendanceDate, Status,
  CheckInTime, CheckOutTime, CheckInAt, CheckOutAt, CheckedInBy, CheckedOutBy,
  Notes, CreatedAt, PickupPersonId, IsCheckInConfirmed, IsDropoffConfirmationRequired)
SELECT
 e.ElderlyId, e.ElderlyId, e.ElderlyId, @today, N'Present',
 CAST(DATEADD(MINUTE, e.ElderlyId, @ciBase) AS time), NULL,
 DATEADD(MINUTE, e.ElderlyId, @ciBase), NULL,
 2, NULL,
 CASE
   WHEN e.ElderlyId BETWEEN 1 AND 4 THEN N'[DEV_SEED] Có mặt — gia đình tự đón'
   ELSE N'[DEV_SEED] Có mặt — xe đưa đón'
 END,
 SYSUTCDATETIME(), NULL, 1, 0
FROM dbo.ElderlyMembers e WHERE e.ElderlyId BETWEEN 1 AND 8;

-- Checkout mẫu NCT 1–2 (gia đình tự đón)
UPDATE dbo.AttendanceRecords
SET Status = N'CheckedOut',
    CheckOutAt = DATETIMEFROMPARTS(YEAR(@today), MONTH(@today), DAY(@today), 16, 30, 0, 0),
    CheckOutTime = '16:30:00',
    CheckedOutBy = 2,
    PickupPersonId = ElderlyId,
    Notes = N'[DEV_SEED] Checkout — gia đình tự đón'
WHERE ElderlyId IN (1, 2) AND AttendanceDate = @today;

-- Absent 9–10
INSERT INTO dbo.AttendanceRecords
 (AttendanceId, ElderlyId, RegistrationId, AttendanceDate, Status,
  CheckInTime, CheckOutTime, CheckInAt, CheckOutAt, CheckedInBy, CheckedOutBy,
  Notes, CreatedAt, PickupPersonId, IsCheckInConfirmed, IsDropoffConfirmationRequired)
SELECT
 e.ElderlyId, e.ElderlyId, e.ElderlyId, @today, N'Absent',
 NULL, NULL, NULL, NULL, 2, NULL,
 N'[DEV_SEED] Vắng mặt — gia đình báo nghỉ',
 SYSUTCDATETIME(), NULL, 0, 0
FROM dbo.ElderlyMembers e WHERE e.ElderlyId IN (9, 10);

SET IDENTITY_INSERT dbo.AttendanceRecords OFF;

-- AbsenceReports cho 9–10
INSERT INTO dbo.AbsenceReports (ElderlyId, AbsenceDate, Reason, ReportedBy, CreatedAt)
SELECT ElderlyId, @today, N'Ốm / việc gia đình (seed)', 4, SYSUTCDATETIME()
FROM dbo.ElderlyMembers WHERE ElderlyId IN (9, 10);

PRINT N'=== [10] Notifications + AuditLogs ===';

INSERT INTO dbo.Notifications (UserId, Title, Message, NotificationType, RelatedEntityType, RelatedEntityId, IsRead, CreatedAt)
VALUES
 (2, N'Phân công hôm nay', N'Staff 1 được phân 10 NCT (1–10). 8 có mặt, 2 vắng.', N'Assignment', N'DailySchedulePlan', 1, 0, SYSUTCDATETIME()),
 (3, N'Phân công hôm nay', N'Staff 2 được phân 10 NCT (11–20). Chưa điểm danh.', N'Assignment', N'DailySchedulePlan', 1, 0, SYSUTCDATETIME()),
 (4, N'Điểm danh', N'Cụ nhà bạn đã check-in / có lịch xe đưa đón hôm nay.', N'Attendance', N'AttendanceRecord', 1, 0, SYSUTCDATETIME()),
 (4, N'Báo vắng', N'Đã ghi nhận vắng cho NCT 9–10.', N'Absence', N'AbsenceReport', NULL, 0, SYSUTCDATETIME());

INSERT INTO dbo.AuditLogs (ActorUserId, Action, EntityName, EntityId, Details, CreatedAt)
VALUES
 (1, N'DEV_SEED_RESET', N'Database', N'DayCareElderlyDB', N'{"scenario":"2staff_20elderly","staff1":"1-10","staff2":"11-20"}', SYSUTCDATETIME()),
 (2, N'CHECK_IN_BATCH', N'AttendanceRecord', N'1-8', N'{"count":8,"source":"seed"}', SYSUTCDATETIME()),
 (2, N'MARK_ABSENT', N'AttendanceRecord', N'9-10', N'{"count":2,"source":"seed"}', SYSUTCDATETIME());

COMMIT TRANSACTION;

PRINT N'=== DONE ===';
PRINT N'admin@daycare.com / Admin@123456';
PRINT N'staff1@daycare.com / Demo@123456  -> NCT 1-10 (8 present, 2 absent; 4 family pickup, 4 shuttle)';
PRINT N'staff2@daycare.com / Demo@123456  -> NCT 11-20 (no attendance yet)';
PRINT N'family1@daycare.com / Demo@123456 -> NCT 1-10';
PRINT N'family2@daycare.com / Demo@123456 -> NCT 11-20';
GO
