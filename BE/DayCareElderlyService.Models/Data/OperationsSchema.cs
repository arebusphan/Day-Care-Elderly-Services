using System.Reflection;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;

namespace DayCareElderlyService.Models.Data;

/// <summary>
/// Idempotent schema sync for operations/incident/supply columns and package activity schedules.
/// </summary>
public static class OperationsSchema
{
    private static bool _featuresReady;
    private static readonly SemaphoreSlim FeaturesLock = new(1, 1);

    private static readonly string[] ResourceNames =
    {
        "Apply_AddOperationsFeatures.sql",
        "Apply_AddPackageActivitySchedule.sql",
    };

    /// <summary>
    /// Returns true only when the DbContext is configured with SQL Server (safe on unconfigured test contexts).
    /// </summary>
    public static bool IsSqlServerProvider(DbContext context)
    {
        try
        {
            var dbOptions = ((IInfrastructure<IServiceProvider>)context).Instance
                .GetService(typeof(IDbContextOptions)) as IDbContextOptions;
            return dbOptions?.Extensions.Any(e =>
                e.GetType().Name.Contains("SqlServer", StringComparison.OrdinalIgnoreCase)) == true;
        }
        catch (InvalidOperationException)
        {
            // Lightweight test DbContext doubles with empty DbContextOptions have no EF provider configured.
            return false;
        }
    }

    /// <summary>
    /// Ensures incident/supply/operations columns exist (safe to call from services; no-op outside SQL Server).
    /// </summary>
    public static async Task EnsureFeaturesAsync(AppDbContext context, CancellationToken cancellationToken = default)
    {
        if (_featuresReady || !IsSqlServerProvider(context)) return;

        await FeaturesLock.WaitAsync(cancellationToken);
        try
        {
            if (_featuresReady) return;
            await RunEmbeddedScriptAsync(context, "Apply_AddOperationsFeatures.sql", cancellationToken);
            _featuresReady = true;
        }
        finally
        {
            FeaturesLock.Release();
        }
    }

    public static async Task EnsureAsync(AppDbContext context, CancellationToken cancellationToken = default)
    {
        if (!IsSqlServerProvider(context)) return;

        foreach (var resourceName in ResourceNames)
        {
            await RunEmbeddedScriptAsync(context, resourceName, cancellationToken);
        }
        _featuresReady = true;

        await PackageActivitySeeder.SeedAsync(context, cancellationToken);
    }

    private static async Task RunEmbeddedScriptAsync(AppDbContext context, string resourceName, CancellationToken cancellationToken)
    {
        await using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(resourceName)
            ?? throw new InvalidOperationException($"Không tìm thấy script nhúng {resourceName}.");
        using var reader = new StreamReader(stream);
        var sql = await reader.ReadToEndAsync(cancellationToken);
        await context.Database.ExecuteSqlRawAsync(sql, cancellationToken);
    }
}
