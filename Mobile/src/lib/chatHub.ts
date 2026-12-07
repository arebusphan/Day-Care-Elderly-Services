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

const listeners = new Set<Listener>();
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
  listeners.add(listener);
  if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
  ensureStarted();
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    stopTimer = setTimeout(() => {
      stopTimer = null;
      if (listeners.size === 0 && connection) {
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
