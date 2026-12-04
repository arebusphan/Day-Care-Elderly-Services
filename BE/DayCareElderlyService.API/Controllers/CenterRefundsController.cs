using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.Billing;
using DayCareElderlyService.Models.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.API.Controllers;

[ApiController]
[Route("api/center/billing/refunds")]
[Authorize(Roles = "Center,CenterManager,Admin")]
public class CenterRefundsController : ControllerBase
{
    private readonly AppDbContext _context;

    public CenterRefundsController(AppDbContext context) => _context = context;

    [HttpGet]
    public async Task<IActionResult> Pending()
    {
        var registrations = await _context.ServiceRegistrations
            .AsNoTracking()
            .Where(r => r.RefundStatus == "Pending")
            .Include(r => r.Elderly)
                .ThenInclude(e => e.ElderlyFamilyRelationships)
                    .ThenInclude(rel => rel.FamilyMember)
                        .ThenInclude(family => family.User)
            .Include(r => r.Package)
            .Include(r => r.Invoices)
            .OrderBy(r => r.CancellationRequestedAt)
            .ToListAsync();

        var result = registrations.Select(registration =>
        {
            var contact = registration.Elderly.ElderlyFamilyRelationships
                .OrderByDescending(rel => rel.IsPrimaryContact)
                .Select(rel => rel.FamilyMember.User)
                .FirstOrDefault();
            return new PendingRefundDto
            {
                RegistrationId = registration.RegistrationId,
                RegistrationCode = registration.RegistrationCode,
                InvoiceNo = registration.Invoices.FirstOrDefault()?.InvoiceNo ?? string.Empty,
                ElderlyName = registration.Elderly.FullName,
                PackageName = registration.Package.PackageName,
                FamilyName = contact?.FullName ?? "Gia đình",
                FamilyPhone = contact?.PhoneNumber,
                TotalAmount = registration.TotalAmount,
                RefundAmount = registration.RefundAmount,
                CancellationFeeAmount = registration.CancellationFeeAmount,
                CancellationRequestedAt = registration.CancellationRequestedAt ?? VietnamTime.Now,
                CancellationReason = registration.CancellationReason,
                RefundBankName = registration.RefundBankName,
                RefundAccountName = registration.RefundAccountName,
                RefundAccountNumber = registration.RefundAccountNumber
            };
        }).ToList();

        return Ok(ApiResponse<List<PendingRefundDto>>.Ok(result, "Lấy yêu cầu hoàn tiền thành công."));
    }

    [HttpPost("{registrationId:int}/complete")]
    public async Task<IActionResult> Complete(int registrationId, [FromBody] CompleteRefundDto dto)
    {
        var transferReference = dto.TransferReference.Trim();
        if (transferReference.Length is < 3 or > 100)
            return BadRequest(ApiResponse.Fail("Vui lòng nhập mã giao dịch chuyển khoản hợp lệ."));

        var registration = await _context.ServiceRegistrations
            .Include(r => r.Invoices)
            .FirstOrDefaultAsync(r => r.RegistrationId == registrationId);
        if (registration == null)
            return NotFound(ApiResponse.Fail("Không tìm thấy yêu cầu hoàn tiền."));
        if (registration.RefundStatus != "Pending")
            return BadRequest(ApiResponse.Fail("Yêu cầu này không còn ở trạng thái chờ hoàn tiền."));

        registration.RefundStatus = "Completed";
        registration.RefundCompletedAt = VietnamTime.Now;
        registration.RefundTransferReference = transferReference;
        foreach (var invoice in registration.Invoices)
            invoice.Status = registration.RefundAmount >= invoice.TotalAmount ? "Refunded" : "PartiallyRefunded";

        await _context.SaveChangesAsync();
        return Ok(ApiResponse<bool>.Ok(true, "Đã ghi nhận chuyển khoản hoàn tiền."));
    }
}
