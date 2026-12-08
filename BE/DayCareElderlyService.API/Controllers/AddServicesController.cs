using System.Text.Json;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.Models.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.API.Controllers;

[ApiController]
[Route("api/add-services")]
[AllowAnonymous]
public class AddServicesController : ControllerBase
{
    private readonly AppDbContext _context;

    public AddServicesController(AppDbContext context) => _context = context;

    [HttpGet]
    [ProducesResponseType(typeof(ApiResponse<List<AddServiceDto>>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(CancellationToken cancellationToken)
    {
        var services = await _context.AddServices.AsNoTracking()
            .Where(service => service.IsActive)
            .OrderBy(service => service.DisplayOrder)
            .Select(service => new
            {
                service.AddServiceId,
                service.Code,
                service.ServiceName,
                service.Category,
                service.Description,
                service.DetailsJson,
                service.TargetAudience,
                service.PriceNote,
                service.PriceAmount,
                service.PriceUnit
            })
            .ToListAsync(cancellationToken);

        var result = services.Select(service => new AddServiceDto(
            service.AddServiceId,
            service.Code,
            service.ServiceName,
            service.Category,
            service.Description,
            ParseDetails(service.DetailsJson),
            service.TargetAudience,
            service.PriceNote,
            service.PriceAmount,
            service.PriceUnit)).ToList();

        return Ok(ApiResponse<List<AddServiceDto>>.Ok(result));
    }

    private static List<string> ParseDetails(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<List<string>>(json) ?? new List<string>();
        }
        catch (JsonException)
        {
            return new List<string>();
        }
    }

    public record AddServiceDto(
        int AddServiceId,
        string Code,
        string ServiceName,
        string Category,
        string Description,
        List<string> Details,
        string TargetAudience,
        string PriceNote,
        decimal PriceAmount,
        string PriceUnit);
}
