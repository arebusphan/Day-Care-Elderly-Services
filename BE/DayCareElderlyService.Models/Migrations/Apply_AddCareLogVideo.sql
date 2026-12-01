-- Video trong care log: dùng chung bảng CareLogPhotos, phân biệt bằng MediaType (Image | Video)
-- PublicId: id file trên Cloudinary để xoá đúng file khi staff xoá ảnh / video
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.CareLogPhotos', N'MediaType') IS NULL
    ALTER TABLE dbo.CareLogPhotos ADD MediaType NVARCHAR(10) NOT NULL CONSTRAINT DF_CareLogPhotos_MediaType DEFAULT N'Image';
IF COL_LENGTH(N'dbo.CareLogPhotos', N'DurationSec') IS NULL
    ALTER TABLE dbo.CareLogPhotos ADD DurationSec INT NULL;
IF COL_LENGTH(N'dbo.CareLogPhotos', N'PublicId') IS NULL
    ALTER TABLE dbo.CareLogPhotos ADD PublicId NVARCHAR(300) NULL;

COMMIT TRANSACTION;
