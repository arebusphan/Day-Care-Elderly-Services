using System.ComponentModel.DataAnnotations;

namespace DayCareElderlyService.BLL.DTOs.IncidentReport;

public class IncidentDefinitionDto
{
    public int DefinitionId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string DefaultSeverity { get; set; } = "Medium";
    public string? Criteria { get; set; }
    public string? FirstAidGuide { get; set; }
    public bool RequiresDoctorDecision { get; set; }
    public int DisplayOrder { get; set; }
    public bool IsActive { get; set; }
}

public class SaveIncidentDefinitionDto
{
    [Required(ErrorMessage = "Vui lòng nhập mã sự cố chuẩn.")]
    [StringLength(50, ErrorMessage = "Mã sự cố tối đa 50 ký tự.")]
    public string Code { get; set; } = string.Empty;

    [Required(ErrorMessage = "Vui lòng nhập tên loại sự cố.")]
    [StringLength(150, ErrorMessage = "Tên loại sự cố tối đa 150 ký tự.")]
    public string Name { get; set; } = string.Empty;

    [Required(ErrorMessage = "Vui lòng nhập nhóm phân loại.")]
    [StringLength(80, ErrorMessage = "Nhóm phân loại tối đa 80 ký tự.")]
    public string Category { get; set; } = string.Empty;

    [Required(ErrorMessage = "Vui lòng chọn mức độ mặc định.")]
    public string DefaultSeverity { get; set; } = "Medium";

    [StringLength(1000, ErrorMessage = "Tiêu chí nhận biết tối đa 1000 ký tự.")]
    public string? Criteria { get; set; }

    [StringLength(1000, ErrorMessage = "Hướng dẫn sơ cứu tối đa 1000 ký tự.")]
    public string? FirstAidGuide { get; set; }

    public bool RequiresDoctorDecision { get; set; } = true;

    public int DisplayOrder { get; set; }
}
