using DayCareElderlyService.BLL.Services.Interfaces;

namespace DayCareElderlyService.API.Background;

/// <summary>
/// BR-HO-03: mỗi phút chuyển các lượt bàn giao tại nhà quá hạn mà gia đình chưa phản hồi sang AutoConfirmed.
/// </summary>
public class HomeHandoverAutoConfirmHostedService : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(1);
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<HomeHandoverAutoConfirmHostedService> _logger;

    public HomeHandoverAutoConfirmHostedService(IServiceScopeFactory scopeFactory, ILogger<HomeHandoverAutoConfirmHostedService> logger)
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
                var service = scope.ServiceProvider.GetRequiredService<IHomeHandoverService>();
                var count = await service.AutoConfirmDueAsync(stoppingToken);
                if (count > 0)
                {
                    _logger.LogInformation("Home handover: đã tự xác nhận {Count} lượt bàn giao.", count);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Lỗi khi tự xác nhận bàn giao tại nhà.");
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
