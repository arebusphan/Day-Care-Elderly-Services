using System.Security.Claims;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.Services;
using DayCareElderlyService.Models.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.API.Controllers;

/// <summary>
/// Sửa sự cố: Staff thường chỉ sự cố mình tạo hoặc của cụ được phân hôm nay.
/// Xóa (ForDelete): chỉ Điều dưỡng trưởng, Quản lý, Admin.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class IncidentAccessAttribute : Attribute, IAsyncActionFilter
{
    public bool ForDelete { get; set; }

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        if (!int.TryParse(context.HttpContext.User.FindFirstValue(ClaimTypes.NameIdentifier)
                          ?? context.HttpContext.User.FindFirstValue("sub"), out var userId))
        {
            context.Result = new UnauthorizedObjectResult(ApiResponse.Fail("Không xác thực được người dùng."));
            return;
        }

        var db = context.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
        var access = await StaffAccess.LoadAsync(db, userId);
        bool allowed;
        if (ForDelete)
        {
            allowed = access.CanDeleteIncident;
        }
        else if (access.IsAdmin || access.IsManager || access.IsHead)
        {
            allowed = true;
        }
        else
        {
            var id = context.ActionArguments.TryGetValue("id", out var a) ? a as int?
                : context.ActionArguments.TryGetValue("incidentId", out var b) ? b as int? : null;
            var incident = await db.IncidentReports.AsNoTracking()
                .Where(i => i.IncidentId == id)
                .Select(i => new { i.ElderlyId, i.ReportedBy })
                .FirstOrDefaultAsync();
            // Không tìm thấy: để action trả 404 như cũ
            allowed = incident == null
                || incident.ReportedBy == userId
                || (await StaffScope.GetAssignedElderlyIdsAsync(db, userId, VietnamTime.Today)).Contains(incident.ElderlyId);
        }

        if (!allowed)
        {
            context.Result = new ObjectResult(ApiResponse.Fail(ForDelete
                ? "Chỉ Điều dưỡng trưởng hoặc Quản lý được xóa sự cố."
                : "Bạn chỉ được sửa sự cố mình tạo hoặc của người cao tuổi được phân công."))
            { StatusCode = StatusCodes.Status403Forbidden };
            return;
        }

        await next();
    }
}
