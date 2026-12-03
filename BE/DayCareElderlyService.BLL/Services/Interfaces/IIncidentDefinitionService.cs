using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.IncidentReport;

namespace DayCareElderlyService.BLL.Services.Interfaces;

public interface IIncidentDefinitionService
{
    Task<ApiResponse<List<IncidentDefinitionDto>>> GetAllAsync(bool includeInactive = false, string? category = null, string? severity = null, string? search = null);
    Task<ApiResponse<IncidentDefinitionDto>> CreateAsync(int actorUserId, SaveIncidentDefinitionDto dto);
    Task<ApiResponse<IncidentDefinitionDto>> UpdateAsync(int actorUserId, int definitionId, SaveIncidentDefinitionDto dto);
    Task<ApiResponse<IncidentDefinitionDto>> ToggleStatusAsync(int actorUserId, int definitionId);
}
