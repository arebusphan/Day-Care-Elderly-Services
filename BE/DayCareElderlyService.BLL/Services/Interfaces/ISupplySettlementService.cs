using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.MedicalSupply;

namespace DayCareElderlyService.BLL.Services.Interfaces;

/// <summary>
/// Quản lý hàng chờ thanh toán vật tư y tế đã dùng cho người cao tuổi tại trung tâm.
/// </summary>
public interface ISupplySettlementService
{
    Task<ApiResponse<SupplySettlementBoardDto>> GetBoardAsync(DateOnly? date, bool includePreviousUnpaid = true, bool allDates = false, string? search = null);
    Task<ApiResponse<ElderlySupplySettlementGroupDto>> RecordDirectUsageAsync(int userId, RecordElderlySupplyUsageDto dto);
    Task<ApiResponse<ElderlySupplySettlementGroupDto>> ConfirmPaymentAsync(int userId, ConfirmSupplyPaymentDto dto);
}
