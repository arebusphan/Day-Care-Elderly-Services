import type { CareLogPhoto } from "../services/careLogService";
import { VIDEO_LIMITS } from "../services/careLogService";
import { useLanguage } from "../i18n/LanguageContext";

const isVideo = (item: CareLogPhoto) => item.mediaType === "Video";

/** Ảnh + video đính kèm một mục care log (staff và gia đình dùng chung) */
export function CareLogMedia({ items, onRemove, disabled }: { items: CareLogPhoto[]; onRemove?: (id: number) => void; disabled?: boolean }) {
  const { tr } = useLanguage();
  if (!items?.length) return null;
  const videos = items.filter(isVideo);
  const images = items.filter((item) => !isVideo(item));
  const remove = (item: CareLogPhoto) => onRemove && (
    <button type="button" onClick={() => onRemove(item.photoId)} disabled={disabled}
      className="absolute -right-2 -top-2 z-10 rounded-full bg-rose-600 px-1.5 py-0.5 text-xs text-white"
      aria-label={isVideo(item) ? tr("Xóa video", "Delete video") : tr("Xóa ảnh", "Delete photo")}>×</button>
  );

  return <div className="mt-3 space-y-2">
    {videos.map((video) => <div key={video.photoId} className="relative w-full max-w-sm">
      {remove(video)}
      <video src={video.url} controls preload="metadata" playsInline className="w-full rounded-lg bg-black ring-1 ring-slate-200" />
      {video.durationSec != null && <p className="mt-1 text-xs text-slate-500">🎥 {tr(`Video ${video.durationSec} giây`, `Video ${video.durationSec} sec`)}</p>}
    </div>)}
    {images.length > 0 && <div className="flex flex-wrap gap-2">
      {images.map((photo) => <div key={photo.photoId} className="relative">
        {remove(photo)}
        <a href={photo.url} target="_blank" rel="noreferrer"><img src={photo.url} alt={tr("Ảnh ghi nhận chăm sóc", "Care record photo")} className="h-20 w-20 rounded-lg object-cover ring-1 ring-slate-200" /></a>
      </div>)}
    </div>}
  </div>;
}

/** Kiểm tra video trước khi tải: định dạng, dung lượng, thời lượng (đọc metadata trên trình duyệt) */
export async function checkVideoFile(file: File): Promise<string | null> {
  if (!(VIDEO_LIMITS.types as readonly string[]).includes(file.type)) return "Chỉ nhận video mp4, mov, webm.";
  if (file.size > VIDEO_LIMITS.maxBytes) return `Video tối đa ${VIDEO_LIMITS.maxBytes / (1024 * 1024)}MB.`;
  const seconds = await new Promise<number>((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement("video");
    el.preload = "metadata";
    el.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(el.duration); };
    el.onerror = () => { URL.revokeObjectURL(url); resolve(NaN); };
    el.src = url;
  });
  // Không đọc được thời lượng (một số định dạng) thì để máy chủ kiểm tra
  if (Number.isFinite(seconds) && seconds > VIDEO_LIMITS.maxSeconds + 1) {
    return `Video dài ${Math.round(seconds)} giây, tối đa ${VIDEO_LIMITS.maxSeconds} giây.`;
  }
  return null;
}

export default CareLogMedia;
