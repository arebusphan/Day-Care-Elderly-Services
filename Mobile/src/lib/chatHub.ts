import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";
import { getFreshToken, getToken } from "./api";
import { API_URL } from "./config";
import type { ChatMessage } from "./types2";

/**
 * Kết nối SignalR dùng chung cho chat thời gian thực (BE: /hubs/chat), giống FE web services/chatHub.ts.
 * Chỉ để NHẬN tin mới; gửi tin vẫn qua REST. Mất kết nối thì tự nối lại; màn chat vẫn hỏi lại định kỳ làm dự phòng.
 */
export interface ChatEvent { conversationId: number; elderlyId: number; message: ChatMessage }
type Listener = (e: ChatEvent) => void;

export type LiveTopic = "incidents" | "attendance" | "health" | "notification";
const listeners = new Set<Listener>();
const liveListeners = new Set<(topics: LiveTopic[]) => void>();
const stateListeners = new Set<(live: boolean) => void>();
let connection: HubConnection | null = null;
let starting: Promise<void> | null = null;
let stopTimer: ReturnType<typeof setTimeout> | null = null;

const notifyState = () => { const live = isChatConnected(); stateListeners.forEach((l) => l(live)); };

function build(): HubConnection {
  const conn = new HubConnectionBuilder()
    .withUrl(`${API_URL}/hubs/chat`, { accessTokenFactory: async () => (await getFreshToken()) ?? "", withCredentials: false })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(LogLevel.None)
    .build();
  conn.on("messageReceived", (e: ChatEvent) => listeners.forEach((l) => l(e)));
  conn.on("dataChanged", (topics: LiveTopic[]) => liveListeners.forEach((l) => l(topics)));
  conn.on("notificationCreated", () => liveListeners.forEach((l) => l(["notification"])));
  conn.onreconnecting(notifyState);
  conn.onreconnected(notifyState);
  conn.onclose(notifyState);
  return conn;
}

function ensureStarted() {
  if (!getToken()) return;
  connection ??= build();
  const conn = connection;
  if (conn.state !== HubConnectionState.Disconnected || starting) return;
  // Render đang ngủ / mạng chập chờn: bỏ qua, polling vẫn chạy; lần đăng ký sau sẽ thử lại
  starting = conn.start().catch(() => undefined).finally(() => { starting = null; notifyState(); });
}

/** Nghe tin nhắn mới. Trả về hàm hủy; hết người nghe thì (sau 1 giây) đóng kết nối. */
export function onChatMessage(listener: Listener): () => void {
  return subscribe(listeners, listener);
}

/** Dữ liệu vừa đổi / có thông báo mới (chỉ là tín hiệu, nội dung lấy lại qua API). Trả về hàm hủy. */
export function onLive(listener: (topics: LiveTopic[]) => void): () => void {
  return subscribe(liveListeners, listener);
}

function subscribe<T>(set: Set<T>, listener: T): () => void {
  set.add(listener);
  if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
  ensureStarted();
  return () => {
    set.delete(listener);
    const idle = () => listeners.size === 0 && liveListeners.size === 0;
    if (!idle()) return;
    stopTimer = setTimeout(() => {
      stopTimer = null;
      if (idle() && connection) {
        const c = connection;
        connection = null;
        void c.stop().finally(notifyState);
      }
    }, 1000);
  };
}

/** Theo dõi trạng thái kết nối (chấm xanh "trực tuyến") */
export function onChatState(listener: (live: boolean) => void): () => void {
  stateListeners.add(listener);
  listener(isChatConnected());
  return () => { stateListeners.delete(listener); };
}

export const isChatConnected = () => connection?.state === HubConnectionState.Connected;
