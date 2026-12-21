using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace DayCareElderlyService.API.Hubs;

/// <summary>
/// Chat thời gian thực (SignalR) cho tin nhắn gia đình ↔ trung tâm.
/// Client chỉ nghe; gửi tin vẫn qua REST POST api/messages/conversations/{id}/messages,
/// MessagesController lưu xong thì đẩy sự kiện "messageReceived" qua hub này.
/// Mỗi kết nối vào nhóm "user-{id}"; quản lý / admin vào thêm nhóm "managers" (xem được mọi cuộc trò chuyện).
/// </summary>
[Authorize]
public class ChatHub : Hub
{
    public const string Path = "/hubs/chat";
    public const string MessageReceived = "messageReceived";
    public const string ManagersGroup = "managers";
    public const string StaffGroup = "staff";

    public static string UserGroup(int userId) => $"user-{userId}";

    public override async Task OnConnectedAsync()
    {
        var idStr = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier) ?? Context.User?.FindFirstValue("sub");
        if (int.TryParse(idStr, out var userId))
            await Groups.AddToGroupAsync(Context.ConnectionId, UserGroup(userId));

        if (Context.User?.IsInRole("Center") == true || Context.User?.IsInRole("CenterManager") == true
            || Context.User?.IsInRole("Admin") == true)
            await Groups.AddToGroupAsync(Context.ConnectionId, ManagersGroup);

        if (Context.User?.IsInRole("Staff") == true)
            await Groups.AddToGroupAsync(Context.ConnectionId, StaffGroup);

        await base.OnConnectedAsync();
    }
}
