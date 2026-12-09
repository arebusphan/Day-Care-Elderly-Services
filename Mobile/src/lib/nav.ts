import { router } from "expo-router";

/** Quay lại màn trước; nếu không có (mở thẳng đường dẫn / tải lại trang) thì về màn dự phòng, tránh lỗi GO_BACK */
export function goBack(fallback: string = "/") {
  if (router.canGoBack()) router.back();
  else router.replace(fallback as never);
}
