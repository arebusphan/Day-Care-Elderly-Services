using System;
using System.Collections.Generic;

namespace DayCareElderlyService.Models.Entities;

public partial class CareLogPhoto
{
    public int CareLogPhotoId { get; set; }

    public int CareLogId { get; set; }

    public string FileUrl { get; set; } = null!;

    public DateTime UploadedAt { get; set; }

    /// <summary>"Image" | "Video" (video care log, xem Apply_AddCareLogVideo.sql)</summary>
    public string MediaType { get; set; } = "Image";

    /// <summary>Thời lượng video (giây), null với ảnh</summary>
    public int? DurationSec { get; set; }

    /// <summary>Public id trên Cloudinary để xoá đúng file (null với ảnh cũ)</summary>
    public string? PublicId { get; set; }

    public virtual CareLog CareLog { get; set; } = null!;
}
