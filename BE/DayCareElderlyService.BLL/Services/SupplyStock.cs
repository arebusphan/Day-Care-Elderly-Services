using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Services;

/// <summary>
/// Thay đổi tồn kho vật tư qua sổ cái SupplyTransactions (quyết định D2 trong Design Brief)
/// và cảnh báo quản lý khi tồn kho vừa xuống mức tối thiểu (F-14).
/// Không gọi SaveChanges — để nơi gọi lưu trong cùng một lần.
/// </summary>
public static class SupplyStock
{
    public const string TypeIn = "IN";
    public const string TypeOut = "OUT";
    public const string TypeIncident = "INCIDENT";
    public const string TypeCareUsage = "CARE_USAGE";
    public const string PaymentPending = "Pending";
    public const string PaymentCompleted = "Completed";
    public const string LowStockNotificationType = "LowStock";

    public sealed record DeductLine(int SupplyId, decimal Quantity);

    public sealed record DeductResult(
        bool Success,
        string? ErrorMessage,
        List<string> Errors,
        decimal TotalCharge,
        string UsedSummary);

    /// <summary>
    /// Cộng/trừ tồn kho, ghi một dòng SupplyTransaction (khi biết người thực hiện) và cảnh báo nếu vừa chạm mức tối thiểu.
    /// </summary>
    public static async Task ApplyAsync(AppDbContext context, MedicalSupply supply, decimal delta, string transactionType,
        int? recordedBy, string? notes, int? incidentId = null, decimal? unitPrice = null,
        int? elderlyId = null, string paymentStatus = PaymentPending)
    {
        var previous = supply.QuantityInStock;
        supply.QuantityInStock = previous + delta;

        if (recordedBy.HasValue)
        {
            await context.SupplyTransactions.AddAsync(new SupplyTransaction
            {
                SupplyId = supply.SupplyId,
                TransactionType = transactionType,
                Quantity = Math.Abs(delta),
                OccurredAt = VietnamTime.Now,
                RecordedBy = recordedBy.Value,
                Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim(),
                IncidentId = incidentId,
                UnitPrice = unitPrice,
                ElderlyId = elderlyId,
                PaymentStatus = paymentStatus
            });
        }

        if (previous > supply.MinimumStock && supply.QuantityInStock <= supply.MinimumStock)
        {
            await CareLogShared.NotifyManagersAsync(context,
                $"Vật tư sắp hết: {supply.SupplyName}",
                $"Tồn kho còn {supply.QuantityInStock:0.##} {supply.Unit} (mức tối thiểu {supply.MinimumStock:0.##}). Vui lòng nhập thêm.",
                LowStockNotificationType, nameof(MedicalSupply), supply.SupplyId);
        }
    }

    /// <summary>
    /// Kiểm tra tồn kho hợp lệ, trừ kho và ghi sổ cái dùng chung cho cả Sự cố và Dùng trực tiếp tại trung tâm.
    /// </summary>
    public static async Task<DeductResult> ValidateAndDeductItemsAsync(
        AppDbContext context,
        IEnumerable<DeductLine> rawItems,
        string transactionType,
        int recordedBy,
        string? notes,
        int? elderlyId,
        int? incidentId = null)
    {
        var items = rawItems
            .GroupBy(i => i.SupplyId)
            .Select(g => new DeductLine(g.Key, g.Sum(x => x.Quantity)))
            .ToList();

        if (items.Count == 0)
        {
            return new DeductResult(false, "Chọn ít nhất một vật tư.", new List<string> { "Chọn ít nhất một vật tư." }, 0m, string.Empty);
        }

        var supplyIds = items.Select(i => i.SupplyId).ToList();
        var supplies = await context.MedicalSupplies.Where(s => supplyIds.Contains(s.SupplyId)).ToListAsync();

        var errors = new List<string>();
        foreach (var item in items)
        {
            var supply = supplies.FirstOrDefault(s => s.SupplyId == item.SupplyId);
            if (supply == null) errors.Add($"Không tìm thấy vật tư #{item.SupplyId}.");
            else if (!supply.IsActive) errors.Add($"Vật tư \"{supply.SupplyName}\" đã ngừng sử dụng.");
            else if (item.Quantity <= 0) errors.Add($"Số lượng \"{supply.SupplyName}\" phải lớn hơn 0.");
            else if (supply.QuantityInStock < item.Quantity)
                errors.Add($"\"{supply.SupplyName}\" chỉ còn {supply.QuantityInStock:0.##} {supply.Unit}.");
        }

        if (errors.Count > 0)
        {
            return new DeductResult(false, string.Join(" ", errors), errors, 0m, string.Empty);
        }

        decimal charge = 0;
        var summaryParts = new List<string>(items.Count);
        foreach (var item in items)
        {
            var supply = supplies.First(s => s.SupplyId == item.SupplyId);
            await ApplyAsync(context, supply, -item.Quantity, transactionType, recordedBy, notes,
                incidentId, supply.UnitPrice, elderlyId, PaymentPending);
            charge += supply.UnitPrice * item.Quantity;
            summaryParts.Add($"{supply.SupplyName} × {item.Quantity:0.##} {supply.Unit}");
        }

        return new DeductResult(true, null, errors, charge, string.Join(", ", summaryParts));
    }
}
