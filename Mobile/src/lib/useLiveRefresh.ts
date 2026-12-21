import { useEffect, useRef } from "react";
import { onLive, type LiveTopic } from "./chatHub";

/** Dữ liệu thuộc các chủ đề này đổi (BE báo qua SignalR) thì gọi refresh, gộp các tín hiệu dồn dập. */
export function useLiveRefresh(topics: LiveTopic[], refresh: () => unknown) {
  const latest = useRef(refresh);
  latest.current = refresh;
  const key = topics.join(",");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onLive((changed) => {
      if (!changed.some((topic) => key.split(",").includes(topic))) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void latest.current(), 500);
    });
    return () => { if (timer) clearTimeout(timer); off(); };
  }, [key]);
}
