using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.IncidentReport;
using DayCareElderlyService.BLL.Services.Interfaces;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Services;

public class IncidentDefinitionService : IIncidentDefinitionService
{
    private readonly AppDbContext _context;

    public IncidentDefinitionService(AppDbContext context)
    {
        _context = context;
    }

    public async Task<ApiResponse<List<IncidentDefinitionDto>>> GetAllAsync(
        bool includeInactive = false,
        string? category = null,
        string? severity = null,
        string? search = null)
    {
        await MedicalIncidentSchema.EnsureSchemaAndSeedAsync(_context);

        var query = _context.IncidentDefinitions.AsNoTracking().AsQueryable();

        if (!includeInactive)
        {
            query = query.Where(d => d.IsActive);
        }

        if (!string.IsNullOrWhiteSpace(category))
        {
            var cat = category.Trim();
            query = query.Where(d => d.Category == cat);
        }

        if (!string.IsNullOrWhiteSpace(severity))
        {
            var sev = severity.Trim();
            query = query.Where(d => d.DefaultSeverity == sev);
        }

        var items = await query
            .OrderBy(d => d.DisplayOrder)
            .ThenBy(d => d.DefinitionId)
            .ToListAsync();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            items = items.Where(d =>
                d.Name.ToLowerInvariant().Contains(term) ||
                d.Code.ToLowerInvariant().Contains(term) ||
                d.Category.ToLowerInvariant().Contains(term) ||
                (d.Criteria != null && d.Criteria.ToLowerInvariant().Contains(term)))
                .ToList();
        }

        return ApiResponse<List<IncidentDefinitionDto>>.Ok(items.Select(MapToDto).ToList(), "Lấy danh mục sự cố chuẩn thành công.");
    }

    public async Task<ApiResponse<IncidentDefinitionDto>> CreateAsync(int actorUserId, SaveIncidentDefinitionDto dto)
    {
        await MedicalIncidentSchema.EnsureSchemaAndSeedAsync(_context);

        var authError = await ValidateManagePermissionAsync(actorUserId);
        if (authError != null) return ApiResponse<IncidentDefinitionDto>.Fail(authError);

        var code = dto.Code.Trim().ToUpperInvariant().Replace(' ', '_');
        if (await _context.IncidentDefinitions.AnyAsync(d => d.Code == code))
        {
            return ApiResponse<IncidentDefinitionDto>.Fail($"Mã sự cố '{code}' đã tồn tại.");
        }

        var severity = dto.DefaultSeverity.Trim();
        if (!IncidentSeverities.All.Contains(severity))
        {
            return ApiResponse<IncidentDefinitionDto>.Fail($"Mức độ mặc định không hợp lệ. Chấp nhận: {string.Join(", ", IncidentSeverities.All)}");
        }

        var nextOrder = dto.DisplayOrder > 0
            ? dto.DisplayOrder
            : ((await _context.IncidentDefinitions.MaxAsync(d => (int?)d.DisplayOrder)) ?? 0) + 1;

        var entity = new IncidentDefinition
        {
            Code = code,
            Name = dto.Name.Trim(),
            Category = dto.Category.Trim(),
            DefaultSeverity = severity,
            Criteria = string.IsNullOrWhiteSpace(dto.Criteria) ? null : dto.Criteria.Trim(),
            FirstAidGuide = string.IsNullOrWhiteSpace(dto.FirstAidGuide) ? null : dto.FirstAidGuide.Trim(),
            RequiresDoctorDecision = dto.RequiresDoctorDecision,
            DisplayOrder = nextOrder,
            IsActive = true,
            CreatedAt = VietnamTime.Now
        };

        await _context.IncidentDefinitions.AddAsync(entity);
        await _context.SaveChangesAsync();

        await AuditLogWriter.WriteAsync(_context, actorUserId, "CREATE_INCIDENT_DEFINITION", nameof(IncidentDefinition), entity.DefinitionId.ToString(), new
        {
            entity.Code,
            entity.Name,
            entity.DefaultSeverity
        });

        return ApiResponse<IncidentDefinitionDto>.Ok(MapToDto(entity), "Thêm danh mục sự cố thành công.");
    }

    public async Task<ApiResponse<IncidentDefinitionDto>> UpdateAsync(int actorUserId, int definitionId, SaveIncidentDefinitionDto dto)
    {
        await MedicalIncidentSchema.EnsureSchemaAndSeedAsync(_context);

        var authError = await ValidateManagePermissionAsync(actorUserId);
        if (authError != null) return ApiResponse<IncidentDefinitionDto>.Fail(authError);

        var entity = await _context.IncidentDefinitions.FirstOrDefaultAsync(d => d.DefinitionId == definitionId);
        if (entity == null)
        {
            return ApiResponse<IncidentDefinitionDto>.Fail("Không tìm thấy định nghĩa sự cố.", new List<string> { "DEFINITION_NOT_FOUND" });
        }

        var code = dto.Code.Trim().ToUpperInvariant().Replace(' ', '_');
        if (await _context.IncidentDefinitions.AnyAsync(d => d.Code == code && d.DefinitionId != definitionId))
        {
            return ApiResponse<IncidentDefinitionDto>.Fail($"Mã sự cố '{code}' đã tồn tại.");
        }

        var severity = dto.DefaultSeverity.Trim();
        if (!IncidentSeverities.All.Contains(severity))
        {
            return ApiResponse<IncidentDefinitionDto>.Fail($"Mức độ mặc định không hợp lệ. Chấp nhận: {string.Join(", ", IncidentSeverities.All)}");
        }

        entity.Code = code;
        entity.Name = dto.Name.Trim();
        entity.Category = dto.Category.Trim();
        entity.DefaultSeverity = severity;
        entity.Criteria = string.IsNullOrWhiteSpace(dto.Criteria) ? null : dto.Criteria.Trim();
        entity.FirstAidGuide = string.IsNullOrWhiteSpace(dto.FirstAidGuide) ? null : dto.FirstAidGuide.Trim();
        entity.RequiresDoctorDecision = dto.RequiresDoctorDecision;
        if (dto.DisplayOrder > 0) entity.DisplayOrder = dto.DisplayOrder;

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, actorUserId, "UPDATE_INCIDENT_DEFINITION", nameof(IncidentDefinition), entity.DefinitionId.ToString(), new
        {
            entity.Code,
            entity.Name,
            entity.DefaultSeverity
        });

        return ApiResponse<IncidentDefinitionDto>.Ok(MapToDto(entity), "Cập nhật danh mục sự cố thành công.");
    }

    public async Task<ApiResponse<IncidentDefinitionDto>> ToggleStatusAsync(int actorUserId, int definitionId)
    {
        await MedicalIncidentSchema.EnsureSchemaAndSeedAsync(_context);

        var authError = await ValidateManagePermissionAsync(actorUserId);
        if (authError != null) return ApiResponse<IncidentDefinitionDto>.Fail(authError);

        var entity = await _context.IncidentDefinitions.FirstOrDefaultAsync(d => d.DefinitionId == definitionId);
        if (entity == null)
        {
            return ApiResponse<IncidentDefinitionDto>.Fail("Không tìm thấy định nghĩa sự cố.", new List<string> { "DEFINITION_NOT_FOUND" });
        }

        entity.IsActive = !entity.IsActive;
        await _context.SaveChangesAsync();

        var label = entity.IsActive ? "Đang áp dụng" : "Ngừng áp dụng";
        return ApiResponse<IncidentDefinitionDto>.Ok(MapToDto(entity), $"Đã chuyển trạng thái định nghĩa sự cố thành \"{label}\".");
    }

    private async Task<string?> ValidateManagePermissionAsync(int userId)
    {
        var user = await _context.Users
            .Include(u => u.Roles)
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.UserId == userId && u.IsActive);

        if (user == null)
        {
            return "Không tìm thấy thông tin tài khoản.";
        }

        var allowed = user.Roles.Any(r => r.RoleName == "Staff" || r.RoleName == "Center" || r.RoleName == "CenterManager" || r.RoleName == "Admin");
        return allowed ? null : "Bạn không có quyền thao tác với danh mục sự cố chuẩn.";
    }

    private static IncidentDefinitionDto MapToDto(IncidentDefinition d) => new()
    {
        DefinitionId = d.DefinitionId,
        Code = d.Code,
        Name = d.Name,
        Category = d.Category,
        DefaultSeverity = d.DefaultSeverity,
        Criteria = d.Criteria,
        FirstAidGuide = d.FirstAidGuide,
        RequiresDoctorDecision = d.RequiresDoctorDecision,
        DisplayOrder = d.DisplayOrder,
        IsActive = d.IsActive
    };
}
