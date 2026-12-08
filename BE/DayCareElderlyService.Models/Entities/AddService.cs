namespace DayCareElderlyService.Models.Entities;

/// <summary>Danh mục dịch vụ bổ sung hiển thị cho gia đình.</summary>
public class AddService
{
    public int AddServiceId { get; set; }
    public string Code { get; set; } = null!;
    public string ServiceName { get; set; } = null!;
    public string Category { get; set; } = null!;
    public string Description { get; set; } = null!;
    /// <summary>Danh sách nội dung chi tiết, lưu dạng JSON array.</summary>
    public string DetailsJson { get; set; } = "[]";
    public string TargetAudience { get; set; } = null!;
    public string PriceNote { get; set; } = null!;
    public decimal PriceAmount { get; set; }
    public string PriceUnit { get; set; } = "mỗi ngày";
    public int DisplayOrder { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; }
}
