import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, MessageSquare, Plus, Send, Video } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import messageService from "../services/messageService";
import type { CallInfo, ChatMessage, Conversation } from "../services/messageService";
import { isChatConnected, onChatMessage } from "../services/chatHub";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../i18n/LanguageContext";

interface Props {
  /** "family": mở cuộc trò chuyện theo người thân; "center": nhân viên / quản lý trả lời */
  mode: "family" | "center";
  /** Danh sách người thân để gia đình bắt đầu trò chuyện */
  elderlyOptions?: { elderlyId: number; fullName: string }[];
}

/** Tin mới đến ngay qua SignalR; hỏi lại định kỳ chỉ để dự phòng khi mất kết nối */
const POLL_MS = 60_000;
const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

/** SR-38: nhắn tin theo ngữ cảnh người cao tuổi giữa gia đình và nhân viên phụ trách */
export function MessagesView({ mode, elderlyOptions = [] }: Props) {
  const { tr, locale } = useLanguage();
  const formatDateTimeVN = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString(locale, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [startFor, setStartFor] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [callInfo, setCallInfo] = useState<CallInfo | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<number | null>(null);
  activeRef.current = active;
  const { user } = useAuth();

  const loadConvs = useCallback(async () => {
    try {
      const res = await messageService.conversations();
      setConvs(res.data ?? []);
      setActive((cur) => cur ?? res.data?.[0]?.conversationId ?? null);
    } catch {
      /* im lặng khi poll */
    }
  }, []);

  const loadMessages = useCallback(async (id: number) => {
    try {
      const res = await messageService.messages(id);
      setMessages(res.data ?? []);
    } catch (err) {
      toast.error(errMsg(err, tr("Không tải được tin nhắn.","Could not load messages.")));
    }
  }, []);

  useEffect(() => {
    loadConvs();
    const t = window.setInterval(loadConvs, POLL_MS);
    return () => window.clearInterval(t);
  }, [loadConvs]);

  useEffect(() => {
    if (active === null) return;
    loadMessages(active);
    const t = window.setInterval(() => loadMessages(active), POLL_MS);
    return () => window.clearInterval(t);
  }, [active, loadMessages]);

  // Chat thời gian thực: tin mới của cuộc đang mở → tải lại (đồng thời đánh dấu đã xem); cuộc khác → cập nhật danh sách
  useEffect(() => {
    const off = onChatMessage((e) => {
      if (e.conversationId === activeRef.current) {
        if (e.message.senderUserId !== user?.userId) {
          setMessages((m) => (m.some((x) => x.messageId === e.message.messageId) ? m : [...m, e.message]));
          void loadMessages(e.conversationId);
        }
      }
      void loadConvs();
    });
    const t = window.setInterval(() => setLive(isChatConnected()), 2000);
    return () => {
      off();
      window.clearInterval(t);
    };
  }, [loadConvs, loadMessages, user?.userId]);

  // Lấy sẵn số Zalo của bên kia khi đổi cuộc trò chuyện (để bấm là mở ngay, không bị chặn popup)
  useEffect(() => {
    setCallInfo(null);
    if (active === null) return;
    messageService.callInfo(active).then((res) => setCallInfo(res.data ?? null)).catch(() => setCallInfo(null));
  }, [active]);

  const callZalo = () => {
    if (!callInfo?.zaloUrl || active === null) {
      toast.error(callInfo ? tr(`${callInfo.name} chưa có số điện thoại để gọi Zalo.`,`${callInfo.name} has no phone number for Zalo calls.`) : tr("Chưa lấy được số để gọi.","Could not get the number to call."));
      return;
    }
    window.open(callInfo.zaloUrl, "_blank", "noopener");
    // Báo trong khung chat để bên kia biết mở Zalo nghe máy
    messageService
      .send(active, `📹 Đang gọi video qua Zalo cho ${callInfo.name} — vui lòng mở Zalo để nhận cuộc gọi.`)
      .then((res) => { if (res.data) setMessages((m) => [...m, res.data!]); })
      .catch(() => undefined);
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const current = convs.find((c) => c.conversationId === active) ?? null;
  const startItems = useMemo(
    () => elderlyOptions.map((e) => ({ value: String(e.elderlyId), label: e.fullName })),
    [elderlyOptions],
  );

  const start = async () => {
    if (!startFor) return;
    try {
      const res = await messageService.start(Number(startFor));
      if (!res.success || !res.data) throw new Error(res.message);
      await loadConvs();
      setActive(res.data.conversationId);
      setStartFor(null);
    } catch (err) {
      toast.error(errMsg(err, (err as Error)?.message || tr("Không mở được cuộc trò chuyện.","Could not open the conversation.")));
    }
  };

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (active === null || !text.trim()) return;
    setSending(true);
    try {
      const res = await messageService.send(active, text.trim());
      if (!res.success || !res.data) throw new Error(res.message);
      setMessages((m) => [...m, res.data!]);
      setText("");
      loadConvs();
    } catch (err) {
      toast.error(errMsg(err, (err as Error)?.message || tr("Không gửi được.","Could not send.")));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <Card size="sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm"><MessageSquare className="size-4" /> {tr("Cuộc trò chuyện","Conversations")}</CardTitle>
          {mode === "family" && startItems.length > 0 && (
            <div className="flex gap-2 pt-2">
              <Select items={startItems} value={startFor} onValueChange={(v) => setStartFor(v as string | null)}>
                <SelectTrigger className="flex-1"><SelectValue placeholder={tr("Nhắn về người thân...","Message about a relative...")} /></SelectTrigger>
                <SelectContent>
                  {startItems.map((it) => <SelectItem key={it.value} value={it.value}>{it.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button size="icon" variant="outline" onClick={start} disabled={!startFor} title={tr("Bắt đầu","Start")}><Plus /></Button>
            </div>
          )}
        </CardHeader>
        <CardContent className="px-0">
          {convs.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-muted-foreground">{tr("Chưa có cuộc trò chuyện nào.","No conversations yet.")}</p>
          ) : (
            <ul className="divide-y">
              {convs.map((c) => (
                <li key={c.conversationId}>
                  <button
                    type="button"
                    onClick={() => setActive(c.conversationId)}
                    className={`w-full px-4 py-3 text-left text-sm hover:bg-muted ${c.conversationId === active ? "bg-muted" : ""}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium">{c.elderlyName}</span>
                      {c.unreadCount > 0 && <Badge variant="destructive">{c.unreadCount}</Badge>}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {mode === "family" ? `${tr("Phụ trách","In charge")}: ${c.staffName}` : `${tr("Gia đình","Family")}: ${c.familyName}`}
                    </span>
                    {c.lastMessage && <span className="block truncate text-xs text-muted-foreground">{c.lastMessage}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card size="sm" className="min-h-[420px]">
        {current ? (
          <>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    {current.elderlyName}
                    <span
                      className={`inline-block size-2 rounded-full ${live ? "bg-emerald-500" : "bg-slate-300"}`}
                      title={live ? tr("Tin nhắn đến ngay (trực tiếp)","Messages arrive instantly (live)") : tr("Đang cập nhật định kỳ","Refreshing periodically")}
                    />
                  </CardTitle>
                  <CardDescription>
                    {mode === "family" ? `${tr("Nhân viên phụ trách","Staff in charge")}: ${current.staffName}` : `${tr("Gia đình","Family")}: ${current.familyName} · ${tr("đang giao cho","assigned to")} ${current.staffName}`}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={callZalo}
                  disabled={!callInfo?.zaloUrl}
                  title={callInfo?.zaloUrl ? `${tr("Gọi video Zalo","Zalo video call")}: ${callInfo.name} (${callInfo.role}) · ${callInfo.phone}` : callInfo ? tr(`${callInfo.name} chưa có số điện thoại`,`${callInfo.name} has no phone number`) : tr("Đang lấy số...","Getting number...")}
                >
                  <Video /> {tr("Gọi video Zalo","Zalo video call")}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-3">
              <div className="max-h-[380px] min-h-[240px] flex-1 space-y-2 overflow-y-auto rounded-lg border bg-muted/30 p-3">
                {messages.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">{tr("Hãy gửi tin nhắn đầu tiên.","Send the first message.")}</p>
                ) : (
                  messages.map((m) => (
                    <div key={m.messageId} className={`flex ${m.isMine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[75%] rounded-xl px-3 py-2 text-sm ${m.isMine ? "bg-primary text-primary-foreground" : "bg-background border"}`}>
                        {!m.isMine && <p className="text-[11px] font-semibold opacity-80">{m.senderName}</p>}
                        <p className="whitespace-pre-line">{m.content}</p>
                        <p className="mt-1 text-[10px] opacity-70">{formatDateTimeVN(m.sentAt)}{m.isMine && m.readAt ? tr(" · đã xem"," · seen") : ""}</p>
                      </div>
                    </div>
                  ))
                )}
                <div ref={bottomRef} />
              </div>
              <form onSubmit={send} className="flex items-end gap-2">
                <Textarea
                  rows={2}
                  className="flex-1"
                  placeholder={tr("Nhập tin nhắn... (Enter để gửi, Shift+Enter xuống dòng)","Type a message... (Enter to send, Shift+Enter for new line)")}
                  value={text}
                  maxLength={2000}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                />
                <Button type="submit" disabled={sending || !text.trim()}>
                  {sending ? <Loader2 className="animate-spin" /> : <Send />}
                  {tr("Gửi","Send")}
                </Button>
              </form>
            </CardContent>
          </>
        ) : (
          <CardContent className="flex h-full items-center justify-center py-16 text-sm text-muted-foreground">
            {tr("Chọn một cuộc trò chuyện.","Select a conversation.")}
          </CardContent>
        )}
      </Card>
    </div>
  );
}

export default MessagesView;
