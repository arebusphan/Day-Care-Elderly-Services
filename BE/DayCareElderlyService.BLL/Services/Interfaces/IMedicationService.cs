using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.CareLog;
using DayCareElderlyService.BLL.DTOs.Medication;

namespace DayCareElderlyService.BLL.Services.Interfaces;

public interface IMedicationService
{
    Task<ApiResponse<MedicationPlanDto>> CreatePlanAsync(int userId, int elderlyId, CreateMedicationPlanDto dto);
    Task<ApiResponse<List<MedicationPlanDto>>> GetPlansAsync(int userId, int elderlyId, bool? activeOnly);
    Task<ApiResponse<MedicationPlanDto>> UpdatePlanAsync(int userId, int planId, UpdateMedicationPlanDto dto);
    Task<ApiResponse<GenerateDosesResultDto>> GenerateDosesAsync(int userId, int planId, GenerateDosesDto dto);
    Task<ApiResponse<List<DoseDto>>> GetDoseHistoryAsync(int userId, DoseHistoryFilterDto filter);
    Task<ApiResponse<MedicationPlanDto>> UploadImageAsync(int userId, int planId, PhotoUploadFile file);
    Task<ApiResponse<MedicationPlanDto>> DeleteImageAsync(int userId, int planId);
}
