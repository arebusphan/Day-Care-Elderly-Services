using DayCareElderlyService.BLL.Services.Interfaces;

namespace DayCareElderlyService.API.Background;

/// <summary>
/// BR-DC-01: mỗi phút tự chuyển xác nhận checkout (Pending → AutoConfirmed) khi quá 21:00 (giờ VN).
/// </summary>
public class DropoffAutoConfirmHostedService : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(1);
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<DropoffAutoConfirmHostedService> _logger;

    public DropoffAutoConfirmHostedService(IServiceScopeFactory scopeFactory, ILogger<DropoffAutoConfirmHostedService> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(20), stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();
                var service = scope.ServiceProvider.GetRequiredService<IAttendanceService>();
                var count = await service.AutoConfirmDropoffDueAsync(stoppingToken);
                if (count > 0)
                {
                    _logger.LogInformation("Dropoff confirmation: đã tự xác nhận {Count} lượt.", count);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Lỗi khi tự xác nhận xác nhận đã về nhà (dropoff).");
            }

            try
            {
                await Task.Delay(Interval, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }
}

