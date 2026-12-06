using System.Reflection;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.Models.Data;

/// <summary>Áp dụng schema và danh mục cố định cho bảng AddService.</summary>
public static class AddServiceSchema
{
    public static async Task EnsureAsync(AppDbContext context, CancellationToken cancellationToken = default)
    {
        await using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Apply_AddService.sql")
            ?? throw new InvalidOperationException("Không tìm thấy script nhúng Apply_AddService.sql.");
        using var reader = new StreamReader(stream);
        var sql = await reader.ReadToEndAsync(cancellationToken);
        await context.Database.ExecuteSqlRawAsync(sql, cancellationToken);
    }
}
