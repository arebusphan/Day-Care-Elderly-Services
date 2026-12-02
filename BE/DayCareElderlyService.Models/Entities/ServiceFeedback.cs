namespace DayCareElderlyService.Models.Entities;

/// <summary>
/// Gia đình đánh giá dịch vụ theo tháng (mức độ hài lòng + các tiêu chí + nhận xét).
/// Mỗi (cụ, người nhà, tháng) một phiếu; sửa được trong tháng đó.
/// </summary>
public class ServiceFeedback
{
    public int FeedbackId { get; set; }
    public int ElderlyId { get; set; }
    public int FamilyUserId { get; set; }
    /// <summary>Ngày 1 của tháng được đánh giá</summary>
    public DateOnly Month { get; set; }
    /// <summary>Mức độ hài lòng chung 1–5</summary>
    public int OverallRating { get; set; }
    public int CareRating { get; set; }
    public int MealRating { get; set; }
    public int AttitudeRating { get; set; }
    public int HygieneRating { get; set; }
    public string? Comment { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }

    public virtual ElderlyMember Elderly { get; set; } = null!;
    public virtual User FamilyUser { get; set; } = null!;
    public virtual ICollection<ServiceFeedbackStaffRating> StaffRatings { get; set; } = new List<ServiceFeedbackStaffRating>();
}

/// <summary>Chấm sao từng nhân viên đã chăm cụ, đi kèm phiếu đánh giá tháng</summary>
public class ServiceFeedbackStaffRating
{
    public int RatingId { get; set; }
    public int FeedbackId { get; set; }
    public int StaffId { get; set; }
    public int Stars { get; set; }
    public string? Comment { get; set; }

    public virtual ServiceFeedback Feedback { get; set; } = null!;
    public virtual User Staff { get; set; } = null!;
}
