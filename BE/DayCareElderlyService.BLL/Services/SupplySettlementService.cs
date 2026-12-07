using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.MedicalSupply;
using DayCareElderlyService.BLL.Services.Interfaces;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Services;

/// <summary>
/// Quản lý hàng chờ thanh toán vật tư y tế tại trung tâm cho từng người cao tuổi theo ngày:
/// gom vật tư từ cả sự cố (INCIDENT) lẫn ghi nhận trực tiếp (CARE_USAGE), chờ gia đình thanh toán và xác nhận hoàn thành.
/// </summary>
public class SupplySettlementService : ISupplySettlementService
{
    private readonly AppDbContext _context;

    public SupplySettlementService(AppDbContext context)
    {
        _context = context;
    }

    public sealed class SettlementRowProjection
    {
        public int SupplyTransactionId { get; set; }
        public int SupplyId { get; set; }
        public string SupplyName { get; set; } = string.Empty;
        public string Unit { get; set; } = string.Empty;
        public decimal Quantity { get; set; }
        public decimal UnitPrice { get; set; }
        public string TransactionType { get; set; } = string.Empty;
        public int? IncidentId { get; set; }
        public string? IncidentType { get; set; }
        public DateTime OccurredAt { get; set; }
        public string RecordedByName { get; set; } = string.Empty;
        public string? Notes { get; set; }
        public int ElderlyId { get; set; }
        public string ElderlyName { get; set; } = string.Empty;
        public string PaymentStatus { get; set; } = SupplyStock.PaymentPending;
        public DateTime? SettledAt { get; set; }
        public string? SettledByName { get; set; }
        public string? PaymentMethod { get; set; }
        public string? PaymentNote { get; set; }
    }

    public async Task<ApiResponse<SupplySettlementBoardDto>> GetBoardAsync(
        DateOnly? date,
        bool includePreviousUnpaid = true,
        bool allDates = false,
        string? search = null)
    {
        await SupplySettlementSchema.EnsureAsync(_context);

        var targetDate = date ?? VietnamTime.Today;
        var (from, to) = VietnamTime.DayRange(targetDate);

        var query = ProjectElderlyTransactions()
            .Where(x => x.ElderlyId > 0);

        if (!allDates)
        {
            query = includePreviousUnpaid
                ? query.Where(x =>
                    (x.OccurredAt >= from && x.OccurredAt < to)
                    || (x.SettledAt != null && x.SettledAt >= from && x.SettledAt < to)
                    || x.PaymentStatus != SupplyStock.PaymentCompleted)
                : query.Where(x =>
                    (x.OccurredAt >= from && x.OccurredAt < to)
                    || (x.SettledAt != null && x.SettledAt >= from && x.SettledAt < to));
        }

        var rows = await query.ToListAsync();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            var matchedGroupKeys = rows
                .Where(r =>
                    r.ElderlyName.ToLowerInvariant().Contains(term)
                    || $"ld-{r.ElderlyId:d4}".Contains(term)
                    || r.SupplyName.ToLowerInvariant().Contains(term)
                    || (r.IncidentType?.ToLowerInvariant().Contains(term) ?? false)
                    || (r.Notes?.ToLowerInvariant().Contains(term) ?? false))
                .Select(r => BuildRawKey(r))
                .ToHashSet();

            rows = rows.Where(r => matchedGroupKeys.Contains(BuildRawKey(r))).ToList();
        }

        var (pendingGroups, completedGroups) = BuildSettlementGroups(rows);

        var board = new SupplySettlementBoardDto
        {
            Summary = new SupplySettlementSummaryDto
            {
                Date = targetDate,
                PendingGroupsCount = pendingGroups.Count,
                PendingTotalAmount = pendingGroups.Sum(g => g.TotalAmount),
                CompletedGroupsCount = completedGroups.Count,
                CompletedTotalAmount = completedGroups.Sum(g => g.TotalAmount)
            },
            PendingGroups = pendingGroups,
            CompletedGroups = completedGroups
        };

        return ApiResponse<SupplySettlementBoardDto>.Ok(board, "Lấy danh sách vật tư chờ thanh toán thành công.");
    }

    public async Task<ApiResponse<ElderlySupplySettlementGroupDto>> RecordDirectUsageAsync(int userId, RecordElderlySupplyUsageDto dto)
    {
        await SupplySettlementSchema.EnsureAsync(_context);

        var elderly = await _context.ElderlyMembers
            .AsNoTracking()
            .FirstOrDefaultAsync(e => e.ElderlyId == dto.ElderlyId);
        if (elderly == null)
        {
            return ApiResponse<ElderlySupplySettlementGroupDto>.Fail("Không tìm thấy người cao tuổi.");
        }
        if (!elderly.IsActive)
        {
            return ApiResponse<ElderlySupplySettlementGroupDto>.Fail($"Hồ sơ của {elderly.FullName} hiện không hoạt động.");
        }

        var deduct = await SupplyStock.ValidateAndDeductItemsAsync(
            _context,
            dto.Items.Select(i => new SupplyStock.DeductLine(i.SupplyId, i.Quantity)),
            SupplyStock.TypeCareUsage,
            userId,
            dto.Notes,
            elderly.ElderlyId,
            incidentId: null);

        if (!deduct.Success)
        {
            return ApiResponse<ElderlySupplySettlementGroupDto>.Fail(deduct.ErrorMessage!, deduct.Errors);
        }

        await CareLogShared.NotifyFamilyAsync(_context, elderly.ElderlyId,
            $"Vật tư y tế sử dụng cho {elderly.FullName}",
            deduct.TotalCharge > 0
                ? $"{deduct.UsedSummary}. Chi phí vật tư: {deduct.TotalCharge:N0} đ (vui lòng thanh toán khi đón tại trung tâm)."
                : $"{deduct.UsedSummary}. Không phát sinh phí.",
            "SupplyUsage", nameof(ElderlyMember), elderly.ElderlyId);

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "RECORD_ELDERLY_SUPPLIES", nameof(ElderlyMember),
            elderly.ElderlyId.ToString(), new { dto.Items, Charge = deduct.TotalCharge, dto.Notes });

        var today = VietnamTime.Today;
        var (from, to) = VietnamTime.DayRange(today);
        var pendingRows = await ProjectElderlyTransactions()
            .Where(r => r.ElderlyId == elderly.ElderlyId
                && r.OccurredAt >= from && r.OccurredAt < to
                && r.PaymentStatus != SupplyStock.PaymentCompleted)
            .ToListAsync();

        var (pendingGroups, _) = BuildSettlementGroups(pendingRows);
        var group = pendingGroups.FirstOrDefault();
        if (group == null)
        {
            return ApiResponse<ElderlySupplySettlementGroupDto>.Fail("Không đọc lại được phiếu chờ thanh toán vừa tạo.");
        }

        return ApiResponse<ElderlySupplySettlementGroupDto>.Ok(group, "Đã ghi nhận vật tư và đưa vào danh sách chờ thanh toán.");
    }

    public async Task<ApiResponse<ElderlySupplySettlementGroupDto>> ConfirmPaymentAsync(int userId, ConfirmSupplyPaymentDto dto)
    {
        await SupplySettlementSchema.EnsureAsync(_context);

        var method = NormalizePaymentMethod(dto.PaymentMethod);
        if (method == null)
        {
            return ApiResponse<ElderlySupplySettlementGroupDto>.Fail("Hình thức thanh toán chỉ nhận Cash (Tiền mặt) hoặc Transfer (Chuyển khoản).");
        }

        var elderly = await _context.ElderlyMembers
            .AsNoTracking()
            .FirstOrDefaultAsync(e => e.ElderlyId == dto.ElderlyId);
        if (elderly == null)
        {
            return ApiResponse<ElderlySupplySettlementGroupDto>.Fail("Không tìm thấy người cao tuổi.");
        }

        var (from, to) = VietnamTime.DayRange(dto.UsageDate);
        var query = _context.SupplyTransactions
            .Include(t => t.Incident)
            .Include(t => t.Supply)
            .Where(t => (t.TransactionType == SupplyStock.TypeIncident || t.TransactionType == SupplyStock.TypeCareUsage)
                && (t.ElderlyId == dto.ElderlyId || (t.ElderlyId == null && t.Incident != null && t.Incident.ElderlyId == dto.ElderlyId))
                && t.OccurredAt >= from && t.OccurredAt < to
                && (t.PaymentStatus == null || t.PaymentStatus != SupplyStock.PaymentCompleted));

        if (dto.TransactionIds is { Count: > 0 })
        {
            var requestedIds = dto.TransactionIds.Distinct().ToList();
            query = query.Where(t => requestedIds.Contains(t.SupplyTransactionId));
        }

        var targets = await query.ToListAsync();
        if (targets.Count == 0)
        {
            return ApiResponse<ElderlySupplySettlementGroupDto>.Fail("Không còn khoản vật tư nào đang chờ thanh toán cho người cao tuổi này.");
        }

        var settledAt = VietnamTime.Now;
        var note = string.IsNullOrWhiteSpace(dto.PaymentNote) ? null : dto.PaymentNote.Trim();
        foreach (var tx in targets)
        {
            tx.ElderlyId ??= dto.ElderlyId;
            tx.PaymentStatus = SupplyStock.PaymentCompleted;
            tx.SettledAt = settledAt;
            tx.SettledBy = userId;
            tx.PaymentMethod = method;
            tx.PaymentNote = note;
        }

        var totalPaid = targets.Sum(t => (t.UnitPrice ?? 0m) * t.Quantity);
        var itemSummary = string.Join(", ", targets.Select(t => $"{t.Supply.SupplyName} × {t.Quantity:0.##} {t.Supply.Unit}"));
        var methodText = method == "Transfer" ? "Chuyển khoản" : "Tiền mặt";

        await CareLogShared.NotifyFamilyAsync(_context, dto.ElderlyId,
            $"Đã hoàn tất thanh toán vật tư của {elderly.FullName}",
            totalPaid > 0
                ? $"Trung tâm đã xác nhận nhận {totalPaid:N0} đ ({methodText}) cho vật tư ngày {dto.UsageDate:dd/MM/yyyy}: {itemSummary}."
                : $"Trung tâm đã xác nhận hoàn tất vật tư ngày {dto.UsageDate:dd/MM/yyyy}: {itemSummary}.",
            "SupplyPaymentCompleted", nameof(ElderlyMember), dto.ElderlyId);

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "CONFIRM_SUPPLY_PAYMENT", nameof(ElderlyMember),
            dto.ElderlyId.ToString(),
            new
            {
                dto.UsageDate,
                TransactionIds = targets.Select(t => t.SupplyTransactionId).ToList(),
                TotalPaid = totalPaid,
                PaymentMethod = method,
                PaymentNote = note
            });

        var settledIds = targets.Select(t => t.SupplyTransactionId).ToList();
        var completedRows = await ProjectElderlyTransactions()
            .Where(r => settledIds.Contains(r.SupplyTransactionId))
            .ToListAsync();

        var (_, completedGroups) = BuildSettlementGroups(completedRows);
        var result = completedGroups.First();
        return ApiResponse<ElderlySupplySettlementGroupDto>.Ok(result, $"Đã xác nhận thanh toán hoàn thành ({totalPaid:N0} đ).");
    }

    /// <summary>Chuẩn hóa phương thức thanh toán tại quầy trung tâm.</summary>
    public static string? NormalizePaymentMethod(string? method)
    {
        if (string.IsNullOrWhiteSpace(method)) return "Cash";
        var norm = method.Trim().ToLowerInvariant();
        return norm switch
        {
            "cash" or "tiền mặt" or "tien mat" => "Cash",
            "transfer" or "chuyển khoản" or "chuyen khoan" => "Transfer",
            _ => null
        };
    }

    /// <summary>
    /// Gom các dòng vật tư của người cao tuổi thành danh sách Chờ thanh toán (1 phiếu/cụ/ngày)
    /// và Đã hoàn thành (tách theo thời điểm xác nhận SettledAt để không trộn khi phát sinh thêm sau đó).
    /// </summary>
    public static (List<ElderlySupplySettlementGroupDto> Pending, List<ElderlySupplySettlementGroupDto> Completed)
        BuildSettlementGroups(IEnumerable<SettlementRowProjection> rows)
    {
        var grouped = rows
            .GroupBy(BuildRawKey)
            .Select(g =>
            {
                var first = g.First();
                var usageDate = DateOnly.FromDateTime(first.OccurredAt);
                var items = g
                    .OrderByDescending(x => x.OccurredAt)
                    .Select(x => new ElderlySupplySettlementItemDto
                    {
                        SupplyTransactionId = x.SupplyTransactionId,
                        SupplyId = x.SupplyId,
                        SupplyName = x.SupplyName,
                        Unit = x.Unit,
                        Quantity = x.Quantity,
                        UnitPrice = x.UnitPrice,
                        Amount = x.UnitPrice * x.Quantity,
                        TransactionType = x.TransactionType,
                        IncidentId = x.IncidentId,
                        IncidentType = x.IncidentType,
                        OccurredAt = x.OccurredAt,
                        RecordedByName = x.RecordedByName,
                        Notes = x.Notes,
                        PaymentStatus = x.PaymentStatus
                    })
                    .ToList();

                var settled = first.PaymentStatus == SupplyStock.PaymentCompleted;
                return new ElderlySupplySettlementGroupDto
                {
                    GroupKey = g.Key,
                    ElderlyId = first.ElderlyId,
                    MemberCode = $"LD-{first.ElderlyId:D4}",
                    ElderlyName = first.ElderlyName,
                    UsageDate = usageDate,
                    PaymentStatus = settled ? SupplyStock.PaymentCompleted : SupplyStock.PaymentPending,
                    TotalAmount = items.Sum(i => i.Amount),
                    TotalItemsCount = items.Count,
                    TransactionIds = items.Select(i => i.SupplyTransactionId).ToList(),
                    SettledAt = settled ? g.Max(x => x.SettledAt) : null,
                    SettledByName = settled ? g.Select(x => x.SettledByName).FirstOrDefault(n => !string.IsNullOrWhiteSpace(n)) : null,
                    PaymentMethod = settled ? g.Select(x => x.PaymentMethod).FirstOrDefault(m => !string.IsNullOrWhiteSpace(m)) : null,
                    PaymentNote = settled ? g.Select(x => x.PaymentNote).FirstOrDefault(n => !string.IsNullOrWhiteSpace(n)) : null,
                    Items = items
                };
            })
            .ToList();

        var pending = grouped
            .Where(g => g.PaymentStatus != SupplyStock.PaymentCompleted)
            .OrderByDescending(g => g.UsageDate)
            .ThenByDescending(g => g.Items.Max(i => i.OccurredAt))
            .ToList();

        var completed = grouped
            .Where(g => g.PaymentStatus == SupplyStock.PaymentCompleted)
            .OrderByDescending(g => g.SettledAt ?? g.Items.Max(i => i.OccurredAt))
            .ThenByDescending(g => g.UsageDate)
            .ToList();

        return (pending, completed);
    }

    private static string BuildRawKey(SettlementRowProjection r)
    {
        var datePart = r.OccurredAt.ToString("yyyy-MM-dd");
        if (r.PaymentStatus == SupplyStock.PaymentCompleted)
        {
            var settledPart = r.SettledAt?.ToString("yyyyMMddHHmmss") ?? "done";
            return $"{r.ElderlyId}_{datePart}_Completed_{settledPart}";
        }
        return $"{r.ElderlyId}_{datePart}_Pending";
    }

    private IQueryable<SettlementRowProjection> ProjectElderlyTransactions() =>
        _context.SupplyTransactions
            .AsNoTracking()
            .Where(t => (t.TransactionType == SupplyStock.TypeIncident || t.TransactionType == SupplyStock.TypeCareUsage)
                && (t.ElderlyId != null || t.IncidentId != null))
            .Select(t => new SettlementRowProjection
            {
                SupplyTransactionId = t.SupplyTransactionId,
                SupplyId = t.SupplyId,
                SupplyName = t.Supply.SupplyName,
                Unit = t.Supply.Unit,
                Quantity = t.Quantity,
                UnitPrice = t.UnitPrice ?? 0m,
                TransactionType = t.TransactionType,
                IncidentId = t.IncidentId,
                IncidentType = t.Incident != null ? t.Incident.IncidentType : null,
                OccurredAt = t.OccurredAt,
                RecordedByName = t.RecordedByNavigation.FullName,
                Notes = t.Notes,
                ElderlyId = t.ElderlyId ?? (t.Incident != null ? t.Incident.ElderlyId : 0),
                ElderlyName = t.Elderly != null
                    ? t.Elderly.FullName
                    : (t.Incident != null ? t.Incident.Elderly.FullName : string.Empty),
                PaymentStatus = t.PaymentStatus == SupplyStock.PaymentCompleted
                    ? SupplyStock.PaymentCompleted
                    : SupplyStock.PaymentPending,
                SettledAt = t.SettledAt,
                SettledByName = t.SettledByNavigation != null ? t.SettledByNavigation.FullName : null,
                PaymentMethod = t.PaymentMethod,
                PaymentNote = t.PaymentNote
            });
}
