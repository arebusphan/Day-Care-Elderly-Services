using System.Reflection;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.Models.Data;

/// <summary>Applies the idempotent shuttle assistance columns migration during API startup.</summary>
public static class ShuttleSchema
{
    public static async Task EnsureAsync(AppDbContext context, CancellationToken cancellationToken = default)
    {
        await using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Apply_AddShuttleAssistanceFields.sql")
            ?? throw new InvalidOperationException("Không tìm thấy script nhúng Apply_AddShuttleAssistanceFields.sql.");
        using var reader = new StreamReader(stream);
        var sql = await reader.ReadToEndAsync(cancellationToken);
        await context.Database.ExecuteSqlRawAsync(sql, cancellationToken);
    }
}
