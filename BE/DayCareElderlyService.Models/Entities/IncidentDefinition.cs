using System;
using System.Collections.Generic;

namespace DayCareElderlyService.Models.Entities;

/// <summary>
/// Danh mục sự cố chuẩn do Trung tâm / Bác sĩ định nghĩa để nhân viên đối chiếu mức độ & xử trí ban đầu.
/// </summary>
public class IncidentDefinition
{
    public int DefinitionId { get; set; }
    public string Code { get; set; } = null!;
    public string Name { get; set; } = null!;
    public string Category { get; set; } = null!;
    public string DefaultSeverity { get; set; } = "Medium";
    public string? Criteria { get; set; }
    public string? FirstAidGuide { get; set; }
    public bool RequiresDoctorDecision { get; set; } = true;
    public int DisplayOrder { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; }

    public virtual ICollection<IncidentReport> IncidentReports { get; set; } = new List<IncidentReport>();
}

public partial class IncidentReport
{
    public int? IncidentDefinitionId { get; set; }
    public string? MedicalDecision { get; set; }
    public int? DecisionBy { get; set; }
    public string? DecisionNotes { get; set; }
    public DateTime? DecisionAt { get; set; }

    public virtual IncidentDefinition? IncidentDefinition { get; set; }
    public virtual User? DecisionByNavigation { get; set; }
}
