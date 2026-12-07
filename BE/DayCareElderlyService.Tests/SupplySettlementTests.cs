using DayCareElderlyService.BLL.Services;
using Xunit;
using static DayCareElderlyService.BLL.Services.SupplySettlementService;

namespace DayCareElderlyService.Tests;

/// <summary>
/// Kiểm thử nghiệp vụ hàng chờ "Thanh Toán Vật Tư" cho từng người cao tuổi theo ngày.
/// </summary>
public class SupplySettlementTests
{
    private static SettlementRowProjection Row(
        int txId,
        int elderlyId,
        string elderlyName,
        string supplyName,
        decimal qty,
        decimal unitPrice,
        DateTime occurredAt,
        string type = SupplyStock.TypeCareUsage,
        int? incidentId = null,
        string status = SupplyStock.PaymentPending,
        DateTime? settledAt = null,
        string? settledByName = null,
        string? method = null) => new()
    {
        SupplyTransactionId = txId,
        SupplyId = txId + 100,
        SupplyName = supplyName,
        Unit = "cái",
        Quantity = qty,
        UnitPrice = unitPrice,
        TransactionType = type,
        IncidentId = incidentId,
        IncidentType = incidentId.HasValue ? "Trầy xước" : null,
        OccurredAt = occurredAt,
        RecordedByName = "Điều dưỡng A",
        ElderlyId = elderlyId,
        ElderlyName = elderlyName,
        PaymentStatus = status,
        SettledAt = settledAt,
        SettledByName = settledByName,
        PaymentMethod = method
    };

    [Fact]
    public void Pending_rows_from_incident_and_direct_care_same_day_group_into_single_bill()
    {
        var day = new DateTime(2026, 12, 7, 9, 30, 0);
        var rows = new[]
        {
            Row(1, 5, "Cụ Nguyễn Văn An", "Gạc tiệt trùng", 2m, 15_000m, day, SupplyStock.TypeIncident, incidentId: 12),
            Row(2, 5, "Cụ Nguyễn Văn An", "Băng y tế", 1m, 10_000m, day.AddHours(2), SupplyStock.TypeCareUsage),
        };

        var (pending, completed) = BuildSettlementGroups(rows);

        Assert.Single(pending);
        Assert.Empty(completed);
        Assert.Equal(5, pending[0].ElderlyId);
        Assert.Equal("LD-0005", pending[0].MemberCode);
        Assert.Equal(40_000m, pending[0].TotalAmount);
        Assert.Equal(2, pending[0].TotalItemsCount);
        Assert.Equal(2, pending[0].TransactionIds.Count);
    }

    [Fact]
    public void New_pending_usage_after_completed_settlement_same_day_stays_separate_in_waiting_queue()
    {
        var day = new DateTime(2026, 12, 7, 10, 0, 0);
        var settledAt = new DateTime(2026, 12, 7, 16, 0, 0);

        var rows = new[]
        {
            Row(1, 8, "Cụ Trần Thị B", "Nước muối", 1m, 20_000m, day, status: SupplyStock.PaymentCompleted, settledAt: settledAt, settledByName: "Điều dưỡng A", method: "Cash"),
            Row(2, 8, "Cụ Trần Thị B", "Băng cá nhân", 3m, 5_000m, day.AddHours(7), status: SupplyStock.PaymentPending),
        };

        var (pending, completed) = BuildSettlementGroups(rows);

        Assert.Single(completed);
        Assert.Equal(20_000m, completed[0].TotalAmount);
        Assert.Equal("Cash", completed[0].PaymentMethod);

        Assert.Single(pending);
        Assert.Equal(15_000m, pending[0].TotalAmount);
        Assert.Single(pending[0].Items);
    }

    [Theory]
    [InlineData(null, "Cash")]
    [InlineData("", "Cash")]
    [InlineData("cash", "Cash")]
    [InlineData("Tiền mặt", "Cash")]
    [InlineData("transfer", "Transfer")]
    [InlineData("Chuyển khoản", "Transfer")]
    [InlineData("bitcoin", null)]
    public void NormalizePaymentMethod_handles_valid_and_invalid_inputs(string? input, string? expected)
    {
        Assert.Equal(expected, NormalizePaymentMethod(input));
    }
}
