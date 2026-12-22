import { useEffect, useState } from "react";
import { ExternalLink, EyeOff, Folder, Maximize2, Megaphone, Pin, X } from "lucide-react";
import notificationService from "../../services/notificationService";
import type { NotificationItem } from "../../services/notificationService";
import { useLanguage } from "../../i18n/LanguageContext";

const DISMISS_KEY = "family-announcement-dismissed";

/** Popup "Thông báo quan trọng" khi vào trang: liệt kê thông báo chưa đọc, chỉ hiện nếu có */
export function FamilyAnnouncementModal({ onOpenOverview }: { onOpenOverview: () => void }) {
  const { t, locale } = useLanguage();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem(DISMISS_KEY)) return;
    let alive = true;
    notificationService
      .getMine(true, 5)
      .then((res) => {
        if (!alive || !res.success || !res.data || res.data.items.length === 0) return;
        setItems(res.data.items);
        setOpen(true);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!open) return null;
  const hideForSession = () => { sessionStorage.setItem(DISMISS_KEY, "1"); setOpen(false); };

  return (
    <div className="fh-ov" role="dialog" aria-modal="true" onClick={() => setOpen(false)}>
      <div className="fh-modal" onClick={(e) => e.stopPropagation()}>
        <div className="fh-mh">
          <div className="fh-mi"><Megaphone size={20} /></div>
          <div>
            <h3>{t("modal.title")}</h3>
            <small><i>{items.length}</i>{t("modal.unread")}</small>
          </div>
          <div className="fh-sp" />
          <button className="fh-ib" title={t("common.expand")} onClick={() => { setOpen(false); onOpenOverview(); }}><Maximize2 size={18} /></button>
          <button className="fh-ib" title={t("common.close")} onClick={() => setOpen(false)}><X size={20} /></button>
        </div>
        <div className="fh-mb">
          {items.map((n) => (
            <div className="fh-mc" key={n.notificationId}>
              <div className="fh-mt">
                <h4>{n.title}</h4>
                <button className="fh-btn" onClick={() => { setOpen(false); onOpenOverview(); }}>{t("common.details")} <ExternalLink size={15} /></button>
                <span className="fh-pn"><Pin size={18} /></span>
              </div>
              <div className="fh-mm">
                <span className="fh-tag"><Folder size={12} style={{ display: "inline", marginRight: 4 }} />{n.notificationType}</span>
                <span>{new Date(n.createdAt).toLocaleString(locale, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
              </div>
              {n.message && <p>{n.message}</p>}
            </div>
          ))}
        </div>
        <div className="fh-mf">
          <button className="fh-ghost" onClick={hideForSession}><EyeOff size={16} />{t("modal.hide")}</button>
          <button className="fh-pri" onClick={() => setOpen(false)}>{t("common.close")}</button>
        </div>
      </div>
    </div>
  );
}

export default FamilyAnnouncementModal;
