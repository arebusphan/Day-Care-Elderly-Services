using System.Runtime.CompilerServices;
using DayCareElderlyService.Models.Entities;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace DayCareElderlyService.API.Hubs;

/// <summary>
/// Lưu xong thì báo qua SignalR để màn hình đang mở tự tải lại:
/// "notificationCreated" cho người nhận thông báo, "dataChanged" (incidents / attendance / health)
/// cho quản lý, nhân viên và gia đình của đúng cụ đó.
/// Chỉ là tín hiệu, không kèm dữ liệu: client gọi lại API cũ nên quyền xem vẫn do API kiểm tra.
/// Đặt ở EF nên mọi chỗ ghi dữ liệu đều được, không phải sửa từng service.
/// </summary>
public class LiveUpdateInterceptor : SaveChangesInterceptor
{
    public const string NotificationCreated = "notificationCreated";
    public const string DataChanged = "dataChanged";

    private sealed class Changes
    {
        public HashSet<int> NotifyUsers { get; } = new();
        public HashSet<string> Topics { get; } = new();
        public HashSet<int> ElderlyIds { get; } = new();
        public HashSet<int> MedicationPlanIds { get; } = new();
    }

    private readonly IHubContext<ChatHub> _hub;
    private readonly ILogger<LiveUpdateInterceptor> _logger;
    private readonly ConditionalWeakTable<DbContext, Changes> _pending = new();

    public LiveUpdateInterceptor(IHubContext<ChatHub> hub, ILogger<LiveUpdateInterceptor> logger)
    {
        _hub = hub;
        _logger = logger;
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        if (eventData.Context is { } db) _pending.AddOrUpdate(db, Collect(db));
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    public override async ValueTask<int> SavedChangesAsync(SaveChangesCompletedEventData eventData, int result, CancellationToken cancellationToken = default)
    {
        if (eventData.Context is { } db && _pending.TryGetValue(db, out var changes))
        {
            _pending.Remove(db);
            try
            {
                await PushAsync(db, changes, cancellationToken);
            }
            catch (Exception ex)
            {
                // Đẩy lỗi không được làm hỏng việc đã lưu; client vẫn còn tải lại định kỳ
                _logger.LogWarning(ex, "Không đẩy được tín hiệu cập nhật.");
            }
        }
        return await base.SavedChangesAsync(eventData, result, cancellationToken);
    }

    private static Changes Collect(DbContext db)
    {
        var changes = new Changes();
        foreach (var entry in db.ChangeTracker.Entries())
        {
            if (entry.State is not (EntityState.Added or EntityState.Modified or EntityState.Deleted)) continue;
            switch (entry.Entity)
            {
                case Notification n when entry.State == EntityState.Added: changes.NotifyUsers.Add(n.UserId); break;
                case IncidentReport x: Add("incidents", x.ElderlyId); break;
                case AttendanceRecord x: Add("attendance", x.ElderlyId); break;
                case HomeHandover x: Add("attendance", x.ElderlyId); break;
                case AbsenceReport x: Add("attendance", x.ElderlyId); break;
                case ShuttleRegistration x: Add("attendance", x.ElderlyId); break;
                case CareLog x: Add("health", x.ElderlyId); break;
                case MedicationRecord x:
                    changes.Topics.Add("health");
                    changes.MedicationPlanIds.Add(x.MedicationPlanId);
                    break;
            }
        }
        return changes;

        void Add(string topic, int elderlyId)
        {
            changes.Topics.Add(topic);
            changes.ElderlyIds.Add(elderlyId);
        }
    }

    private async Task PushAsync(DbContext db, Changes changes, CancellationToken ct)
    {
        if (changes.NotifyUsers.Count > 0)
            await _hub.Clients.Groups(changes.NotifyUsers.Select(ChatHub.UserGroup).ToList()).SendAsync(NotificationCreated, ct);

        if (changes.Topics.Count == 0) return;

        if (changes.MedicationPlanIds.Count > 0)
        {
            var planIds = changes.MedicationPlanIds.ToList();
            var ids = await db.Set<MedicationPlan>().Where(p => planIds.Contains(p.MedicationPlanId)).Select(p => p.ElderlyId).ToListAsync(ct);
            changes.ElderlyIds.UnionWith(ids);
        }

        var elderlyIds = changes.ElderlyIds.ToList();
        var familyUsers = await db.Set<ElderlyFamilyRelationship>()
            .Where(r => elderlyIds.Contains(r.ElderlyId))
            .Select(r => r.FamilyMember.UserId)
            .ToListAsync(ct);

        var groups = familyUsers.Distinct().Select(id => ChatHub.UserGroup(id)).ToList();
        groups.Add(ChatHub.ManagersGroup);
        groups.Add(ChatHub.StaffGroup);
        await _hub.Clients.Groups(groups).SendAsync(DataChanged, changes.Topics.ToArray(), ct);
    }
}
