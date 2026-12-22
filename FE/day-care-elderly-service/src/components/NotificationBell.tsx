import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, Pill } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { onNotification } from "../services/chatHub";
import notificationService from "../services/notificationService";
import type { NotificationItem } from "../services/notificationService";
import { useLanguage } from "../i18n/LanguageContext";

/** Thông báo mới được đẩy qua SignalR; poll chỉ để dự phòng khi mất kết nối */
const POLL_MS = 60_000;

export function NotificationBell() {
  const { tr, locale } = useLanguage();
  const formatDateTimeVN = (iso: string) => new Date(iso).toLocaleString(locale, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await notificationService.getMine(false, 30);
      if (res.success && res.data) {
        setItems(res.data.items);
        setUnread(res.data.unreadCount);
      }
    } catch {
      // im lặng: lỗi mạng tạm thời không nên làm phiền người dùng
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    load();
    const id = window.setInterval(load, POLL_MS);
    const off = onNotification(load);
    return () => { window.clearInterval(id); off(); };
  }, [load]);

  const markRead = async (n: NotificationItem) => {
    if (n.isRead) return;
    setItems((prev) => prev.map((x) => (x.notificationId === n.notificationId ? { ...x, isRead: true } : x)));
    setUnread((u) => Math.max(0, u - 1));
    try {
      await notificationService.markRead(n.notificationId);
    } catch {
      load();
    }
  };

  const markAll = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
    setUnread(0);
    try {
      await notificationService.markAllRead();
    } catch {
      load();
    }
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) load(); }}>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="icon" className="relative" title={tr("Thông báo", "Notifications")} aria-label={tr("Thông báo", "Notifications")} />
        }
      >
        <Bell />
        {unread > 0 && (
          <Badge
            variant="destructive"
            className="absolute -top-1 -right-1 h-4 min-w-4 px-1 text-[10px] leading-none"
          >
            {unread > 99 ? "99+" : unread}
          </Badge>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-0 p-0">
        <div className="flex items-center justify-between px-3 py-2">
          <p className="text-sm font-semibold">{tr("Thông báo", "Notifications")}</p>
          <Button variant="ghost" size="xs" disabled={unread === 0} onClick={markAll}>
            <CheckCheck /> {tr("Đọc tất cả", "Mark all as read")}
          </Button>
        </div>
        <Separator />
        <div className="max-h-96 overflow-y-auto">
          {loading && items.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">{tr("Đang tải...", "Loading...")}</p>
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">{tr("Chưa có thông báo nào.", "No notifications yet.")}</p>
          ) : (
            <ul className="divide-y">
              {items.map((n) => (
                <li key={n.notificationId}>
                  <button
                    type="button"
                    onClick={() => markRead(n)}
                    className={`flex w-full gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-muted ${n.isRead ? "" : "bg-primary/5"}`}
                  >
                    <span className="mt-0.5 shrink-0 text-muted-foreground">
                      {n.notificationType === "MedicationDue" ? <Pill className="size-4 text-emerald-600" /> : <Bell className="size-4" />}
                    </span>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="flex items-start justify-between gap-2">
                        <span className={`text-sm ${n.isRead ? "" : "font-semibold"}`}>{n.title}</span>
                        {!n.isRead && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />}
                      </span>
                      <span className="block text-xs text-muted-foreground">{n.message}</span>
                      <span className="block text-[11px] text-muted-foreground/80">{formatDateTimeVN(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default NotificationBell;
