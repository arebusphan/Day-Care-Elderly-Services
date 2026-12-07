import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";
import type { ChatMessage } from "./messageService";
import { getFreshToken } from "./api";

/**
 * Kết nối SignalR dùng chung cho chat thời gian thực (BE: /hubs/chat).
 * Chỉ để NHẬN tin mới; gửi tin vẫn qua REST. Mất kết nối thì tự nối lại; màn chat vẫn hỏi lại định kỳ làm dự phòng.
 */
export interface MessageEvent {
  conversationId: number;
  elderlyId: number;
  message: ChatMessage;
}

type Listener = (e: MessageEvent) => void;

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5075";
const listeners = new Set<Listener>();
let connection: HubConnection | null = null;
let starting: { conn: HubConnection; promise: Promise<void> } | null = null;
let stopTimer: number | null = null;

function build(): HubConnection {
  const conn = new HubConnectionBuilder()
    .withUrl(`${API_BASE_URL}/hubs/chat`, {
      // Token sắp hết hạn thì làm mới trước (Ghi nhớ đăng nhập)
      accessTokenFactory: async () => (await getFreshToken()) ?? "",
      // Không gửi cookie → không cần đổi CORS (BE đang cho phép theo origin, không AllowCredentials)
      withCredentials: false,
    })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(LogLevel.Warning)
    .build();
  conn.on("messageReceived", (e: MessageEvent) => listeners.forEach((l) => l(e)));
  return conn;
}

async function ensureStarted(): Promise<void> {
  if (!localStorage.getItem("auth_token")) return;
  connection ??= build();
  const conn = connection;
  if (conn.state !== HubConnectionState.Disconnected) {
    if (starting && starting.conn === conn) return starting.promise;
    return;
  }

  if (starting?.conn !== conn) {
    const promise = conn.start().catch(() => {
      // Render đang ngủ / mạng chập chờn: bỏ qua, polling vẫn chạy; lần đăng ký sau sẽ thử lại
    }).finally(() => {
      if (starting?.conn === conn) starting = null;
    });
    starting = { conn, promise };
  }
  return starting?.promise;
}

/** Nghe tin nhắn mới. Trả về hàm hủy; hủy hết người nghe thì (sau 1 giây) đóng kết nối. */
export function onChatMessage(listener: Listener): () => void {
  listeners.add(listener);
  if (stopTimer !== null) {
    window.clearTimeout(stopTimer);
    stopTimer = null;
  }
  void ensureStarted();
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    // Chờ một chút: React (StrictMode) / đổi tab hay gỡ rồi gắn lại ngay, tránh đóng–mở liên tục
    stopTimer = window.setTimeout(() => {
      stopTimer = null;
      if (listeners.size === 0 && connection) {
        const c = connection;
        connection = null;
        void c.stop();
      }
    }, 1000);
  };
}

/** Đang nối được (để hiện chấm xanh "trực tuyến") */
export function isChatConnected(): boolean {
  return connection?.state === HubConnectionState.Connected;
}
