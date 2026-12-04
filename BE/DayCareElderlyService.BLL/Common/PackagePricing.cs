using DayCareElderlyService.Models.Entities;

namespace DayCareElderlyService.BLL.Common;

/// <summary>
/// BR-83: tổng tiền gói do SERVER tính, không lấy từ client.
/// Công thức giữ đúng như FE đang hiển thị (ServicePackagesView.calculatePrice):
/// - Theo ngày: giá/ngày × số ngày; phụ phí hỗ trợ 75.000/ngày (chỉ gói Cơ bản, cụ cần hỗ trợ);
///   phụ phí không gian nghỉ trưa yên tĩnh 60.000/lượt.
/// - Theo tháng: phân bổ giá tháng theo số lượt đã chọn trên tổng số lượt của lịch đó trong tháng;
///   phụ phí hỗ trợ và không gian nghỉ vẫn tính theo từng lượt.
/// </summary>
public static class PackagePricing
{
    public const decimal SupportPerDay = 75_000m;
    public const decimal SmallRoomPerDay = 60_000m;
    public static readonly string[] MonthlyPatterns = { "all", "mwf", "tts" };

    public record Quote(decimal PackagePrice, decimal SupportSurcharge, decimal RoomSurcharge)
    {
        public decimal Total => PackagePrice + SupportSurcharge + RoomSurcharge;
    }

    public static bool IsBasic(ServicePackage pkg) =>
        pkg.PackageName.Contains("cơ bản", StringComparison.OrdinalIgnoreCase);

    public static bool IsEndOfLife(ServicePackage pkg) =>
        pkg.EndOfLifeRoomIncluded;

    public static bool NeedsSupport(ElderlyMember elderly) =>
        elderly.MobilityStatus is "Support" or "Cần hỗ trợ";

    /// <param name="registrationType">"daily" | "monthly"</param>
    /// <param name="monthlyPattern">"all" | "mwf" | "tts" (chỉ dùng cho monthly)</param>
    /// <param name="numDays">số ngày đến trung tâm (chỉ dùng cho daily)</param>
    /// <param name="roomType">"large" | "small"</param>
    public static Quote Calculate(ServicePackage pkg, ElderlyMember elderly, string registrationType,
        string? monthlyPattern, int numDays, string? roomType, DateOnly? startDate = null)
    {
        var days = Math.Max(1, numDays);
        var support = IsBasic(pkg) && NeedsSupport(elderly);
        var smallRoom = string.Equals(roomType, "small", StringComparison.OrdinalIgnoreCase) && !IsEndOfLife(pkg);
        var packagePrice = pkg.PricePerDay * days;

        if (string.Equals(registrationType, "monthly", StringComparison.OrdinalIgnoreCase))
        {
            var fullWeek = string.Equals(monthlyPattern, "all", StringComparison.OrdinalIgnoreCase);
            var standardVisits = startDate.HasValue
                ? CountPatternDaysInMonth(startDate.Value, monthlyPattern)
                : fullWeek ? 20 : 12;
            standardVisits = Math.Max(1, standardVisits);
            var monthlyPrice = fullWeek ? pkg.PriceMonthFullWeek : pkg.PriceMonth3Days;
            packagePrice = Math.Round(monthlyPrice * days / standardVisits, 0, MidpointRounding.AwayFromZero);
        }

        return new Quote(
            packagePrice,
            support ? SupportPerDay * days : 0m,
            smallRoom ? SmallRoomPerDay * days : 0m);
    }

    private static int CountPatternDaysInMonth(DateOnly referenceDate, string? pattern)
    {
        var firstDay = new DateOnly(referenceDate.Year, referenceDate.Month, 1);
        var daysInMonth = DateTime.DaysInMonth(referenceDate.Year, referenceDate.Month);
        var count = 0;
        for (var offset = 0; offset < daysInMonth; offset++)
        {
            var day = firstDay.AddDays(offset).DayOfWeek;
            var matches = pattern?.Trim().ToLowerInvariant() switch
            {
                "all" => day is DayOfWeek.Monday or DayOfWeek.Tuesday or DayOfWeek.Wednesday or DayOfWeek.Thursday or DayOfWeek.Friday,
                "mwf" => day is DayOfWeek.Monday or DayOfWeek.Wednesday or DayOfWeek.Friday,
                "tts" => day is DayOfWeek.Tuesday or DayOfWeek.Thursday or DayOfWeek.Saturday,
                _ => false
            };
            if (matches) count++;
        }
        return count;
    }
}
