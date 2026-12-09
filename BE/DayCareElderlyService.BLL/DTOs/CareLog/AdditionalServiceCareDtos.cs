using System.ComponentModel.DataAnnotations;

namespace DayCareElderlyService.BLL.DTOs.CareLog;

public class AdditionalServiceCareDto
{
    public int AddServiceId { get; set; }
    public string ServiceCode { get; set; } = string.Empty;
    public string ServiceName { get; set; } = string.Empty;
    public string RegistrationSource { get; set; } = string.Empty;
    public bool IsRecorded { get; set; }
    public int? CareLogId { get; set; }
    public DateTime? RecordedAt { get; set; }
    public string? Notes { get; set; }
    public decimal PriceAmount { get; set; }
    public string PriceUnit { get; set; } = string.Empty;
    public string? PaymentStatus { get; set; }
    public DateTime? PaymentConfirmedAt { get; set; }
}

public class ConfirmAdditionalServicePaymentDto
{
    [StringLength(500)]
    public string? Notes { get; set; }
}

public class RecordAdditionalServiceCareDto
{
    [Range(1, int.MaxValue)]
    public int AddServiceId { get; set; }

    [StringLength(1000)]
    public string? Notes { get; set; }
}
