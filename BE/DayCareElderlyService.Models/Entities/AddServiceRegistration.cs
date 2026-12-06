namespace DayCareElderlyService.Models.Entities;

/// <summary>Yêu cầu dịch vụ bổ sung của gia đình, gắn với một người cao tuổi cụ thể.</summary>
public class AddServiceRegistration
{
    public int AddServiceRegistrationId { get; set; }
    public int AddServiceId { get; set; }
    public int ElderlyId { get; set; }
    public int FamilyUserId { get; set; }
    public string Status { get; set; } = "Pending";
    public string? RequestNote { get; set; }
    public string? CenterNote { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? ReviewedAt { get; set; }

    public virtual AddService AddService { get; set; } = null!;
    public virtual ElderlyMember Elderly { get; set; } = null!;
    public virtual User FamilyUser { get; set; } = null!;
}
