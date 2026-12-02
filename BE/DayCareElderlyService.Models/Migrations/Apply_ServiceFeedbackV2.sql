-- Phiếu đánh giá dịch vụ v2: 16 câu theo 6 nhóm (A–F), điểm chung 0–10, % đáp ứng mong đợi,
-- có giới thiệu không, 2 câu ý kiến; thẻ khen nhân viên. Phiếu cũ giữ nguyên (các cột mới để NULL).
-- Chạy lại nhiều lần không sao.
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF COL_LENGTH('dbo.ServiceFeedbacks', 'AnswersJson') IS NULL
    ALTER TABLE dbo.ServiceFeedbacks ADD AnswersJson NVARCHAR(2000) NULL;
IF COL_LENGTH('dbo.ServiceFeedbacks', 'OverallScore') IS NULL
    ALTER TABLE dbo.ServiceFeedbacks ADD OverallScore INT NULL;
IF COL_LENGTH('dbo.ServiceFeedbacks', 'ExpectationPercent') IS NULL
    ALTER TABLE dbo.ServiceFeedbacks ADD ExpectationPercent INT NULL;
IF COL_LENGTH('dbo.ServiceFeedbacks', 'Recommend') IS NULL
    ALTER TABLE dbo.ServiceFeedbacks ADD Recommend NVARCHAR(10) NULL;
IF COL_LENGTH('dbo.ServiceFeedbacks', 'BestThing') IS NULL
    ALTER TABLE dbo.ServiceFeedbacks ADD BestThing NVARCHAR(1000) NULL;
IF COL_LENGTH('dbo.ServiceFeedbacks', 'ImproveThing') IS NULL
    ALTER TABLE dbo.ServiceFeedbacks ADD ImproveThing NVARCHAR(1000) NULL;
IF COL_LENGTH('dbo.ServiceFeedbacks', 'RespondentRelation') IS NULL
    ALTER TABLE dbo.ServiceFeedbacks ADD RespondentRelation NVARCHAR(50) NULL;
IF COL_LENGTH('dbo.ServiceFeedbackStaffRatings', 'Tags') IS NULL
    ALTER TABLE dbo.ServiceFeedbackStaffRatings ADD Tags NVARCHAR(200) NULL;

COMMIT TRANSACTION;
GO

IF OBJECT_ID(N'dbo.CK_ServiceFeedbacks_V2', N'C') IS NULL
    ALTER TABLE dbo.ServiceFeedbacks ADD CONSTRAINT CK_ServiceFeedbacks_V2 CHECK (
        (OverallScore IS NULL OR OverallScore BETWEEN 0 AND 10)
        AND (ExpectationPercent IS NULL OR ExpectationPercent BETWEEN 0 AND 100)
        AND (Recommend IS NULL OR Recommend IN (N'Yes', N'Maybe', N'No')));
GO
