using System.Reflection;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.Models.Data;

/// <summary>Applies the idempotent cancellation and refund fields during API startup.</summary>
public static class CancellationRefundSchema
{
    public static async Task EnsureAsync(AppDbContext context, CancellationToken cancellationToken = default)
    {
        await using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Apply_AddCancellationRefundColumns.sql")
            ?? throw new InvalidOperationException("Không tìm thấy script nhúng Apply_AddCancellationRefundColumns.sql.");
        using var reader = new StreamReader(stream);
        var sql = await reader.ReadToEndAsync(cancellationToken);
        await context.Database.ExecuteSqlRawAsync(sql, cancellationToken);
    }
}
