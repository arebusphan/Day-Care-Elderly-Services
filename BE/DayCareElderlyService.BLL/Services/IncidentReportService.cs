using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.IncidentReport;
using DayCareElderlyService.BLL.Services.Interfaces;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace DayCareElderlyService.BLL.Services;

public class IncidentReportService : IIncidentReportService
{
    private readonly AppDbContext _context;
    private readonly ILogger<IncidentReportService> _logger;

    public IncidentReportService(AppDbContext context, ILogger<IncidentReportService> logger)
    {
        _context = context;
        _logger = logger;
    }

    private async Task EnsureSchemasAsync()
    {
        await OperationsSchema.EnsureFeaturesAsync(_context);
        await MedicalIncidentSchema.EnsureSchemaAndSeedAsync(_context);
    }

    public async Task<ApiResponse<IncidentReportDto>> CreateIncidentAsync(int userId, CreateIncidentReportDto dto)
    {
        try
        {
            await EnsureSchemasAsync();

            var elderly = await _context.ElderlyMembers
                .AsNoTracking()
                .FirstOrDefaultAsync(e => e.ElderlyId == dto.ElderlyId);

            if (elderly == null)
            {
                return ApiResponse<IncidentReportDto>.Fail("Người cao tuổi không tồn tại.");
            }

            var creator = await _context.Users
                .Include(u => u.Roles)
                .Include(u => u.StaffProfile)
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.UserId == userId);

            var canOverrideSeverity = creator != null && creator.Roles.Any(r => r.RoleName == "Staff" || r.RoleName == "Center" || r.RoleName == "CenterManager" || r.RoleName == "Admin");

            IncidentDefinition? definition = null;
            if (dto.IncidentDefinitionId.HasValue)
            {
                definition = await _context.IncidentDefinitions
                    .AsNoTracking()
                    .FirstOrDefaultAsync(d => d.DefinitionId == dto.IncidentDefinitionId.Value);

                if (definition == null)
                {
                    return ApiResponse<IncidentReportDto>.Fail("Loại sự cố chuẩn được chọn không tồn tại.");
                }
            }
            else if (!string.IsNullOrWhiteSpace(dto.IncidentType))
            {
                var raw = dto.IncidentType.Trim();
                var upper = raw.ToUpperInvariant();
                definition = await _context.IncidentDefinitions
                    .AsNoTracking()
                    .FirstOrDefaultAsync(d => d.IsActive && (d.Code == upper || d.Name == raw));
            }

            var incidentType = !string.IsNullOrWhiteSpace(dto.IncidentType)
                ? dto.IncidentType.Trim()
                : definition?.Name ?? string.Empty;

            if (string.IsNullOrWhiteSpace(incidentType))
            {
                return ApiResponse<IncidentReportDto>.Fail("Vui lòng chọn sự cố theo danh mục hoặc nhập loại sự cố.");
            }

            string severity;
            if (definition != null && (!canOverrideSeverity || string.IsNullOrWhiteSpace(dto.Severity)))
            {
                severity = definition.DefaultSeverity;
            }
            else
            {
                severity = string.IsNullOrWhiteSpace(dto.Severity) ? IncidentSeverities.Medium : dto.Severity.Trim();
            }

            if (!IncidentSeverities.All.Contains(severity))
            {
                return ApiResponse<IncidentReportDto>.Fail($"Mức độ nghiêm trọng không hợp lệ. Chấp nhận: {string.Join(", ", IncidentSeverities.All)}");
            }

            var occurredAt = dto.OccurredAt ?? VietnamTime.Now;

            var incident = new IncidentReport
            {
                ElderlyId = dto.ElderlyId,
                ReportedBy = userId,
                IncidentDefinitionId = definition?.DefinitionId,
                IncidentType = incidentType,
                Severity = severity,
                Description = dto.Description.Trim(),
                OccurredAt = occurredAt,
                ReportedAt = VietnamTime.Now,
                Status = IncidentStatuses.Open,
                IsSupplyConfirmed = false
            };

            await _context.IncidentReports.AddAsync(incident);
            await _context.SaveChangesAsync();

            if (severity == IncidentSeverities.High || severity == IncidentSeverities.Critical || definition?.RequiresDoctorDecision == true)
            {
                await NotifyMedicalTeamAsync(userId, elderly.FullName, incidentType, severity, incident.Description, incident.IncidentId);
                await _context.SaveChangesAsync();
            }

            // Populate already-loaded navigations without extra DB roundtrips when possible
            incident.Elderly ??= elderly;
            if (creator != null) incident.ReportedByNavigation ??= creator;
            incident.IncidentDefinition ??= definition;
            if (OperationsSchema.IsSqlServerProvider(_context))
            {
                if (incident.Elderly == null) await _context.Entry(incident).Reference(i => i.Elderly).LoadAsync();
                if (incident.ReportedByNavigation == null) await _context.Entry(incident).Reference(i => i.ReportedByNavigation).LoadAsync();
                if (incident.IncidentDefinition == null && incident.IncidentDefinitionId.HasValue)
                    await _context.Entry(incident).Reference(i => i.IncidentDefinition).LoadAsync();
            }

            return ApiResponse<IncidentReportDto>.Ok(MapToDto(incident), "Tạo sự cố thành công.");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi khi tạo sự cố mới");
            return ApiResponse<IncidentReportDto>.Fail("Đã xảy ra lỗi hệ thống khi tạo sự cố.");
        }
    }

    public async Task<ApiResponse<PagedResult<IncidentReportDto>>> GetIncidentsPagedAsync(IncidentReportFilterDto filter)
    {
        try
        {
            await EnsureSchemasAsync();

            var query = _context.IncidentReports
                .Include(i => i.Elderly)
                .Include(i => i.ReportedByNavigation)
                .Include(i => i.HandledByNavigation)
                .Include(i => i.IncidentDefinition)
                .Include(i => i.DecisionByNavigation).ThenInclude(u => u!.StaffProfile)
                .AsNoTracking();

            if (filter.ElderlyId.HasValue)
            {
                query = query.Where(i => i.ElderlyId == filter.ElderlyId.Value);
            }

            if (!string.IsNullOrWhiteSpace(filter.Status))
            {
                query = query.Where(i => i.Status == filter.Status.Trim());
            }

            if (!string.IsNullOrWhiteSpace(filter.Severity))
            {
                query = query.Where(i => i.Severity == filter.Severity.Trim());
            }

            if (!string.IsNullOrWhiteSpace(filter.MedicalDecision))
            {
                var decisionFilter = filter.MedicalDecision.Trim();
                if (decisionFilter.Equals("PENDING", StringComparison.OrdinalIgnoreCase))
                {
                    query = query.Where(i =>
                        (i.MedicalDecision == MedicalDecisions.TransferHospital || !string.IsNullOrWhiteSpace(i.HospitalName))
                        && !i.DecisionBy.HasValue);
                }
                else if (decisionFilter.Equals("APPROVED", StringComparison.OrdinalIgnoreCase))
                {
                    query = query.Where(i => i.MedicalDecision == MedicalDecisions.TransferHospital && i.DecisionBy.HasValue);
                }
                else
                {
                    query = query.Where(i => i.MedicalDecision == decisionFilter);
                }
            }

            if (filter.IsSupplyConfirmed.HasValue)
            {
                query = query.Where(i => i.IsSupplyConfirmed == filter.IsSupplyConfirmed.Value);
            }

            if (filter.FromDate.HasValue)
            {
                query = query.Where(i => i.OccurredAt >= filter.FromDate.Value);
            }

            if (filter.ToDate.HasValue)
            {
                query = query.Where(i => i.OccurredAt <= filter.ToDate.Value);
            }

            if (!string.IsNullOrWhiteSpace(filter.Search))
            {
                var term = filter.Search.Trim().ToLower();
                query = query.Where(i => i.Description.ToLower().Contains(term)
                                      || i.IncidentType.ToLower().Contains(term)
                                      || i.Elderly.FullName.ToLower().Contains(term)
                                      || (i.DecisionByNavigation != null && i.DecisionByNavigation.FullName.ToLower().Contains(term)));
            }

            var totalItems = await query.CountAsync();
            var pageNumber = filter.PageNumber < 1 ? 1 : filter.PageNumber;
            var pageSize = filter.PageSize < 1 ? 10 : (filter.PageSize > 100 ? 100 : filter.PageSize);

            var entities = await query
                .OrderByDescending(i => i.OccurredAt)
                .ThenByDescending(i => i.ReportedAt)
                .Skip((pageNumber - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync();

            var items = entities.Select(MapToDto).ToList();

            var pagedResult = new PagedResult<IncidentReportDto>(items, totalItems, pageNumber, pageSize);
            return ApiResponse<PagedResult<IncidentReportDto>>.Ok(pagedResult, "Lấy danh sách sự cố thành công.");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi khi lấy danh sách sự cố phân trang");
            return ApiResponse<PagedResult<IncidentReportDto>>.Fail("Đã xảy ra lỗi hệ thống khi lấy danh sách sự cố.");
        }
    }

    public async Task<ApiResponse<IncidentReportDto>> GetIncidentByIdAsync(int incidentId)
    {
        try
        {
            await EnsureSchemasAsync();

            var incident = await _context.IncidentReports
                .Include(i => i.Elderly)
                .Include(i => i.ReportedByNavigation)
                .Include(i => i.HandledByNavigation)
                .Include(i => i.IncidentDefinition)
                .Include(i => i.DecisionByNavigation).ThenInclude(u => u!.StaffProfile)
                .AsNoTracking()
                .FirstOrDefaultAsync(i => i.IncidentId == incidentId);

            if (incident == null)
            {
                return ApiResponse<IncidentReportDto>.Fail("Không tìm thấy sự cố.", new List<string> { "INCIDENT_NOT_FOUND" });
            }

            return ApiResponse<IncidentReportDto>.Ok(MapToDto(incident), "Lấy chi tiết sự cố thành công.");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi khi lấy chi tiết sự cố {IncidentId}", incidentId);
            return ApiResponse<IncidentReportDto>.Fail("Đã xảy ra lỗi hệ thống khi lấy chi tiết sự cố.");
        }
    }

    public async Task<ApiResponse<IncidentReportDto>> UpdateIncidentAsync(int incidentId, UpdateIncidentReportDto dto)
    {
        try
        {
            await EnsureSchemasAsync();
            var incident = await _context.IncidentReports
                .Include(i => i.Elderly)
                .Include(i => i.ReportedByNavigation)
                .Include(i => i.HandledByNavigation)
                .Include(i => i.IncidentDefinition)
                .Include(i => i.DecisionByNavigation).ThenInclude(u => u!.StaffProfile)
                .FirstOrDefaultAsync(i => i.IncidentId == incidentId);

            if (incident == null)
            {
                return ApiResponse<IncidentReportDto>.Fail("Không tìm thấy sự cố.", new List<string> { "INCIDENT_NOT_FOUND" });
            }

            var severity = string.IsNullOrWhiteSpace(dto.Severity) ? incident.Severity : dto.Severity.Trim();
            if (!IncidentSeverities.All.Contains(severity))
            {
                return ApiResponse<IncidentReportDto>.Fail($"Mức độ nghiêm trọng không hợp lệ. Chấp nhận: {string.Join(", ", IncidentSeverities.All)}");
            }

            IncidentDefinition? loadedDef = null;
            if (dto.IncidentDefinitionId.HasValue)
            {
                loadedDef = await _context.IncidentDefinitions
                    .AsNoTracking()
                    .FirstOrDefaultAsync(d => d.DefinitionId == dto.IncidentDefinitionId.Value);
                if (loadedDef == null)
                {
                    return ApiResponse<IncidentReportDto>.Fail("Loại sự cố chuẩn được chọn không tồn tại.");
                }
                incident.IncidentDefinitionId = loadedDef.DefinitionId;
            }

            incident.IncidentType = dto.IncidentType.Trim();
            incident.Severity = severity;
            incident.Description = dto.Description.Trim();
            if (dto.OccurredAt.HasValue)
            {
                incident.OccurredAt = dto.OccurredAt.Value;
            }
            if (dto.ResolutionNotes != null)
            {
                var (_, currentSup) = ParseResolutionNotes(incident.ResolutionNotes);
                incident.ResolutionNotes = FormatResolutionNotes(dto.ResolutionNotes.Trim(), currentSup);
            }

            // Chi tiết xử lý / chuyển viện (SRS 3.9.1) — chỉ ghi khi client gửi lên
            User? loadedHandler = null;
            if (dto.HandledBy.HasValue)
            {
                loadedHandler = await _context.Users
                    .AsNoTracking()
                    .FirstOrDefaultAsync(u => u.UserId == dto.HandledBy.Value && u.IsActive
                        && u.Roles.Any(r => r.RoleName == "Staff" || r.RoleName == "Center" || r.RoleName == "CenterManager" || r.RoleName == "Admin"));
                if (loadedHandler == null)
                {
                    return ApiResponse<IncidentReportDto>.Fail("Người xử lý không hợp lệ.");
                }
                incident.HandledBy = dto.HandledBy.Value;
            }
            if (dto.HandlingActions != null) incident.HandlingActions = NullIfBlank(dto.HandlingActions);
            if (dto.HospitalName != null) incident.HospitalName = NullIfBlank(dto.HospitalName);
            if (dto.HospitalEscort != null) incident.HospitalEscort = NullIfBlank(dto.HospitalEscort);
            if (dto.HospitalTransferAt.HasValue) incident.HospitalTransferAt = dto.HospitalTransferAt.Value;
            if (incident.OccurredAt > VietnamTime.Now.AddMinutes(1))
            {
                return ApiResponse<IncidentReportDto>.Fail("Thời điểm xảy ra không được ở tương lai (BR-81).");
            }

            // Lưu ý: Không cập nhật IsSupplyConfirmed qua API update thông thường
            await _context.SaveChangesAsync();
            if (loadedHandler != null) incident.HandledByNavigation = loadedHandler;
            if (loadedDef != null) incident.IncidentDefinition = loadedDef;
            if (OperationsSchema.IsSqlServerProvider(_context))
            {
                if (incident.HandledByNavigation == null && incident.HandledBy.HasValue)
                    await _context.Entry(incident).Reference(i => i.HandledByNavigation).LoadAsync();
                if (incident.IncidentDefinition == null && incident.IncidentDefinitionId.HasValue)
                    await _context.Entry(incident).Reference(i => i.IncidentDefinition).LoadAsync();
            }

            return ApiResponse<IncidentReportDto>.Ok(MapToDto(incident), "Cập nhật thông tin sự cố thành công.");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi khi cập nhật sự cố {IncidentId}", incidentId);
            return ApiResponse<IncidentReportDto>.Fail("Đã xảy ra lỗi hệ thống khi cập nhật sự cố.");
        }
    }

    public Task<ApiResponse<IncidentReportDto>> UpdateIncidentStatusAsync(int incidentId, UpdateIncidentStatusDto dto) =>
        UpdateIncidentStatusInternalAsync(null, incidentId, dto);

    public Task<ApiResponse<IncidentReportDto>> UpdateIncidentStatusAsync(int actorUserId, int incidentId, UpdateIncidentStatusDto dto) =>
        UpdateIncidentStatusInternalAsync(actorUserId, incidentId, dto);

    private async Task<ApiResponse<IncidentReportDto>> UpdateIncidentStatusInternalAsync(int? actorUserId, int incidentId, UpdateIncidentStatusDto dto)
    {
        try
        {
            await EnsureSchemasAsync();

            var incident = await _context.IncidentReports
                .Include(i => i.Elderly)
                .Include(i => i.ReportedByNavigation)
                .Include(i => i.HandledByNavigation)
                .Include(i => i.IncidentDefinition)
                .Include(i => i.DecisionByNavigation).ThenInclude(u => u!.StaffProfile)
                .FirstOrDefaultAsync(i => i.IncidentId == incidentId);

            if (incident == null)
            {
                return ApiResponse<IncidentReportDto>.Fail("Không tìm thấy sự cố.", new List<string> { "INCIDENT_NOT_FOUND" });
            }

            var validStatuses = new[] { IncidentStatuses.Open, IncidentStatuses.InProgress, IncidentStatuses.Resolved };
            var targetStatus = dto.Status.Trim();
            if (!validStatuses.Contains(targetStatus))
            {
                return ApiResponse<IncidentReportDto>.Fail($"Trạng thái không hợp lệ. Chấp nhận: {string.Join(", ", validStatuses)}");
            }

            if (targetStatus == IncidentStatuses.Resolved
                && (incident.MedicalDecision == MedicalDecisions.TransferHospital || !string.IsNullOrWhiteSpace(incident.HospitalName))
                && !incident.DecisionBy.HasValue)
            {
                return ApiResponse<IncidentReportDto>.Fail("Vui lòng chọn Bác sĩ duyệt chuyển viện trước khi hoàn tất sự cố.");
            }

            incident.Status = targetStatus;
            if (!string.IsNullOrWhiteSpace(dto.ResolutionNotes))
            {
                var (_, currentSup) = ParseResolutionNotes(incident.ResolutionNotes);
                incident.ResolutionNotes = FormatResolutionNotes(dto.ResolutionNotes.Trim(), currentSup);
            }

            if (targetStatus == IncidentStatuses.Resolved)
            {
                incident.ResolvedAt = VietnamTime.Now;
            }
            else if (targetStatus == IncidentStatuses.Open)
            {
                incident.ResolvedAt = null;
            }

            await _context.SaveChangesAsync();

            return ApiResponse<IncidentReportDto>.Ok(MapToDto(incident), "Cập nhật trạng thái sự cố thành công.");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi khi cập nhật trạng thái sự cố {IncidentId}", incidentId);
            return ApiResponse<IncidentReportDto>.Fail("Đã xảy ra lỗi hệ thống khi cập nhật trạng thái sự cố.");
        }
    }

    public async Task<ApiResponse<IncidentReportDto>> UpdateSupplyConfirmationAsync(int incidentId, UpdateSupplyConfirmationDto dto)
    {
        try
        {
            await EnsureSchemasAsync();
            var incident = await _context.IncidentReports
                .Include(i => i.Elderly)
                .Include(i => i.ReportedByNavigation)
                .Include(i => i.HandledByNavigation)
                .FirstOrDefaultAsync(i => i.IncidentId == incidentId);

            if (incident == null)
            {
                return ApiResponse<IncidentReportDto>.Fail("Không tìm thấy sự cố.", new List<string> { "INCIDENT_NOT_FOUND" });
            }

            incident.IsSupplyConfirmed = dto.IsSupplyConfirmed;
            if (!string.IsNullOrWhiteSpace(dto.Notes))
            {
                var (currentRes, _) = ParseResolutionNotes(incident.ResolutionNotes);
                incident.ResolutionNotes = FormatResolutionNotes(currentRes, dto.Notes.Trim());
            }

            await _context.SaveChangesAsync();

            var msg = dto.IsSupplyConfirmed
                ? "Đã xác nhận vật tư cho sự cố thành công."
                : "Đã hủy xác nhận vật tư cho sự cố.";

            return ApiResponse<IncidentReportDto>.Ok(MapToDto(incident), msg);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi khi cập nhật xác nhận vật tư cho sự cố {IncidentId}", incidentId);
            return ApiResponse<IncidentReportDto>.Fail("Đã xảy ra lỗi hệ thống khi cập nhật xác nhận vật tư.");
        }
    }

    public async Task<ApiResponse<bool>> DeleteIncidentAsync(int incidentId)
    {
        try
        {
            await EnsureSchemasAsync();
            var incident = await _context.IncidentReports.FirstOrDefaultAsync(i => i.IncidentId == incidentId);
            if (incident == null)
            {
                return ApiResponse<bool>.Fail("Không tìm thấy sự cố.", new List<string> { "INCIDENT_NOT_FOUND" });
            }

            if (incident.IsSupplyConfirmed)
            {
                return ApiResponse<bool>.Fail("Không thể xóa sự cố đã được xác nhận vật tư.", new List<string> { "SUPPLY_ALREADY_CONFIRMED" });
            }

            if (await _context.SupplyTransactions.AnyAsync(t => t.IncidentId == incident.IncidentId))
            {
                return ApiResponse<bool>.Fail("Không thể xóa sự cố đã ghi vật tư sử dụng (đã trừ kho).", new List<string> { "SUPPLY_ALREADY_CONFIRMED" });
            }

            _context.IncidentReports.Remove(incident);
            await _context.SaveChangesAsync();

            return ApiResponse<bool>.Ok(true, "Xóa sự cố thành công.");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi khi xóa sự cố {IncidentId}", incidentId);
            return ApiResponse<bool>.Fail("Đã xảy ra lỗi hệ thống khi xóa sự cố.");
        }
    }

    public async Task<ApiResponse<IncidentReportDto>> RecordMedicalDecisionAsync(int actorUserId, int incidentId, RecordMedicalDecisionDto dto)
    {
        try
        {
            await EnsureSchemasAsync();

            var actor = await _context.Users
                .Include(u => u.Roles)
                .Include(u => u.StaffProfile)
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.UserId == actorUserId && u.IsActive);

            if (actor == null)
            {
                return ApiResponse<IncidentReportDto>.Fail("Không xác định được tài khoản thực hiện.");
            }

            var actorIsValidRole = actor.Roles.Any(r => r.RoleName == "Staff" || r.RoleName == "Center" || r.RoleName == "CenterManager" || r.RoleName == "Admin");
            if (!actorIsValidRole)
            {
                return ApiResponse<IncidentReportDto>.Fail("Bạn không có quyền thao tác với sự cố.");
            }

            var decision = dto.MedicalDecision.Trim();
            if (!MedicalDecisions.All.Contains(decision))
            {
                return ApiResponse<IncidentReportDto>.Fail($"Quyết định không hợp lệ. Chấp nhận: {string.Join(", ", MedicalDecisions.All)}");
            }

            var incident = await _context.IncidentReports
                .Include(i => i.Elderly)
                .Include(i => i.ReportedByNavigation)
                .Include(i => i.HandledByNavigation)
                .Include(i => i.IncidentDefinition)
                .Include(i => i.DecisionByNavigation).ThenInclude(u => u!.StaffProfile)
                .FirstOrDefaultAsync(i => i.IncidentId == incidentId);

            if (incident == null)
            {
                return ApiResponse<IncidentReportDto>.Fail("Không tìm thấy sự cố.", new List<string> { "INCIDENT_NOT_FOUND" });
            }

            var isTransfer = decision == MedicalDecisions.TransferHospital;
            User decisionMaker = actor;

            if (isTransfer)
            {
                if (!dto.DecisionBy.HasValue)
                {
                    return ApiResponse<IncidentReportDto>.Fail("Vui lòng chọn Bác sĩ đồng ý duyệt chuyển viện.");
                }

                var selectedDoctor = await _context.Users
                    .Include(u => u.Roles)
                    .Include(u => u.StaffProfile)
                    .FirstOrDefaultAsync(u => u.UserId == dto.DecisionBy.Value && u.IsActive
                        && u.Roles.Any(r => r.RoleName == "Staff" || r.RoleName == "Center" || r.RoleName == "CenterManager" || r.RoleName == "Admin"));

                if (selectedDoctor == null)
                {
                    return ApiResponse<IncidentReportDto>.Fail("Bác sĩ được chọn không tồn tại hoặc đã ngừng hoạt động.");
                }

                if (!StaffTitles.IsHeadDoctor(selectedDoctor.StaffProfile?.Position))
                {
                    return ApiResponse<IncidentReportDto>.Fail("Chỉ Bác sĩ trưởng được duyệt chuyển viện.");
                }

                decisionMaker = selectedDoctor;
                incident.DecisionBy = selectedDoctor.UserId;
                incident.DecisionAt = VietnamTime.Now;
            }
            else
            {
                if (dto.DecisionBy.HasValue)
                {
                    var selectedUser = await _context.Users
                        .Include(u => u.StaffProfile)
                        .FirstOrDefaultAsync(u => u.UserId == dto.DecisionBy.Value && u.IsActive);
                    if (selectedUser != null) decisionMaker = selectedUser;
                }
                incident.DecisionBy = decisionMaker.UserId;
                incident.DecisionAt = VietnamTime.Now;
            }

            if (!string.IsNullOrWhiteSpace(dto.Severity))
            {
                var sev = dto.Severity.Trim();
                if (!IncidentSeverities.All.Contains(sev))
                {
                    return ApiResponse<IncidentReportDto>.Fail($"Mức độ nghiêm trọng không hợp lệ. Chấp nhận: {string.Join(", ", IncidentSeverities.All)}");
                }
                incident.Severity = sev;
            }

            incident.MedicalDecision = decision;
            incident.DecisionNotes = NullIfBlank(dto.DecisionNotes ?? string.Empty);
            incident.HandledBy ??= actor.UserId;

            if (dto.HandlingActions != null) incident.HandlingActions = NullIfBlank(dto.HandlingActions);
            if (dto.HospitalName != null) incident.HospitalName = NullIfBlank(dto.HospitalName);
            if (dto.HospitalEscort != null) incident.HospitalEscort = NullIfBlank(dto.HospitalEscort);
            if (dto.HospitalTransferAt.HasValue) incident.HospitalTransferAt = dto.HospitalTransferAt.Value;

            if (!string.IsNullOrWhiteSpace(dto.NextStatus))
            {
                var nextStatus = dto.NextStatus.Trim();
                if (nextStatus != IncidentStatuses.Open && nextStatus != IncidentStatuses.InProgress && nextStatus != IncidentStatuses.Resolved)
                {
                    return ApiResponse<IncidentReportDto>.Fail("Trạng thái tiếp theo không hợp lệ.");
                }
                incident.Status = nextStatus;
                incident.ResolvedAt = nextStatus == IncidentStatuses.Resolved ? VietnamTime.Now : (nextStatus == IncidentStatuses.Open ? null : incident.ResolvedAt);
            }
            else if (incident.Status == IncidentStatuses.Open)
            {
                incident.Status = IncidentStatuses.InProgress;
            }

            await _context.SaveChangesAsync();
            incident.DecisionByNavigation ??= decisionMaker;
            incident.HandledByNavigation ??= actor;
            if (OperationsSchema.IsSqlServerProvider(_context))
            {
                if (incident.DecisionByNavigation == null && incident.DecisionBy.HasValue)
                    await _context.Entry(incident).Reference(i => i.DecisionByNavigation).LoadAsync();
                if (incident.DecisionByNavigation != null && incident.DecisionByNavigation.StaffProfile == null)
                    await _context.Entry(incident.DecisionByNavigation).Reference(u => u.StaffProfile).LoadAsync();
                if (incident.HandledByNavigation == null && incident.HandledBy.HasValue)
                    await _context.Entry(incident).Reference(i => i.HandledByNavigation).LoadAsync();
            }

            var decisionLabel = MedicalDecisions.Label(decision) ?? decision;
            await CareLogShared.NotifyFamilyAsync(
                _context,
                incident.ElderlyId,
                isTransfer ? $"Đã duyệt chuyển viện: {incident.Elderly?.FullName}" : $"Cập nhật xử lý sự cố: {incident.Elderly?.FullName}",
                $"{decisionMaker.FullName}: {decisionLabel}."
                + (string.IsNullOrWhiteSpace(incident.DecisionNotes) ? string.Empty : $" Ghi chú: {incident.DecisionNotes}"),
                "Incident",
                nameof(IncidentReport),
                incident.IncidentId);
            await _context.SaveChangesAsync();

            await AuditLogWriter.WriteAsync(_context, actorUserId, isTransfer ? "APPROVE_HOSPITAL_TRANSFER" : "MEDICAL_DECISION", nameof(IncidentReport), incident.IncidentId.ToString(), new
            {
                Decision = decision,
                DecisionBy = incident.DecisionBy,
                Severity = incident.Severity,
                Status = incident.Status
            });

            var okMsg = isTransfer
                ? $"Đã xác nhận chuyển viện (Bác sĩ duyệt: {decisionMaker.FullName})."
                : $"Đã ghi nhận hướng xử lý: {decisionLabel}.";

            return ApiResponse<IncidentReportDto>.Ok(MapToDto(incident), okMsg);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi khi ghi nhận quyết định y tế cho sự cố {IncidentId}", incidentId);
            return ApiResponse<IncidentReportDto>.Fail("Đã xảy ra lỗi hệ thống khi lưu quyết định.");
        }
    }

    public async Task<ApiResponse<List<MedicalStaffOptionDto>>> GetMedicalStaffOptionsAsync()
    {
        await EnsureSchemasAsync();

        var users = await _context.Users
            .Include(u => u.Roles)
            .Include(u => u.StaffProfile)
            .Where(u => u.IsActive && u.Roles.Any(r => r.RoleName == "Staff" || r.RoleName == "Center" || r.RoleName == "CenterManager" || r.RoleName == "Admin"))
            .AsNoTracking()
            .ToListAsync();

        var list = users.Select(u =>
        {
            var isManager = u.Roles.Any(r => r.RoleName == "Center" || r.RoleName == "CenterManager" || r.RoleName == "Admin");
            var pos = u.StaffProfile?.Position;
            var isDoctor = StaffTitles.IsHeadDoctor(pos);
            var isMedicalDecisionMaker = isDoctor;
            var roleLabel = !string.IsNullOrWhiteSpace(pos)
                ? pos
                : (u.Roles.Any(r => r.RoleName == "Admin") ? "Admin" : (isManager ? "Quản lý trung tâm" : "Nhân viên"));

            return new MedicalStaffOptionDto
            {
                UserId = u.UserId,
                FullName = u.FullName,
                Email = u.Email,
                Position = roleLabel,
                Qualification = u.StaffProfile?.Qualification,
                IsDoctor = isDoctor,
                IsMedicalDecisionMaker = isMedicalDecisionMaker,
                RoleLabel = roleLabel
            };
        })
        .OrderByDescending(x => x.IsDoctor)
        .ThenByDescending(x => x.IsMedicalDecisionMaker)
        .ThenBy(x => x.FullName)
        .ToList();

        return ApiResponse<List<MedicalStaffOptionDto>>.Ok(list, "Lấy danh sách nhân sự y tế thành công.");
    }

    public async Task<ApiResponse<List<ElderlyOptionDto>>> GetElderlyOptionsAsync(string? search = null)
    {
        var query = _context.ElderlyMembers
            .Where(e => e.IsActive)
            .AsNoTracking()
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(e => e.FullName.ToLower().Contains(term) || e.ElderlyId.ToString().Contains(term));
        }

        var list = await query
            .OrderBy(e => e.FullName)
            .Select(e => new ElderlyOptionDto
            {
                ElderlyId = e.ElderlyId,
                MemberCode = $"LD-{e.ElderlyId:D4}",
                FullName = e.FullName,
                MobilityStatus = string.IsNullOrWhiteSpace(e.MobilityStatus) ? "Normal" : e.MobilityStatus,
                Allergies = e.Allergies,
                MedicalHistory = e.MedicalHistory
            })
            .ToListAsync();

        return ApiResponse<List<ElderlyOptionDto>>.Ok(list, "Lấy danh sách người cao tuổi thành công.");
    }

    public async Task<ApiResponse<List<SupplyOptionDto>>> GetSupplyOptionsAsync(string? search = null)
    {
        await OperationsSchema.EnsureFeaturesAsync(_context);

        var query = _context.MedicalSupplies
            .Where(s => s.IsActive)
            .AsNoTracking()
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(s => s.SupplyName.ToLower().Contains(term) || s.Unit.ToLower().Contains(term));
        }

        var list = await query
            .OrderBy(s => s.SupplyName)
            .Select(s => new SupplyOptionDto
            {
                SupplyId = s.SupplyId,
                SupplyName = s.SupplyName,
                Unit = s.Unit,
                MinimumStock = s.MinimumStock,
                QuantityInStock = s.QuantityInStock,
                UnitPrice = s.UnitPrice,
                ExpiryDate = s.ExpiryDate
            })
            .ToListAsync();

        return ApiResponse<List<SupplyOptionDto>>.Ok(list, "Lấy danh sách vật tư y tế thành công.");
    }

    private async Task NotifyMedicalTeamAsync(int creatorUserId, string elderlyName, string incidentType, string severity, string description, int incidentId)
    {
        var users = await _context.Users
            .Include(u => u.Roles)
            .Include(u => u.StaffProfile)
            .Where(u => u.IsActive && u.UserId != creatorUserId &&
                (u.Roles.Any(r => r.RoleName == "Center" || r.RoleName == "CenterManager") || u.StaffProfile != null))
            .Select(u => new
            {
                u.UserId,
                Position = u.StaffProfile != null ? u.StaffProfile.Position : null,
                IsManager = u.Roles.Any(r => r.RoleName == "Center" || r.RoleName == "CenterManager")
            })
            .ToListAsync();

        var recipientIds = users
            .Where(u => u.IsManager || StaffTitles.IsMedicalDecisionMaker(u.Position))
            .Select(u => u.UserId)
            .ToList();

        if (recipientIds.Count > 0)
        {
            await CareLogShared.AddNotificationsAsync(
                _context,
                recipientIds,
                severity == IncidentSeverities.Critical ? $"CẦN BÁC SĨ KHẨN: {elderlyName}" : $"Sự cố cần đánh giá Y tế: {elderlyName}",
                $"{incidentType} ({severity}) — {description}",
                "Incident",
                nameof(IncidentReport),
                incidentId);
        }
    }

    private static IncidentReportDto MapToDto(IncidentReport i)
    {
        return new IncidentReportDto
        {
            IncidentId = i.IncidentId,
            ElderlyId = i.ElderlyId,
            ElderlyName = i.Elderly?.FullName ?? string.Empty,
            CenterId = 0,
            CenterName = string.Empty,
            ReportedBy = i.ReportedBy,
            ReportedByName = i.ReportedByNavigation?.FullName ?? string.Empty,
            IncidentType = i.IncidentType,
            Severity = i.Severity,
            Description = i.Description,
            OccurredAt = i.OccurredAt,
            ReportedAt = i.ReportedAt,
            Status = i.Status,
            ResolutionNotes = i.ResolutionNotes,
            ResolvedAt = i.ResolvedAt,
            IsSupplyConfirmed = i.IsSupplyConfirmed,
            HandledBy = i.HandledBy,
            HandledByName = i.HandledByNavigation?.FullName,
            HandlingActions = i.HandlingActions,
            HospitalName = i.HospitalName,
            HospitalTransferAt = i.HospitalTransferAt,
            HospitalEscort = i.HospitalEscort,
            PhotoUrls = ParsePhotoUrls(i.PhotoUrls),
            SupplyChargeAmount = i.SupplyChargeAmount,
            IncidentDefinitionId = i.IncidentDefinitionId,
            DefinitionCode = i.IncidentDefinition?.Code,
            DefinitionCategory = i.IncidentDefinition?.Category,
            DefinitionCriteria = i.IncidentDefinition?.Criteria,
            FirstAidGuide = i.IncidentDefinition?.FirstAidGuide,
            RequiresDoctorDecision = i.IncidentDefinition?.RequiresDoctorDecision ?? false,
            MedicalDecision = i.MedicalDecision,
            MedicalDecisionLabel = MedicalDecisions.Label(i.MedicalDecision),
            DecisionBy = i.DecisionBy,
            DecisionByName = i.DecisionByNavigation?.FullName,
            DecisionByPosition = i.DecisionByNavigation?.StaffProfile?.Position,
            DecisionNotes = i.DecisionNotes,
            DecisionAt = i.DecisionAt
        };
    }

    internal static List<string> ParsePhotoUrls(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new List<string>();
        try { return System.Text.Json.JsonSerializer.Deserialize<List<string>>(json) ?? new List<string>(); }
        catch (System.Text.Json.JsonException) { return new List<string>(); }
    }

    private static (string? ResolutionPart, string? SupplyPart) ParseResolutionNotes(string? rawNotes)
    {
        if (string.IsNullOrWhiteSpace(rawNotes))
        {
            return (null, null);
        }

        const string ResolutionPrefix = "[Xử lý sự cố]:";
        const string SupplyPrefix = "[Vật tư]:";

        int resIdx = rawNotes.IndexOf(ResolutionPrefix, StringComparison.OrdinalIgnoreCase);
        int supIdx = rawNotes.IndexOf(SupplyPrefix, StringComparison.OrdinalIgnoreCase);

        // Trường hợp 1: Có cả 2 tag
        if (resIdx >= 0 && supIdx >= 0)
        {
            if (resIdx < supIdx)
            {
                var resText = rawNotes.Substring(resIdx + ResolutionPrefix.Length, supIdx - (resIdx + ResolutionPrefix.Length)).Trim();
                if (resText.EndsWith("|")) resText = resText.Substring(0, resText.Length - 1).Trim();
                var supText = rawNotes.Substring(supIdx + SupplyPrefix.Length).Trim();
                return (string.IsNullOrWhiteSpace(resText) ? null : resText, string.IsNullOrWhiteSpace(supText) ? null : supText);
            }
            else
            {
                var supText = rawNotes.Substring(supIdx + SupplyPrefix.Length, resIdx - (supIdx + SupplyPrefix.Length)).Trim();
                if (supText.EndsWith("|")) supText = supText.Substring(0, supText.Length - 1).Trim();
                var resText = rawNotes.Substring(resIdx + ResolutionPrefix.Length).Trim();
                return (string.IsNullOrWhiteSpace(resText) ? null : resText, string.IsNullOrWhiteSpace(supText) ? null : supText);
            }
        }

        // Trường hợp 2: Có tag [Vật tư]:
        if (supIdx >= 0)
        {
            var beforeSup = rawNotes.Substring(0, supIdx).Trim();
            if (beforeSup.EndsWith("|")) beforeSup = beforeSup.Substring(0, beforeSup.Length - 1).Trim();
            var supText = rawNotes.Substring(supIdx + SupplyPrefix.Length).Trim();
            return (string.IsNullOrWhiteSpace(beforeSup) ? null : beforeSup, string.IsNullOrWhiteSpace(supText) ? null : supText);
        }

        // Hỗ trợ thêm định dạng cũ: [Vật tư: ...]
        const string LegacySupplyPrefix = "[Vật tư: ";
        int legIdx = rawNotes.IndexOf(LegacySupplyPrefix, StringComparison.OrdinalIgnoreCase);
        if (legIdx >= 0)
        {
            var beforeSup = rawNotes.Substring(0, legIdx).Trim();
            if (beforeSup.EndsWith("|")) beforeSup = beforeSup.Substring(0, beforeSup.Length - 1).Trim();
            var supEndIdx = rawNotes.IndexOf("]", legIdx, StringComparison.OrdinalIgnoreCase);
            var supText = supEndIdx > legIdx
                ? rawNotes.Substring(legIdx + LegacySupplyPrefix.Length, supEndIdx - (legIdx + LegacySupplyPrefix.Length)).Trim()
                : rawNotes.Substring(legIdx + LegacySupplyPrefix.Length).Trim();
            return (string.IsNullOrWhiteSpace(beforeSup) ? null : beforeSup, string.IsNullOrWhiteSpace(supText) ? null : supText);
        }

        // Trường hợp 3: Có tag [Xử lý sự cố]:
        if (resIdx >= 0)
        {
            var resText = rawNotes.Substring(resIdx + ResolutionPrefix.Length).Trim();
            return (string.IsNullOrWhiteSpace(resText) ? null : resText, null);
        }

        // Trường hợp 4: Chuỗi thông thường không có tiền tố -> coi là ghi chú xử lý
        return (rawNotes.Trim(), null);
    }

    private static string? FormatResolutionNotes(string? resolutionPart, string? supplyPart)
    {
        resolutionPart = resolutionPart?.Trim();
        supplyPart = supplyPart?.Trim();

        bool hasRes = !string.IsNullOrWhiteSpace(resolutionPart);
        bool hasSup = !string.IsNullOrWhiteSpace(supplyPart);

        if (hasRes && hasSup)
        {
            return $"[Xử lý sự cố]: {resolutionPart} | [Vật tư]: {supplyPart}";
        }
        if (hasRes)
        {
            return $"[Xử lý sự cố]: {resolutionPart}";
        }
        if (hasSup)
        {
            return $"[Vật tư]: {supplyPart}";
        }
        return null;
    }

    private static string? NullIfBlank(string value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
