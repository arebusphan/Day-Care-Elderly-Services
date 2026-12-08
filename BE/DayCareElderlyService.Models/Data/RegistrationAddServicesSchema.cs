using System.Reflection;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.Models.Data;

public static class RegistrationAddServicesSchema
{
    public static async Task EnsureAsync(AppDbContext context, CancellationToken cancellationToken = default)
    {
        await using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Apply_AddRegistrationAddServices.sql")
            ?? throw new InvalidOperationException("Không tìm thấy script nhúng Apply_AddRegistrationAddServices.sql.");
        using var reader = new StreamReader(stream);
        var sql = await reader.ReadToEndAsync(cancellationToken);
        await context.Database.ExecuteSqlRawAsync(sql, cancellationToken);
    }
}
