using System.Reflection;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.Models.Data;

/// <summary>
/// Đồng bộ idempotent các cột thanh toán vật tư cho người cao tuổi trên SupplyTransactions khi khởi động API.
/// </summary>
public static class SupplySettlementSchema
{
    private static bool _ready;
    private static readonly SemaphoreSlim SyncLock = new(1, 1);

    public static async Task EnsureAsync(AppDbContext context, CancellationToken cancellationToken = default)
    {
        if (_ready) return;
        if (!context.Database.IsRelational())
        {
            _ready = true;
            return;
        }

        await SyncLock.WaitAsync(cancellationToken);
        try
        {
            if (_ready) return;

            await using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Apply_AddSupplySettlement.sql")
                ?? throw new InvalidOperationException("Không tìm thấy script nhúng Apply_AddSupplySettlement.sql.");
            using var reader = new StreamReader(stream);
            var sql = await reader.ReadToEndAsync(cancellationToken);
            await context.Database.ExecuteSqlRawAsync(sql, cancellationToken);
            _ready = true;
        }
        finally
        {
            SyncLock.Release();
        }
    }
}
