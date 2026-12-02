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

    // ── Phiếu v2 (tham khảo mẫu BYT 3869 + CAHPS Nursing Home Family) ──
    /// <summary>JSON {"a1":5,"a2":0,...}: điểm 1–5 từng câu, 0 = không áp dụng. Null = phiếu kiểu cũ.</summary>
    public string? AnswersJson { get; set; }
    /// <summary>Chấm chung cho trung tâm 0–10</summary>
    public int? OverallScore { get; set; }
    /// <summary>Dịch vụ đáp ứng bao nhiêu % mong đợi (0–100)</summary>
    public int? ExpectationPercent { get; set; }
    /// <summary>Có giới thiệu trung tâm cho người quen: Yes | Maybe | No</summary>
    public string? Recommend { get; set; }
    public string? BestThing { get; set; }
    public string? ImproveThing { get; set; }
    /// <summary>Quan hệ người đánh giá với cụ (lấy từ hồ sơ lúc gửi)</summary>
    public string? RespondentRelation { get; set; }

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
    /// <summary>Thẻ khen, phân cách bằng dấu phẩy (vd "Ân cần,Đúng giờ")</summary>
    public string? Tags { get; set; }

    public virtual ServiceFeedback Feedback { get; set; } = null!;
    public virtual User Staff { get; set; } = null!;
}
