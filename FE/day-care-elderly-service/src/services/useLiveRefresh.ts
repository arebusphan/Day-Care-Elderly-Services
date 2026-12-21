import { useEffect, useRef } from "react";
import { onDataChanged, type DataTopic } from "./chatHub";

/** Dữ liệu thuộc các chủ đề này đổi (BE báo qua SignalR) thì gọi refresh, gộp các tín hiệu dồn dập. */
export function useLiveRefresh(topics: DataTopic[], refresh: () => unknown) {
  const latest = useRef(refresh);
  latest.current = refresh;
  const key = topics.join(",");
  useEffect(() => {
    let timer: number | undefined;
    const off = onDataChanged((changed) => {
      if (!changed.some((topic) => key.split(",").includes(topic))) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void latest.current(), 500);
    });
    return () => { window.clearTimeout(timer); off(); };
  }, [key]);
}
