using System.ComponentModel.DataAnnotations;

namespace DayCareElderlyService.BLL.DTOs.MedicalSupply;

/// <summary>Ghi nhận vật tư y tế đã dùng trực tiếp cho người cao tuổi (ngoài sự cố)</summary>
public class RecordElderlySupplyUsageDto
{
    [Required(ErrorMessage = "Chọn người cao tuổi.")]
    public int ElderlyId { get; set; }

    [Required, MinLength(1, ErrorMessage = "Chọn ít nhất một vật tư.")]
    public List<SupplyUsageLineDto> Items { get; set; } = new();

    [StringLength(500, ErrorMessage = "Ghi chú tối đa 500 ký tự.")]
    public string? Notes { get; set; }
}

public class SupplyUsageLineDto
{
    [Required]
    public int SupplyId { get; set; }

    [Range(0.01, 100000, ErrorMessage = "Số lượng phải lớn hơn 0.")]
    public decimal Quantity { get; set; }
}

/// <summary>Staff xác nhận gia đình đã thanh toán các vật tư tại trung tâm</summary>
public class ConfirmSupplyPaymentDto
{
    [Required(ErrorMessage = "Thiếu mã người cao tuổi.")]
    public int ElderlyId { get; set; }

    [Required(ErrorMessage = "Thiếu ngày sử dụng.")]
    public DateOnly UsageDate { get; set; }

    /// <summary>Danh sách ID dòng vật tư trong phiếu chờ (để xác nhận đúng các mục đã hiển thị)</summary>
    public List<int>? TransactionIds { get; set; }

    /// <summary>Cash (tiền mặt tại quầy) | Transfer (chuyển khoản tại quầy)</summary>
    [StringLength(30)]
    public string? PaymentMethod { get; set; }

    [StringLength(500, ErrorMessage = "Ghi chú thanh toán tối đa 500 ký tự.")]
    public string? PaymentNote { get; set; }
}

public class ElderlySupplySettlementItemDto
{
    public int SupplyTransactionId { get; set; }
    public int SupplyId { get; set; }
    public string SupplyName { get; set; } = string.Empty;
    public string Unit { get; set; } = string.Empty;
    public decimal Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal Amount { get; set; }
    public string TransactionType { get; set; } = string.Empty;
    public int? IncidentId { get; set; }
    public string? IncidentType { get; set; }
    public DateTime OccurredAt { get; set; }
    public string RecordedByName { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public string PaymentStatus { get; set; } = string.Empty;
}

public class ElderlySupplySettlementGroupDto
{
    public string GroupKey { get; set; } = string.Empty;
    public int ElderlyId { get; set; }
    public string MemberCode { get; set; } = string.Empty;
    public string ElderlyName { get; set; } = string.Empty;
    public DateOnly UsageDate { get; set; }
    public string PaymentStatus { get; set; } = string.Empty;
    public decimal TotalAmount { get; set; }
    public int TotalItemsCount { get; set; }
    public List<int> TransactionIds { get; set; } = new();
    public DateTime? SettledAt { get; set; }
    public string? SettledByName { get; set; }
    public string? PaymentMethod { get; set; }
    public string? PaymentNote { get; set; }
    public List<ElderlySupplySettlementItemDto> Items { get; set; } = new();
}

public class SupplySettlementSummaryDto
{
    public DateOnly Date { get; set; }
    public int PendingGroupsCount { get; set; }
    public decimal PendingTotalAmount { get; set; }
    public int CompletedGroupsCount { get; set; }
    public decimal CompletedTotalAmount { get; set; }
}

public class SupplySettlementBoardDto
{
    public SupplySettlementSummaryDto Summary { get; set; } = new();
    public List<ElderlySupplySettlementGroupDto> PendingGroups { get; set; } = new();
    public List<ElderlySupplySettlementGroupDto> CompletedGroups { get; set; } = new();
}
