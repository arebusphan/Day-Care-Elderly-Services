-- Gia đình đánh giá dịch vụ theo tháng + chấm sao nhân viên
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.ServiceFeedbacks', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ServiceFeedbacks (
        FeedbackId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ServiceFeedbacks PRIMARY KEY,
        ElderlyId INT NOT NULL,
        FamilyUserId INT NOT NULL,
        [Month] DATE NOT NULL,
        OverallRating INT NOT NULL,
        CareRating INT NOT NULL,
        MealRating INT NOT NULL,
        AttitudeRating INT NOT NULL,
        HygieneRating INT NOT NULL,
        Comment NVARCHAR(1000) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_ServiceFeedbacks_CreatedAt DEFAULT SYSDATETIME(),
        UpdatedAt DATETIME2(0) NULL,
        CONSTRAINT FK_ServiceFeedbacks_Elderly FOREIGN KEY (ElderlyId) REFERENCES dbo.ElderlyMembers (ElderlyId) ON DELETE CASCADE,
        CONSTRAINT FK_ServiceFeedbacks_FamilyUser FOREIGN KEY (FamilyUserId) REFERENCES dbo.Users (UserId),
        CONSTRAINT CK_ServiceFeedbacks_Ratings CHECK (
            OverallRating BETWEEN 1 AND 5 AND CareRating BETWEEN 1 AND 5 AND MealRating BETWEEN 1 AND 5
            AND AttitudeRating BETWEEN 1 AND 5 AND HygieneRating BETWEEN 1 AND 5)
    );
    CREATE UNIQUE INDEX UQ_ServiceFeedbacks_Elderly_Family_Month ON dbo.ServiceFeedbacks (ElderlyId, FamilyUserId, [Month]);
    CREATE INDEX IX_ServiceFeedbacks_Month ON dbo.ServiceFeedbacks ([Month]);
END

IF OBJECT_ID(N'dbo.ServiceFeedbackStaffRatings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ServiceFeedbackStaffRatings (
        RatingId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ServiceFeedbackStaffRatings PRIMARY KEY,
        FeedbackId INT NOT NULL,
        StaffId INT NOT NULL,
        Stars INT NOT NULL,
        Comment NVARCHAR(500) NULL,
        CONSTRAINT FK_ServiceFeedbackStaffRatings_Feedback FOREIGN KEY (FeedbackId) REFERENCES dbo.ServiceFeedbacks (FeedbackId) ON DELETE CASCADE,
        CONSTRAINT FK_ServiceFeedbackStaffRatings_Staff FOREIGN KEY (StaffId) REFERENCES dbo.Users (UserId),
        CONSTRAINT CK_ServiceFeedbackStaffRatings_Stars CHECK (Stars BETWEEN 1 AND 5)
    );
    CREATE UNIQUE INDEX UQ_ServiceFeedbackStaffRatings_Feedback_Staff ON dbo.ServiceFeedbackStaffRatings (FeedbackId, StaffId);
    CREATE INDEX IX_ServiceFeedbackStaffRatings_StaffId ON dbo.ServiceFeedbackStaffRatings (StaffId);
END

COMMIT TRANSACTION;
