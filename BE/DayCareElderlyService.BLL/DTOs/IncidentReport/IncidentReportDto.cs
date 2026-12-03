using System;

namespace DayCareElderlyService.BLL.DTOs.IncidentReport;

public class IncidentReportDto
{
    public int IncidentId { get; set; }
    public int ElderlyId { get; set; }
    public string ElderlyName { get; set; } = string.Empty;
    public int CenterId { get; set; }
    public string CenterName { get; set; } = string.Empty;
    public int ReportedBy { get; set; }
    public string ReportedByName { get; set; } = string.Empty;
    public string IncidentType { get; set; } = string.Empty;
    public string Severity { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public DateTime OccurredAt { get; set; }
    public DateTime ReportedAt { get; set; }
    public string Status { get; set; } = string.Empty;
    public string? ResolutionNotes { get; set; }
    public DateTime? ResolvedAt { get; set; }
    public bool IsSupplyConfirmed { get; set; }

    // Chi tiết xử lý (SRS 3.9.1, SR-33)
    public int? HandledBy { get; set; }
    public string? HandledByName { get; set; }
    public string? HandlingActions { get; set; }
    public string? HospitalName { get; set; }
    public DateTime? HospitalTransferAt { get; set; }
    public string? HospitalEscort { get; set; }
    public List<string> PhotoUrls { get; set; } = new();

    /// <summary>Tổng phí vật tư tính riêng cho gia đình (F-14)</summary>
    public decimal SupplyChargeAmount { get; set; }

    // Danh mục sự cố chuẩn & Quyết định Bác sĩ / Y tế
    public int? IncidentDefinitionId { get; set; }
    public string? DefinitionCode { get; set; }
    public string? DefinitionCategory { get; set; }
    public string? DefinitionCriteria { get; set; }
    public string? FirstAidGuide { get; set; }
    public bool RequiresDoctorDecision { get; set; }

    public string? MedicalDecision { get; set; }
    public string? MedicalDecisionLabel { get; set; }
    public int? DecisionBy { get; set; }
    public string? DecisionByName { get; set; }
    public string? DecisionByPosition { get; set; }
    public string? DecisionNotes { get; set; }
    public DateTime? DecisionAt { get; set; }
}
