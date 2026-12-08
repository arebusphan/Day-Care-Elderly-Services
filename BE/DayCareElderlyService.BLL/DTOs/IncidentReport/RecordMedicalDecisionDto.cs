using System;
using System.ComponentModel.DataAnnotations;

namespace DayCareElderlyService.BLL.DTOs.IncidentReport;

public class RecordMedicalDecisionDto
{
    [Required(ErrorMessage = "Vui lòng chọn quyết định chuyên môn.")]
    [StringLength(50)]
    public string MedicalDecision { get; set; } = string.Empty;

    /// <summary>ID Bác sĩ / Nhân viên Y tế ra quyết định (null = người đang đăng nhập)</summary>
    public int? DecisionBy { get; set; }

    [StringLength(1500, ErrorMessage = "Y lệnh / ghi chú quyết định tối đa 1500 ký tự.")]
    public string? DecisionNotes { get; set; }

    /// <summary>Đánh giá lại mức độ (tùy chọn)</summary>
    public string? Severity { get; set; }

    [StringLength(2000, ErrorMessage = "Hướng dẫn xử lý tối đa 2000 ký tự.")]
    public string? HandlingActions { get; set; }

    [StringLength(200, ErrorMessage = "Tên bệnh viện tối đa 200 ký tự.")]
    public string? HospitalName { get; set; }

    public DateTime? HospitalTransferAt { get; set; }

    [StringLength(200, ErrorMessage = "Người đi cùng tối đa 200 ký tự.")]
    public string? HospitalEscort { get; set; }

    /// <summary>Trạng thái mới sau quyết định (Open | InProgress | Resolved)</summary>
    public string? NextStatus { get; set; }
}

public class MedicalStaffOptionDto
{
    public int UserId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Position { get; set; } = string.Empty;
    public string? Qualification { get; set; }
    public bool IsDoctor { get; set; }
    public bool IsMedicalDecisionMaker { get; set; }
    public string RoleLabel { get; set; } = string.Empty;
}

public class ElderlyOptionDto
{
    public int ElderlyId { get; set; }
    public string MemberCode { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string MobilityStatus { get; set; } = "Normal";
    public string? Allergies { get; set; }
    public string? MedicalHistory { get; set; }
}

public class SupplyOptionDto
{
    public int SupplyId { get; set; }
    public string SupplyName { get; set; } = string.Empty;
    public string Unit { get; set; } = string.Empty;
    public decimal MinimumStock { get; set; }
    public decimal QuantityInStock { get; set; }
    public decimal UnitPrice { get; set; }
    public DateOnly? ExpiryDate { get; set; }
}
