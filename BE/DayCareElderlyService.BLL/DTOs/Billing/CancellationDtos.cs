using System.ComponentModel.DataAnnotations;

namespace DayCareElderlyService.BLL.DTOs.Billing;

public class CancellationQuoteDto
{
    public int RegistrationId { get; set; }
    public decimal TotalAmount { get; set; }
    public decimal UsedAmount { get; set; }
    public decimal CancellationFeeAmount { get; set; }
    public decimal RefundAmount { get; set; }
    public DateTime? NextServiceAt { get; set; }
    public DateTime? CancellationDeadline { get; set; }
    public bool IsLateCancellation { get; set; }
    public bool CanCancel { get; set; }
    public string RefundStatus { get; set; } = "None";
}

public class CancelServiceRegistrationDto
{
    public string? Reason { get; set; }
    public string? RefundBankName { get; set; }
    public string? RefundAccountName { get; set; }
    public string? RefundAccountNumber { get; set; }
}

public class CancellationResultDto : CancellationQuoteDto
{
    public string Message { get; set; } = string.Empty;
}

public class PendingRefundDto
{
    public int RegistrationId { get; set; }
    public string RegistrationCode { get; set; } = string.Empty;
    public string InvoiceNo { get; set; } = string.Empty;
    public string ElderlyName { get; set; } = string.Empty;
    public string PackageName { get; set; } = string.Empty;
    public string FamilyName { get; set; } = string.Empty;
    public string? FamilyPhone { get; set; }
    public decimal TotalAmount { get; set; }
    public decimal RefundAmount { get; set; }
    public decimal CancellationFeeAmount { get; set; }
    public DateTime CancellationRequestedAt { get; set; }
    public string? CancellationReason { get; set; }
    public string? RefundBankName { get; set; }
    public string? RefundAccountName { get; set; }
    public string? RefundAccountNumber { get; set; }
}

public class CompleteRefundDto
{
    [Required, StringLength(100, MinimumLength = 3)]
    public string TransferReference { get; set; } = string.Empty;
}
