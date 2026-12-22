import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import elderlyService from "../../services/elderlyService";
import type { ElderlyProfileDto } from "../../types/elderly";
import addServiceService, { DEFAULT_ADD_SERVICES, type AddService } from "../../services/addServiceService";
import {
  billingApiService,
  type CreatePayOSRegistrationRequest,
  type PayOSRegistrationResultDto,
} from "../../services/billingApiService";
import { GROUP_TYPE_LABEL, label } from "../../lib/labels";
import { useLanguage } from "../../i18n/LanguageContext";
import { contentEn } from "../../i18n/contentEn";

/** Ngôn ngữ hiện tại cho các hàm định dạng nằm ngoài component (được set mỗi lần render) */
let CUR_LANG: "vi" | "en" = "vi";
/** Nhãn giá do hàm tính toán sinh ra (tiếng Việt) → tiếng Anh khi cần */
const enLabel = (v: string) => (CUR_LANG === "en" ? v.replace(/ buổi chuẩn/g, " standard sessions").replace(/ buổi/g, " sessions").replace(/ ngày\/tuần/g, " days/week").replace(/ ngày/g, " days").replace(/ đ/g, " VND") : v);

// =====================================================================
// TYPES
// =====================================================================

interface ServicePackage {
  id: number;
  name: string;
  totalBeds: number;
  availableSlots: number;
  target: string;
  highlights: string[];
  included: string[];
  pricingNote: string;
  pricePerDay: number;
  priceMonth3Days: number;
  priceMonthFullWeek: number;
  breakdownBase: number;
  breakdownGroupCare: number;
  breakdownSpecialized: number;
  breakdownSpecializedLabel: string;
  endOfLifeRoomIncluded?: boolean;
}


// =====================================================================
// FAKE DATA — 5 GÓI DỊCH VỤ
// =====================================================================

const DEFAULT_PACKAGES: ServicePackage[] = [
  {
    id: 1,
    name: "Cơ bản",
    totalBeds: 45,
    availableSlots: 45,
    target:
      "Chăm sóc bán trú cho người cao tuổi còn tương đối tự lập, cần sinh hoạt an toàn và giao lưu ban ngày.",
    highlights: [
      "Vận động nhẹ và giao lưu mỗi ngày",
      "2 bữa chính và 1 bữa phụ dinh dưỡng",
      "Nhật ký chăm sóc kèm ảnh gửi gia đình",
      "Nhắc và cho uống thuốc theo hướng dẫn bác sĩ",
    ],
    included: [
      "Chăm sóc bán trú 07:00 – 17:00",
      "Bữa sáng, bữa trưa, bữa phụ chiều",
      "Kiểm tra sức khỏe cơ bản mỗi sáng",
      "Hoạt động giải trí, thể dục nhẹ",
      "Nhật ký và ảnh chăm sóc hàng ngày",
    ],
    pricingNote: "Chưa bao gồm đưa đón và hỗ trợ chăm sóc tăng cường.",
    pricePerDay: 320000,
    priceMonth3Days: 3840000,
    priceMonthFullWeek: 6400000,
    breakdownBase: 6400000,
    breakdownGroupCare: 0,
    breakdownSpecialized: 0,
    breakdownSpecializedLabel: "Không có",
    endOfLifeRoomIncluded: false,
  },
  {
    id: 2,
    name: "Phục hồi chức năng",
    totalBeds: 20,
    availableSlots: 20,
    target:
      "Người cao tuổi yếu vận động hoặc cần luyện tập phục hồi theo hướng dẫn chuyên môn.",
    highlights: [
      "Bài tập tầm vận động, tập đi, thăng bằng",
      "Chương trình tập cá nhân hóa theo tiến triển",
      "Báo cáo tiến triển hằng tuần gửi gia đình",
      "Bài nặng chỉ tập buổi sáng, chiều nghỉ nhẹ",
    ],
    included: [
      "Toàn bộ quyền lợi Gói Cơ bản",
      "Vật lý trị liệu 5 buổi/tuần",
      "Dụng cụ tập chuyên dụng",
      "Báo cáo tiến triển hằng tuần",
    ],
    pricingNote: "",
    pricePerDay: 450000,
    priceMonth3Days: 5400000,
    priceMonthFullWeek: 9000000,
    breakdownBase: 6000000,
    breakdownGroupCare: 1500000,
    breakdownSpecialized: 1500000,
    breakdownSpecializedLabel: "Bài tập, dụng cụ, báo cáo tuần",
    endOfLifeRoomIncluded: false,
  },
  {
    id: 3,
    name: "Sa sút trí tuệ",
    totalBeds: 15,
    availableSlots: 15,
    target:
      "Người cao tuổi suy giảm trí nhớ mức nhẹ đến trung bình, cần được quan sát trong ngày.",
    highlights: [
      "Lịch sinh hoạt cố định mỗi ngày giúp ổn định tâm lý",
      "Hoạt động âm nhạc, gợi nhớ, thủ công đơn giản",
      "Khu vực an toàn, kiểm soát ra vào",
      "Ghi chú cách giao tiếp riêng cho từng cụ",
    ],
    included: [
      "Toàn bộ quyền lợi Gói Cơ bản",
      "Nhân viên chuyên trách sa sút trí tuệ",
      "Khu vực sinh hoạt an toàn riêng",
      "Hoạt động kích thích nhận thức mỗi ngày",
    ],
    pricingNote: "",
    pricePerDay: 500000,
    priceMonth3Days: 6000000,
    priceMonthFullWeek: 10000000,
    breakdownBase: 6000000,
    breakdownGroupCare: 1500000,
    breakdownSpecialized: 2500000,
    breakdownSpecializedLabel: "Môi trường an toàn, lịch cố định",
    endOfLifeRoomIncluded: false,
  },
  {
    id: 4,
    name: "Sau tai biến",
    totalBeds: 12,
    availableSlots: 12,
    target:
      "Người cao tuổi cần hỗ trợ sinh hoạt hoặc luyện tập nhẹ sau tai biến.",
    highlights: [
      "Đổi tư thế, vận động trị liệu chuyên sâu",
      "Tập nói, tập nuốt với kỹ thuật viên",
      "Thực đơn ăn mềm hoặc xay phù hợp",
      "Theo dõi dấu hiệu bất thường nhiều lần/ngày",
    ],
    included: [
      "Toàn bộ quyền lợi Gói Cơ bản",
      "Điều dưỡng hỗ trợ di chuyển, vệ sinh",
      "Trị liệu ngôn ngữ và nuốt",
      "Theo dõi sức khỏe liên tục",
      "Thực đơn đặc biệt",
    ],
    pricingNote: "",
    pricePerDay: 600000,
    priceMonth3Days: 7200000,
    priceMonthFullWeek: 12000000,
    breakdownBase: 6000000,
    breakdownGroupCare: 1500000,
    breakdownSpecialized: 4000000,
    breakdownSpecializedLabel: "Ăn riêng, theo dõi, hỗ trợ di chuyển",
    endOfLifeRoomIncluded: false,
  },
  {
    id: 5,
    name: "Chăm sóc tăng cường",
    totalBeds: 8,
    availableSlots: 8,
    target:
      "Người cao tuổi cần nhân viên hỗ trợ nhiều hơn trong sinh hoạt ban ngày.",
    highlights: [
      "Hỗ trợ ăn uống và di chuyển theo nhu cầu",
      "Theo dõi sức khỏe theo kế hoạch cá nhân",
      "Không gian nghỉ yên tĩnh",
      "Cập nhật tình hình thường xuyên cho gia đình",
    ],
    included: [
      "Toàn bộ quyền lợi Gói Cơ bản",
      "Hỗ trợ sinh hoạt cá nhân tăng cường",
      "Theo dõi và ghi chép riêng",
      "Liên hệ gia đình khi có thay đổi đáng chú ý",
    ],
    pricingNote: "Dịch vụ ban ngày, không thay thế chăm sóc nội trú hoặc điều trị y tế.",
    pricePerDay: 700000,
    priceMonth3Days: 8400000,
    priceMonthFullWeek: 14000000,
    breakdownBase: 6000000,
    breakdownGroupCare: 1500000,
    breakdownSpecialized: 6500000,
    breakdownSpecializedLabel: "Chăm sóc giảm nhẹ, phòng yên tĩnh",
    endOfLifeRoomIncluded: false,
  },
];


/*
// =====================================================================
// LỊCH SINH HOẠT — HOẠT ĐỘNG THAY ĐỔI THEO NGÀY (THEO GÓI)
// dayIndex: 1=T2, 2=T3, 3=T4, 4=T5, 5=T6, 6=T7
// slot: "am" = 09:00–10:30, "pm" = 13:30–15:30
// =====================================================================

type VariableSchedule = Record<
  string,
  Record<number, { am: any; pm: any }>
>;

const VARIABLE_SCHEDULES: VariableSchedule = {
  basic: {
    1: {
      am: {
        time: "09:00 – 10:30",
        name: "Thể dục buổi sáng — đi bộ sân vườn",
        description:
          "Đi bộ nhẹ nhàng quanh sân vườn, kéo giãn cơ, hít thở sâu trong không khí trong lành.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Đọc sách, báo — chia sẻ tin tức",
        description:
          "Đọc sách, báo hoặc nghe đọc. Nhóm cùng thảo luận tin tức, chia sẻ câu chuyện.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    2: {
      am: {
        time: "09:00 – 10:30",
        name: "Yoga trên ghế — bài tập thở",
        description:
          "Yoga nhẹ nhàng ngồi trên ghế: xoay cổ, vai, bài tập thở sâu giúp thư giãn.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Chơi cờ tướng, đánh bài, xếp hình",
        description:
          "Hoạt động trí tuệ: cờ tướng, bài, xếp hình. Giao lưu và kích thích tư duy.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    3: {
      am: {
        time: "09:00 – 10:30",
        name: "Tập dưỡng sinh, vận động nhịp nhàng",
        description:
          "Bài tập dưỡng sinh theo nhạc nhẹ, vận động toàn thân nhịp nhàng, không gắng sức.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Thủ công — làm thiệp, gấp giấy, tô màu",
        description:
          "Hoạt động sáng tạo: làm thiệp, gấp hoa giấy, tô màu tranh. Rèn vận động tinh.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    4: {
      am: {
        time: "09:00 – 10:30",
        name: "Đi bộ kết hợp nghe nhạc",
        description:
          "Đi bộ chậm rãi trong khuôn viên, vừa đi vừa nghe nhạc nhẹ qua loa ngoài.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Xem phim tài liệu, ca nhạc",
        description:
          "Chiếu phim tài liệu ngắn hoặc chương trình ca nhạc. Cùng thưởng thức và bình luận.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    5: {
      am: {
        time: "09:00 – 10:30",
        name: "Thể dục với bóng mềm và dây thun",
        description:
          "Bài tập với bóng mềm và dây thun: tung bắt, kéo giãn. Vui và hiệu quả.",
        intensity: "Nhẹ – vừa",
        suitableFor: "Người vận động tốt",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Câu lạc bộ kể chuyện, hồi tưởng",
        description:
          "Cùng kể lại kỷ niệm xưa, chia sẻ câu chuyện cuộc đời. Kết nối và vui vẻ.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    6: {
      am: {
        time: "09:00 – 10:30",
        name: "Tự do — thư giãn, trò chuyện",
        description:
          "Thời gian tự do: đọc sách, trò chuyện với bạn, ngồi thư giãn ngoài sân.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Sinh hoạt nhóm — hát karaoke, đố vui",
        description:
          "Karaoke bài hát quen thuộc, đố vui kiến thức. Sôi nổi và gắn kết.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
  },
  rehab: {
    1: {
      am: {
        time: "09:00 – 10:30",
        name: "Tập tầm vận động khớp",
        description:
          "Bài tập xoay vai, khuỷu tay, cổ tay, cổ chân. Phục hồi biên độ vận động.",
        intensity: "Vừa",
        suitableFor: "Người yếu vận động",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Tập đi với thanh song song",
        description:
          "Tập đi dọc thanh song song, có nhân viên hỗ trợ. Rèn sức mạnh chân và thăng bằng.",
        intensity: "Vừa",
        suitableFor: "Người sau phẫu thuật khớp",
        type: "variable",
      },
    },
    2: {
      am: {
        time: "09:00 – 10:30",
        name: "Tập thăng bằng — đứng, bước qua vật cản",
        description:
          "Đứng một chân, bước qua vật cản thấp, xoay người. Cải thiện thăng bằng.",
        intensity: "Vừa",
        suitableFor: "Người yếu thăng bằng",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Tập vận động tinh — cầm nắm, xoay vặn",
        description:
          "Bài tập tay: cầm nắm vật nhỏ, xoay vặn nắp chai, xâu hạt. Phục hồi vận động tinh.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    3: {
      am: {
        time: "09:00 – 10:30",
        name: "Bài tập sức bền — đạp xe, kéo dây",
        description:
          "Đạp xe tại chỗ, kéo dây đàn hồi. Tăng sức bền cơ và tim mạch.",
        intensity: "Vừa – nặng",
        suitableFor: "Người sức khỏe ổn định",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Đi bộ có hỗ trợ trong hành lang",
        description:
          "Đi bộ với khung tập đi hoặc nạng dọc hành lang. Nhân viên đi kèm.",
        intensity: "Vừa",
        suitableFor: "Người yếu vận động",
        type: "variable",
      },
    },
    4: {
      am: {
        time: "09:00 – 10:30",
        name: "Tập với tạ nhẹ và dụng cụ chuyên dụng",
        description:
          "Nâng tạ nhẹ (0.5–1kg), sử dụng dụng cụ phục hồi chuyên dụng. Có hướng dẫn.",
        intensity: "Vừa",
        suitableFor: "Người đang phục hồi",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Tập lên xuống bậc thang",
        description:
          "Tập lên xuống bậc thang thấp, có tay vịn và nhân viên hỗ trợ. Rèn sức mạnh chân.",
        intensity: "Vừa – nặng",
        suitableFor: "Người tiến triển tốt",
        type: "variable",
      },
    },
    5: {
      am: {
        time: "09:00 – 10:30",
        name: "Đánh giá tiến triển tuần",
        description:
          "Đo lường khả năng vận động, ghi nhận tiến triển, điều chỉnh bài tập cho tuần tới.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Bài tập duy trì — lặp lại bài tốt nhất",
        description:
          "Lặp lại các bài tập hiệu quả nhất trong tuần để củng cố kết quả.",
        intensity: "Vừa",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    6: {
      am: {
        time: "09:00 – 10:30",
        name: "Yoga phục hồi nhẹ nhàng",
        description:
          "Yoga nhẹ tập trung vào thở, kéo giãn. Giúp cơ thể hồi phục sau tuần tập.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Thư giãn, massage nhẹ, ngâm chân",
        description:
          "Massage tay chân nhẹ nhàng, ngâm chân nước ấm. Thư giãn cuối tuần.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
  },
  dementia: {
    1: {
      am: {
        time: "09:00 – 10:30",
        name: "Bài tập gợi nhớ với hình ảnh",
        description:
          "Xem hình ảnh quen thuộc: gia đình, quê hương, món ăn. Gọi tên và kể chuyện liên quan.",
        intensity: "Nhẹ",
        suitableFor: "Người hay quên",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Nghe nhạc quen thuộc — bài hát thời trẻ",
        description:
          "Nghe các bài hát từ thời trẻ, vỗ tay theo nhạc, hát theo nếu nhớ. Kích thích trí nhớ dài hạn.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    2: {
      am: {
        time: "09:00 – 10:30",
        name: "Xếp hình, phân loại đồ vật theo màu",
        description:
          "Xếp hình đơn giản, phân loại đồ vật theo màu sắc hoặc hình dạng. Kích thích nhận thức.",
        intensity: "Nhẹ",
        suitableFor: "Người cần kích thích nhận thức",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Kể chuyện có hướng dẫn",
        description:
          "Nhân viên gợi ý đầu câu chuyện, cụ hoàn thành. Rèn khả năng diễn đạt và nhớ.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    3: {
      am: {
        time: "09:00 – 10:30",
        name: "Nhận diện đồ vật, ghép đôi hình ảnh",
        description:
          "Bài tập nhận diện: tên gọi đồ vật, ghép đôi hình ảnh giống nhau. Có hỗ trợ.",
        intensity: "Nhẹ",
        suitableFor: "Người suy giảm nhận thức",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Vẽ tranh, tô màu — bài mẫu đơn giản",
        description:
          "Tô màu tranh in sẵn hoặc vẽ tự do. Kích thích sáng tạo và vận động tay.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    4: {
      am: {
        time: "09:00 – 10:30",
        name: "Trò chơi ghép đôi, lật thẻ nhớ",
        description:
          "Lật thẻ tìm cặp giống nhau. Trò chơi vui nhộn rèn trí nhớ ngắn hạn.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Xem album ảnh gia đình, kể về quá khứ",
        description:
          "Xem ảnh gia đình do người thân cung cấp. Nhân viên gợi chuyện, cụ hồi tưởng.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    5: {
      am: {
        time: "09:00 – 10:30",
        name: "Hát các bài hát cũ",
        description:
          "Cùng hát các bài hát quen thuộc: nhạc trữ tình, dân ca. Kích thích trí nhớ dài hạn.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Hoạt động cảm giác — sờ, ngửi, nếm",
        description:
          "Sờ các loại vải, ngửi thảo mộc, nếm trái cây. Kích thích giác quan.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    6: {
      am: {
        time: "09:00 – 10:30",
        name: "Đi dạo sân vườn an toàn",
        description:
          "Đi dạo trong khu vườn an toàn có hàng rào, nhân viên đi kèm. Không khí trong lành.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người (cần giám sát)",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Xem phim ngắn, thư giãn",
        description:
          "Chiếu phim hoạt hình ngắn hoặc phim tài liệu nhẹ nhàng. Thư giãn cuối tuần.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
  },
  stroke: {
    1: {
      am: {
        time: "09:00 – 10:30",
        name: "Vận động trị liệu tay — bên liệt",
        description:
          "Bài tập tập trung vào tay bên yếu/liệt: co duỗi, xoay cổ tay, nắm mở bàn tay.",
        intensity: "Vừa",
        suitableFor: "Người yếu/liệt nửa người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Tập nói, phát âm — luyện cơ miệng",
        description:
          "Tập phát âm từ đơn giản, luyện cơ miệng, lưỡi. Kỹ thuật viên hướng dẫn 1:1.",
        intensity: "Nhẹ",
        suitableFor: "Người khó nói",
        type: "variable",
      },
    },
    2: {
      am: {
        time: "09:00 – 10:30",
        name: "Tập nuốt an toàn",
        description:
          "Hướng dẫn kỹ thuật nuốt đúng cách, tập với nước đặc, thức ăn mềm. Phòng sặc.",
        intensity: "Nhẹ – vừa",
        suitableFor: "Người khó nuốt",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Vận động trị liệu chân",
        description:
          "Bài tập duỗi, co, xoay cổ chân, đầu gối. Tập đạp chân trên giường hoặc ghế.",
        intensity: "Vừa",
        suitableFor: "Người yếu chân",
        type: "variable",
      },
    },
    3: {
      am: {
        time: "09:00 – 10:30",
        name: "Đổi tư thế, xoay trở",
        description:
          "Hỗ trợ đổi tư thế nằm, ngồi. Phòng ngừa loét do nằm lâu. Xoa bóp nhẹ.",
        intensity: "Nhẹ",
        suitableFor: "Người nằm nhiều",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Tập cầm nắm — thìa, bút, ly",
        description:
          "Tập cầm nắm vật dụng hàng ngày: thìa, bút, ly nước. Phục hồi khả năng tự phục vụ.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    4: {
      am: {
        time: "09:00 – 10:30",
        name: "Tập đi có hỗ trợ",
        description:
          "Tập đi với khung tập đi hoặc nạng, có nhân viên kèm. Rèn sức mạnh và thăng bằng.",
        intensity: "Vừa – nặng",
        suitableFor: "Người có tiến triển",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Bài tập giao tiếp — chỉ hình, viết bảng",
        description:
          "Chỉ vào hình ảnh để diễn đạt, viết lên bảng. Tìm cách giao tiếp thay lời nói.",
        intensity: "Nhẹ",
        suitableFor: "Người khó nói",
        type: "variable",
      },
    },
    5: {
      am: {
        time: "09:00 – 10:30",
        name: "Đánh giá tiến triển tuần",
        description:
          "Phối hợp bác sĩ đánh giá: sức mạnh cơ, khả năng nói, nuốt. Ghi nhận và điều chỉnh.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Tập phối hợp tay-mắt",
        description:
          "Bắt bóng mềm, xâu hạt, vẽ theo mẫu. Rèn phối hợp tay-mắt và tập trung.",
        intensity: "Nhẹ – vừa",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    6: {
      am: {
        time: "09:00 – 10:30",
        name: "Tập nhẹ nhàng, nghỉ ngơi chủ động",
        description:
          "Bài tập nhẹ cuối tuần: kéo giãn, xoay khớp. Không gắng sức, tập trung hồi phục.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Thư giãn, nghe nhạc, massage nhẹ",
        description:
          "Nghe nhạc thư giãn, massage tay chân nhẹ nhàng. Cuối tuần thoải mái.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
  },
  endoflife: {
    1: {
      am: {
        time: "09:00 – 10:30",
        name: "Hoạt động nhẹ theo ý cụ",
        description:
          "Ngồi ngoài ban công nghe chim, ngắm cây xanh, hoặc nằm nghỉ. Theo sức khỏe và ý nguyện.",
        intensity: "Nhẹ",
        suitableFor: "Theo sức khỏe",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Đọc sách cho nghe, kể chuyện nhẹ nhàng",
        description:
          "Nhân viên đọc sách, kể chuyện cho cụ nghe. Nội dung nhẹ nhàng, ấm áp.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    2: {
      am: {
        time: "09:00 – 10:30",
        name: "Massage tay chân nhẹ nhàng",
        description:
          "Xoa bóp tay chân nhẹ nhàng, thoa kem dưỡng. Giúp tuần hoàn và thoải mái.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Trò chuyện, tâm sự — đồng hành",
        description:
          "Nhân viên chăm sóc ngồi bên cạnh, trò chuyện, lắng nghe. Đồng hành tinh thần.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    3: {
      am: {
        time: "09:00 – 10:30",
        name: "Ngồi thư giãn ngoài sân",
        description:
          "Ra ngoài sân hít thở không khí, ngắm cảnh. Nhân viên đi kèm hỗ trợ.",
        intensity: "Nhẹ",
        suitableFor: "Theo sức khỏe",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Nghe nhạc yêu thích, xem ảnh gia đình",
        description:
          "Phát nhạc theo sở thích, xem ảnh gia đình trên máy tính bảng. Ấm cúng.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    4: {
      am: {
        time: "09:00 – 10:30",
        name: "Hoạt động theo tình trạng sức khỏe",
        description:
          "Tùy tình trạng trong ngày: vận động nhẹ, nghỉ ngơi, hoặc hoạt động theo ý cụ.",
        intensity: "Nhẹ",
        suitableFor: "Theo sức khỏe",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Gọi video gia đình",
        description:
          "Nhân viên hỗ trợ kết nối gọi video với gia đình. Giữ liên lạc thường xuyên.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    5: {
      am: {
        time: "09:00 – 10:30",
        name: "Chăm sóc thoải mái — xoa bóp, dưỡng da",
        description:
          "Xoa bóp nhẹ nhàng, thoa kem dưỡng da. Chăm sóc thoải mái, không đau.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Hoạt động cảm giác — hoa, vải mềm",
        description:
          "Ngửi hoa, chạm vải mềm, nghe nhạc nhẹ. Kích thích giác quan nhẹ nhàng.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
    },
    6: {
      am: {
        time: "09:00 – 10:30",
        name: "Nghỉ ngơi, thư giãn — không gian yên tĩnh",
        description:
          "Nghỉ ngơi trong phòng yên tĩnh. Nhân viên kiểm tra định kỳ.",
        intensity: "Nhẹ",
        suitableFor: "Mọi người",
        type: "variable",
      },
      pm: {
        time: "13:30 – 15:30",
        name: "Sinh hoạt nhẹ theo ý cụ",
        description:
          "Hoạt động cuối tuần nhẹ nhàng theo ý cụ: nghe nhạc, xem ảnh, trò chuyện.",
        intensity: "Nhẹ",
        suitableFor: "Theo sức khỏe",
        type: "variable",
      },
    },
  },
};
*/

// =====================================================================
// DỮ LIỆU PHÒNG & GIƯỜNG — FAKE DATA
// =====================================================================

function fmt(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatCurrency(amount: number): string {
  return CUR_LANG === "en" ? amount.toLocaleString("en-GB") + " VND" : amount.toLocaleString("vi-VN") + " đ";
}

function getDayOfWeek(d: Date): number {
  const day = d.getDay(); // 0=Sun, 1=Mon...6=Sat
  return day === 0 ? 7 : day; // 1=Mon...7=Sun
}

function isSunday(d: Date): boolean {
  return d.getDay() === 0;
}

function dateStr(d: Date): string {
  return fmt(d);
}

function parseDateStr(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDateVN(d: Date): string {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

function getTomorrow(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 1);
  return d;
}

function getMonthEndDate(startDate: Date): Date {
  const end = new Date(startDate);
  end.setMonth(end.getMonth() + 1);
  end.setDate(end.getDate() - 1);
  return end;
}

function getPatternDays(pattern: string): number[] {
  if (pattern === "all") return [1, 2, 3, 4, 5];
  if (pattern === "mwf") return [1, 3, 5];
  if (pattern === "tts") return [2, 4, 6];
  return [];
}

function listDatesInRange(
  startDate: Date,
  endDate: Date,
  daysOfWeek: number[]
): string[] {
  const dates: string[] = [];
  const d = new Date(startDate);
  while (d <= endDate) {
    const dow = getDayOfWeek(d);
    if (daysOfWeek.includes(dow)) dates.push(dateStr(d));
    d.setDate(d.getDate() + 1);
  }
  return dates;
}

function calculatePrice(
  pkg: ServicePackage,
  regType: "daily" | "monthly",
  monthlyPattern: string,
  monthlyStartDate: string,
  numDays: number,
  roomType: "large" | "small",
  mobilityStatus: string
): {
  packagePrice: number;
  supportSurcharge: number;
  roomSurcharge: number;
  total: number;
  packagePriceLabel: string;
  supportLabel: string;
  roomLabel: string;
} {
  let packagePrice = 0;
  let supportSurcharge = 0;
  let roomSurcharge = 0;
  let packagePriceLabel = "";
  let supportLabel = "";
  let roomLabel = "";

  const isBasic = pkg.name.toLowerCase().includes("cơ bản");
  const isEndOfLife = pkg.endOfLifeRoomIncluded;

  if (regType === "daily") {
    packagePrice = pkg.pricePerDay * numDays;
    packagePriceLabel = `${formatCurrency(pkg.pricePerDay)} × ${numDays} ngày`;

    if (isBasic && (mobilityStatus === "Support" || mobilityStatus === "Cần hỗ trợ")) {
      supportSurcharge = 75000 * numDays;
      supportLabel = `75.000 đ × ${numDays} ngày`;
    }

    if (roomType === "small" && !isEndOfLife) {
      roomSurcharge = 60000 * numDays;
      roomLabel = `60.000 đ × ${numDays} ngày`;
    }
  } else {
    // monthly
    const referenceDate = monthlyStartDate ? parseDateStr(monthlyStartDate) : new Date();
    const monthStart = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1);
    const monthEnd = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 0);
    const standardVisits = listDatesInRange(monthStart, monthEnd, getPatternDays(monthlyPattern)).length || (monthlyPattern === "all" ? 20 : 12);
    const standardMonthlyPrice = monthlyPattern === "all" ? pkg.priceMonthFullWeek : pkg.priceMonth3Days;
    packagePrice = Math.round((standardMonthlyPrice * numDays) / standardVisits);
    const scheduleLabel = monthlyPattern === "all" ? "5 ngày/tuần (T2–T6)" : monthlyPattern === "mwf" ? "T2–4–6" : "T3–5–7";
    packagePriceLabel = `${formatCurrency(standardMonthlyPrice)} / ${standardVisits} buổi chuẩn × ${numDays} buổi (${scheduleLabel})`;

    if (isBasic && (mobilityStatus === "Support" || mobilityStatus === "Cần hỗ trợ")) {
      supportSurcharge = 75000 * numDays;
      supportLabel = `75.000 đ × ${numDays} buổi`;
    }

    if (roomType === "small" && !isEndOfLife) {
      roomSurcharge = 60000 * numDays;
      roomLabel = `60.000 đ × ${numDays} buổi`;
    }
  }

  return {
    packagePrice,
    supportSurcharge,
    roomSurcharge,
    total: packagePrice + supportSurcharge + roomSurcharge,
    packagePriceLabel,
    supportLabel,
    roomLabel,
  };
}

interface ServicePackagesViewProps {
  elderlyList?: ElderlyProfileDto[];
  onBackToProfile?: () => void;
  onNavigateToBilling?: () => void;
  onNavigateToAddServices?: () => void;
}

export const ServicePackagesView: React.FC<ServicePackagesViewProps> = ({
  onBackToProfile,
  onNavigateToBilling,
  onNavigateToAddServices,
}) => {
  const { tr, lang } = useLanguage();
  CUR_LANG = lang;
  const cx = (v?: string | null) => contentEn(lang, v);
  // ---- State ----
  const [currentStep, setCurrentStep] = useState(1);
  const [selectedPackageId, setSelectedPackageId] = useState<number | null>(null);
  const [addServices, setAddServices] = useState<AddService[]>(DEFAULT_ADD_SERVICES);
  const [selectedAddServiceIds, setSelectedAddServiceIds] = useState<number[]>([]);

  // Step 2
  const [selectedElderlyId, setSelectedElderlyId] = useState<number | null>(null);
  const [regType, setRegType] = useState<"daily" | "monthly">("monthly");
  const [monthlyPattern, setMonthlyPattern] = useState("all");
  const [monthlyStartDate, setMonthlyStartDate] = useState("");
  const [dailySelectedDates, setDailySelectedDates] = useState<string[]>([]);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const t = getTomorrow();
    return { year: t.getFullYear(), month: t.getMonth() };
  });

  // Step 3
  const [roomType, setRoomType] = useState<"large" | "small">("large");

  // Thanh toán
  const [holdActive, setHoldActive] = useState(false);
  const [countdown, setCountdown] = useState(900);
  const [paymentStatus, setPaymentStatus] = useState<"pending" | "success" | "failed" | "expired" | null>(null);
  const [cancellationPolicyAccepted, setCancellationPolicyAccepted] = useState(false);
  const [registrationCode, setRegistrationCode] = useState("");
  const [payosInfo, setPayosInfo] = useState<PayOSRegistrationResultDto | null>(null);
  const [isCheckingPayment, setIsCheckingPayment] = useState(false);

  // Data
  const [packages, setPackages] = useState<ServicePackage[]>(DEFAULT_PACKAGES);
  const [elderlyProfiles, setElderlyProfiles] = useState<ElderlyProfileDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sessionRegistrations, setSessionRegistrations] = useState<
    { elderlyId: number; dates: string[] }[]
  >([]);

  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load elderly profiles and active packages
  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      try {
        const [elderlyRes, pkgRes, addServiceRes] = await Promise.all([
          elderlyService.getMyElderlyProfiles(),
          billingApiService.getActivePackages(),
          addServiceService.list().catch(() => null),
        ]);
        if (elderlyRes.success && elderlyRes.data) {
          setElderlyProfiles(elderlyRes.data);
          if (elderlyRes.data.length > 0) setSelectedElderlyId(elderlyRes.data[0].elderlyId);
        }
        if (pkgRes.success && pkgRes.data && pkgRes.data.length > 0) {
          const mapped: ServicePackage[] = pkgRes.data.map((dto) => ({
            id: dto.packageId,
            name: dto.packageName,
            totalBeds: dto.totalSlots,
            availableSlots: dto.availableSlots,
            target: dto.targetAudience || dto.description || "",
            highlights: dto.highlights || [],
            included: dto.includedServices || [],
            pricingNote: dto.pricingNote || "",
            pricePerDay: dto.pricePerDay,
            priceMonth3Days: dto.priceMonth3Days,
            priceMonthFullWeek: dto.priceMonthFullWeek,
            breakdownBase: 0,
            breakdownGroupCare: 0,
            breakdownSpecialized: 0,
            breakdownSpecializedLabel: "",
            endOfLifeRoomIncluded: dto.endOfLifeRoomIncluded,
          }));
          setPackages(mapped);
        }
        if (addServiceRes?.success && addServiceRes.data?.length) setAddServices(addServiceRes.data);
      } catch (err) {
        console.error("Lỗi tải dữ liệu:", err);
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, []);

  // Countdown timer
  useEffect(() => {
    if (holdActive && countdown > 0) {
      countdownRef.current = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            setHoldActive(false);
            setPaymentStatus("expired");
            if (countdownRef.current) clearInterval(countdownRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => {
        if (countdownRef.current) clearInterval(countdownRef.current);
      };
    }
  }, [holdActive]);

  // ---- Derived values ----
  const selectedPackage = packages.find(
    (p) => p.id === selectedPackageId
  );
  const selectedElderly = elderlyProfiles.find(
    (e) => e.elderlyId === selectedElderlyId
  );

  const selectedDates = useMemo((): string[] => {
    if (regType === "daily") return dailySelectedDates;
    if (!monthlyStartDate) return [];
    const start = parseDateStr(monthlyStartDate);
    const end = getMonthEndDate(start);
    return listDatesInRange(start, end, getPatternDays(monthlyPattern));
  }, [regType, dailySelectedDates, monthlyStartDate, monthlyPattern]);

  const totalDays = selectedDates.length;
  const addServiceCost = useMemo(() => selectedAddServiceIds.reduce((sum, id) => {
    const service = addServices.find((item) => item.addServiceId === id);
    if (!service) return sum;
    const fallback: Record<string, number> = { DIABETES_CARE: 150000, HYPERTENSION_CARE: 120000, HEART_CARE: 180000, RESPIRATORY_CARE: 150000, CHRONIC_CARE: 120000, SPECIAL_NUTRITION: 80000, SHUTTLE: 50000, MEDICATION_DELIVERY: 30000, EXTRA_MEAL: 45000 };
    const unitPrice = service.priceAmount || fallback[service.code] || 0;
    const quantity = service.code === "MEDICATION_DELIVERY" ? 1 : Math.max(totalDays, 1);
    return sum + unitPrice * quantity;
  }, 0), [selectedAddServiceIds, addServices, totalDays]);
  const monthlyEndDate = useMemo(() => {
    if (!monthlyStartDate) return "";
    const start = parseDateStr(monthlyStartDate);
    const end = getMonthEndDate(start);
    return formatDateVN(end);
  }, [monthlyStartDate]);

  const pricing = useMemo(() => {
    if (!selectedPackage || !selectedElderly) return null;
    return calculatePrice(
      selectedPackage,
      regType,
      monthlyPattern,
      monthlyStartDate,
      totalDays,
      roomType,
      selectedElderly.mobilityStatus
    );
  }, [selectedPackage, selectedElderly, regType, monthlyPattern, monthlyStartDate, totalDays, roomType]);

  const registrationTotal = (pricing?.total ?? 0) + addServiceCost;

  // Check overlap with session registrations
  const overlapError = useMemo(() => {
    if (!selectedElderlyId || selectedDates.length === 0) return "";
    const existing = sessionRegistrations.filter(
      (r) => r.elderlyId === selectedElderlyId
    );
    for (const reg of existing) {
      const overlap = selectedDates.filter((d) => reg.dates.includes(d));
      if (overlap.length > 0) {
        return tr(`Người này đã có đăng ký trùng ${overlap.length} ngày. Vui lòng chọn ngày khác hoặc chọn người khác.`,`This person already has registrations overlapping ${overlap.length} day(s). Please choose other dates or another person.`);
      }
    }
    return "";
  }, [selectedElderlyId, selectedDates, sessionRegistrations]);

  // ---- Handlers ----
  const handleSelectPackage = (pkgId: number) => {
    const pkg = packages.find((p) => p.id === pkgId);
    if (!pkg) return;
    if (pkg.availableSlots === 0) return; // Hết chỗ
    setSelectedPackageId(pkgId);
  };

  const handleConfirmPackage = () => {
    if (!selectedPackageId) return;
    setCurrentStep(2);
  };

  const handleGoToStep3 = () => {
    if (!selectedElderlyId) return;
    if (selectedDates.length === 0) return;
    if (overlapError) return;
    // Reset step 3
    const pkg = packages.find((p) => p.id === selectedPackageId);
    if (pkg?.endOfLifeRoomIncluded) {
      setRoomType("small");
    } else {
      setRoomType("large");
    }
    setCurrentStep(4);
  };

  const handleGoToStep4 = () => {
    setCurrentStep(5);
    setCancellationPolicyAccepted(false);
    setHoldActive(false);
    setPaymentStatus(null);
    setPayosInfo(null);
    setCountdown(900);
  };

  const completePayOSSuccess = useCallback(
    async (regCode?: string) => {
      if (countdownRef.current) clearInterval(countdownRef.current);
      setHoldActive(false);
      if (regCode) setRegistrationCode(regCode);
      setPaymentStatus("success");
      if (selectedElderlyId) {
        setSessionRegistrations((prev) => [
          ...prev,
          { elderlyId: selectedElderlyId, dates: selectedDates },
        ]);
      }
      try {
        const refreshPkg = await billingApiService.getActivePackages();
        if (refreshPkg.success && refreshPkg.data) {
          setPackages((prev) =>
            prev.map((p) => {
              const updated = refreshPkg.data?.find((d) => d.packageId === p.id);
              return updated ? { ...p, availableSlots: updated.availableSlots } : p;
            })
          );
        }
      } catch (err) {
        console.error("Lỗi cập nhật danh sách gói:", err);
      }
    },
    [selectedElderlyId, selectedDates]
  );

  const checkPayOSStatusOnce = useCallback(
    async (orderCode: number, showPendingAlert = false) => {
      try {
        const res = await billingApiService.getPayOSStatus(orderCode);
        if (!res.success || !res.data) return;

        const status = (res.data.status || "").toUpperCase();
        if (status === "PAID") {
          await completePayOSSuccess(res.data.registrationCode);
        } else if (status === "CANCELLED") {
          if (countdownRef.current) clearInterval(countdownRef.current);
          setHoldActive(false);
          setPaymentStatus("failed");
        } else if (status === "EXPIRED") {
          if (countdownRef.current) clearInterval(countdownRef.current);
          setHoldActive(false);
          setPaymentStatus("expired");
        } else if (showPendingAlert) {
          alert(tr("Hệ thống chưa ghi nhận thanh toán. Vui lòng hoàn tất chuyển khoản hoặc đợi vài giây rồi thử lại.","The system has not recorded your payment yet. Please complete the transfer or wait a few seconds and try again."));
        }
      } catch (err) {
        console.error("Lỗi kiểm tra trạng thái PayOS:", err);
      }
    },
    [completePayOSSuccess]
  );

  // Tự động kiểm tra trạng thái PayOS mỗi 3 giây khi đang chờ thanh toán
  useEffect(() => {
    if (paymentStatus !== "pending" || !payosInfo?.orderCode) return;

    const interval = setInterval(() => {
      void checkPayOSStatusOnce(payosInfo.orderCode, false);
    }, 3000);

    return () => clearInterval(interval);
  }, [paymentStatus, payosInfo?.orderCode, checkPayOSStatusOnce]);

  const handleHoldAndPay = async () => {
    if (!selectedPackage || !selectedElderly || !pricing || !cancellationPolicyAccepted) return;

    setIsSubmitting(true);
    try {
      const startIso =
        regType === "monthly"
          ? monthlyStartDate || fmt(new Date())
          : selectedDates[0] || fmt(new Date());
      const endIso =
        regType === "monthly" && monthlyStartDate
          ? fmt(getMonthEndDate(parseDateStr(monthlyStartDate)))
          : selectedDates[selectedDates.length - 1] || startIso;

      const returnUrl = `${window.location.origin}/dashboard/family`;
      const req: CreatePayOSRegistrationRequest = {
        packageId: selectedPackage.id,
        elderlyId: selectedElderly.elderlyId,
        registrationType: regType,
        monthlyPattern: regType === "monthly" ? monthlyPattern : undefined,
        startDate: startIso,
        endDate: endIso,
        roomType: roomType,
        totalDays: totalDays,
        packagePrice: pricing.packagePrice,
        supportSurcharge: pricing.supportSurcharge,
        roomSurcharge: pricing.roomSurcharge,
        totalAmount: registrationTotal,
        additionalServiceIds: selectedAddServiceIds,
        selectedDates: selectedDates,
        cancellationPolicyAccepted: true,
        paymentMethod: "Chuyển khoản QR (PayOS)",
        returnUrl,
        cancelUrl: returnUrl,
      };

      const res = await billingApiService.createPayOSPayment(req);
      if (res.success && res.data) {
        setPayosInfo(res.data);
        setRegistrationCode(res.data.registrationCode);
        setHoldActive(true);
        setCountdown(900);
        setPaymentStatus("pending");
      } else {
        alert(res.message || tr("Không thể tạo liên kết thanh toán PayOS.","Could not create the PayOS payment link."));
      }
    } catch (err: any) {
      console.error("Lỗi tạo thanh toán PayOS:", err);
      alert(err?.response?.data?.message || tr("Có lỗi xảy ra khi khởi tạo thanh toán PayOS.","An error occurred while starting the PayOS payment."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckPayOSNow = async () => {
    if (!payosInfo?.orderCode) return;
    setIsCheckingPayment(true);
    try {
      await checkPayOSStatusOnce(payosInfo.orderCode, true);
    } finally {
      setIsCheckingPayment(false);
    }
  };

  const handleCancelPayOS = async () => {
    if (countdownRef.current) clearInterval(countdownRef.current);
    setHoldActive(false);
    if (payosInfo?.orderCode) {
      try {
        await billingApiService.cancelPayOSPayment(payosInfo.orderCode);
      } catch (err) {
        console.error("Lỗi hủy giao dịch PayOS:", err);
      }
    }
    setPaymentStatus("failed");
  };

  const handleStartOver = () => {
    setCurrentStep(1);
    setSelectedPackageId(null);
    setSelectedAddServiceIds([]);
    setSelectedElderlyId(elderlyProfiles.length > 0 ? elderlyProfiles[0].elderlyId : null);
    setRegType("monthly");
    setMonthlyPattern("all");
    setMonthlyStartDate("");
    setDailySelectedDates([]);
    setRoomType("large");
    setHoldActive(false);
    setPaymentStatus(null);
    setPayosInfo(null);
    setCountdown(900);
    setRegistrationCode("");
  };

  const handleToggleDate = useCallback(
    (dateString: string) => {
      setDailySelectedDates((prev) =>
        prev.includes(dateString)
          ? prev.filter((d) => d !== dateString)
          : [...prev, dateString]
      );
    },
    []
  );


  // ---- RENDER ----

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-base text-slate-600">{tr("Đang tải dữ liệu...","Loading data...")}</p>
        </div>
      </div>
    );
  }

  if (elderlyProfiles.length === 0) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-white rounded-2xl shadow-md p-8 text-center">
        <p className="text-xl font-bold text-slate-800 mb-3">
          {tr("Chưa có hồ sơ người cao tuổi", "No elderly profile yet")}
        </p>
        <p className="text-base text-slate-600 mb-6">
          {tr("Vui lòng tạo hồ sơ người thân trước khi đăng ký gói dịch vụ.", "Please create a relative profile before registering a service package.")}
        </p>
        {onBackToProfile && (
          <button
            onClick={onBackToProfile}
            className="px-6 py-3 bg-blue-600 text-white rounded-xl text-base font-semibold hover:bg-blue-700 transition"
          >
            {tr("Tạo hồ sơ ngay", "Create a profile now")}
          </button>
        )}
      </div>
    );
  }

  // ===================================================================
  // STEP INDICATOR
  // ===================================================================
  const steps = [
    { num: 1, label: tr("Chọn gói dịch vụ","Choose package") },
    { num: 2, label: tr("Dịch vụ bổ sung","Add-ons") },
    { num: 3, label: tr("Hình thức đăng ký","Registration type") },
    { num: 4, label: tr("Chọn phòng","Choose room") },
    { num: 5, label: tr("Xác nhận & thanh toán","Confirm & pay") },
  ];

  const renderStepIndicator = () => (
    <div className="flex items-center justify-center gap-1 mb-8 flex-wrap">
      {steps.map((s, i) => (
        <React.Fragment key={s.num}>
          <div className="flex items-center gap-2">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center text-base font-bold transition ${
                currentStep === s.num
                  ? "bg-blue-600 text-white shadow-md"
                  : currentStep > s.num
                    ? "bg-green-500 text-white"
                    : "bg-slate-200 text-slate-500"
              }`}
            >
              {currentStep > s.num ? "✓" : s.num}
            </div>
            <span
              className={`text-sm font-medium hidden sm:inline ${
                currentStep === s.num
                  ? "text-blue-700 font-semibold"
                  : currentStep > s.num
                    ? "text-green-600"
                    : "text-slate-400"
              }`}
            >
              {s.label}
            </span>
          </div>
          {i < steps.length - 1 && (
            <div
              className={`w-8 h-0.5 mx-1 ${
                currentStep > s.num ? "bg-green-400" : "bg-slate-200"
              }`}
            />
          )}
        </React.Fragment>
      ))}
    </div>
  );

  // ===================================================================
  // STEP 1 — CHỌN GÓI DỊCH VỤ
  // ===================================================================
  const renderStep1 = () => {
    const pkg = selectedPackage;
    return (
      <div>
        <h2 className="text-2xl font-bold text-slate-800 mb-2">
          {tr("Bước 1: Chọn gói dịch vụ", "Step 1: Choose a service package")}
        </h2>
        <p className="text-base text-slate-500 mb-6">
          {tr("Chọn một gói phù hợp với nhu cầu của cụ. Bấm vào thẻ để xem chi tiết.", "Choose a package that suits your relative's needs. Click a card to see details.")}
        </p>

        <div className="grid grid-cols-1 gap-5">
          {/* Thẻ giá để gia đình so sánh nhanh */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
            {packages.map((p) => {
              const avail = p.availableSlots;
              const soldOut = avail === 0;
              const isSelected = selectedPackageId === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => !soldOut && handleSelectPackage(p.id)}
                  disabled={soldOut}
                  className={`w-full min-h-[176px] text-left rounded-2xl border-2 p-4 transition ${
                    soldOut
                      ? "bg-slate-100 border-slate-200 cursor-not-allowed opacity-60"
                      : isSelected
                        ? "bg-blue-50 border-blue-500 shadow-md"
                        : "bg-white border-slate-200 hover:border-blue-300 hover:shadow-sm cursor-pointer"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-lg font-bold text-slate-800">
                          {cx(p.name)}
                        </span>
                        {soldOut && (
                          <span className="text-xs font-bold bg-red-100 text-red-600 px-2 py-0.5 rounded-full">
                            {tr("Hết chỗ", "Sold out")}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-2 min-h-8">
                        {cx(p.target).split(lang === "en" ? "." : ",")[0]}
                      </p>
                      <div className="mt-3 space-y-1">
                        <p className="text-sm font-bold text-blue-700">{formatCurrency(p.pricePerDay)} / {tr("lượt","visit")}</p>
                        <p className="text-[11px] text-slate-600">{tr("3 ngày/tuần","3 days/week")}: {formatCurrency(p.priceMonth3Days)} / {tr("tháng","month")}</p>
                        <p className="text-[11px] text-slate-600">{tr("5 ngày/tuần","5 days/week")}: {formatCurrency(p.priceMonthFullWeek)} / {tr("tháng","month")}</p>
                      </div>
                    </div>
                    <div className="ml-2 flex shrink-0 flex-col items-end gap-1">
                      {!soldOut && <span className="text-[10px] font-semibold text-emerald-700">{tr(`Còn ${avail} chỗ`,`${avail} spot(s) left`)}</span>}
                      {isSelected && !soldOut && <span className="text-blue-600 font-bold text-xl">✓</span>}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* BÊN PHẢI: Chi tiết gói đang chọn */}
          <div className="flex-1 min-w-0">
            {!pkg ? (
              <div className="bg-white rounded-xl border-2 border-dashed border-slate-200 p-10 flex items-center justify-center min-h-[400px]">
                <p className="text-base text-slate-400 text-center">
                  {tr("Bấm vào một gói bên trái để xem chi tiết", "Click a package on the left to see details")}
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                {/* Header */}
                <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-6 text-white">
                  <h3 className="text-2xl font-bold mb-1">{tr("Gói","Package")} {cx(pkg.name)}</h3>
                  <p className="text-blue-100 text-base">{cx(pkg.target)}</p>
                </div>

                <div className="p-6 space-y-6">
                  {/* Điểm nổi bật */}
                  <div>
                    <h4 className="text-lg font-bold text-slate-800 mb-3">
                      {tr("Điểm nổi bật", "Highlights")}
                    </h4>
                    <ul className="space-y-2">
                      {pkg.highlights.map((h, i) => (
                        <li key={i} className="flex gap-2 text-base text-slate-700">
                          <span className="text-green-500 font-bold flex-shrink-0">✔</span>
                          <span>{cx(h)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Đã bao gồm */}
                  <div>
                    <h4 className="text-lg font-bold text-slate-800 mb-3">
                      {tr("Đã bao gồm trong giá", "Included in the price")}
                    </h4>
                    <ul className="space-y-2">
                      {pkg.included.map((item, i) => (
                        <li key={i} className="flex gap-2 text-base text-slate-700">
                          <span className="text-blue-500 font-bold flex-shrink-0">•</span>
                          <span>{cx(item)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Bảng giá */}
                  <div>
                    <h4 className="text-lg font-bold text-slate-800 mb-3">
                      {tr("Bảng giá", "Price list")}
                    </h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-base border border-slate-200 rounded-lg overflow-hidden">
                        <thead>
                          <tr className="bg-slate-50">
                            <th className="text-left p-3 font-semibold text-slate-700 border-b">
                              {tr("Hình thức", "Type")}
                            </th>
                            <th className="text-right p-3 font-semibold text-slate-700 border-b">
                              {tr("Giá", "Price")}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-b border-slate-100">
                            <td className="p-3 text-slate-700">{tr("Theo ngày","Daily")}</td>
                            <td className="p-3 text-right font-semibold text-blue-700">
                              {formatCurrency(pkg.pricePerDay)}/{tr("ngày","day")}
                            </td>
                          </tr>
                          <tr className="border-b border-slate-100">
                            <td className="p-3 text-slate-700">{tr("Theo tháng, 3 ngày/tuần","Monthly, 3 days/week")}</td>
                            <td className="p-3 text-right font-semibold text-blue-700">
                              {formatCurrency(pkg.priceMonth3Days)}/{tr("tháng","month")}
                            </td>
                          </tr>
                          <tr>
                            <td className="p-3 text-slate-700">{tr("Theo tháng, 5 ngày/tuần","Monthly, 5 days/week")}</td>
                            <td className="p-3 text-right font-semibold text-blue-700">
                              {formatCurrency(pkg.priceMonthFullWeek)}/{tr("tháng","month")}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {pkg.pricingNote && (
                      <p className="text-sm text-amber-700 bg-amber-50 rounded-lg p-3 mt-3">
                        {cx(pkg.pricingNote)}
                      </p>
                    )}
                  </div>


                  {/* Nút hành động */}
                  <div className="pt-2">
                    <button
                      onClick={handleConfirmPackage}
                      className="w-full py-3.5 px-4 bg-blue-600 text-white rounded-xl text-base font-bold hover:bg-blue-700 transition shadow-sm cursor-pointer"
                    >
                      {tr("Chọn gói này →", "Choose this package →")}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ===================================================================
  // STEP 2 — HÌNH THỨC ĐĂNG KÝ
  // ===================================================================
  const renderAddServicesStep = () => (
    <section className="mx-auto max-w-5xl space-y-5">
      <header>
        <h2 className="text-2xl font-bold text-slate-800">{tr("Bước 2: Chọn dịch vụ bổ sung","Step 2: Choose additional services")}</h2>
        <p className="mt-2 text-sm text-slate-600">{tr("Chọn một hoặc nhiều dịch vụ cần dùng cùng gói","Choose one or more services to use with the")} {cx(selectedPackage?.name)}{tr(". Giá được cộng theo số ngày/lượt đăng ký ở bước tiếp theo; bạn cũng có thể bỏ qua."," package. Prices are added per registered day/trip in the next step; you can also skip.")}</p>
      </header>
      {onNavigateToAddServices && <button type="button" onClick={onNavigateToAddServices} className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100">{tr("Xem chi tiết các dịch vụ bổ sung →","View additional service details →")}</button>}
      <div className="grid gap-3 md:grid-cols-2">
        {addServices.map((service) => {
          const checked = selectedAddServiceIds.includes(service.addServiceId);
          const fallback: Record<string, number> = { DIABETES_CARE: 150000, HYPERTENSION_CARE: 120000, HEART_CARE: 180000, RESPIRATORY_CARE: 150000, CHRONIC_CARE: 120000, SPECIAL_NUTRITION: 80000, SHUTTLE: 50000, MEDICATION_DELIVERY: 30000, EXTRA_MEAL: 45000 };
          const amount = service.priceAmount || fallback[service.code] || 0;
          return <label key={service.addServiceId} className={`flex cursor-pointer gap-3 rounded-xl border-2 p-4 transition ${checked ? "border-teal-600 bg-teal-50" : "border-slate-200 bg-white hover:border-teal-300"}`}>
            <input type="checkbox" checked={checked} onChange={() => setSelectedAddServiceIds((ids) => checked ? ids.filter((id) => id !== service.addServiceId) : [...ids, service.addServiceId])} className="mt-1 size-4 accent-teal-700" />
            <span className="min-w-0"><b className="block text-sm text-slate-900">{cx(service.serviceName)}</b><span className="mt-1 block text-xs text-slate-600">{cx(service.description)}</span><span className="mt-2 block text-sm font-bold text-teal-800">{amount.toLocaleString(lang === "en" ? "en-GB" : "vi-VN")} {tr("đ","VND")} / {service.priceUnit ? cx(service.priceUnit) : (service.code === "SHUTTLE" ? tr("mỗi lượt","per trip") : service.code === "EXTRA_MEAL" ? tr("mỗi suất","per meal") : service.code === "MEDICATION_DELIVERY" ? tr("mỗi lần","per visit") : tr("mỗi ngày","per day"))}</span></span>
          </label>;
        })}
      </div>
      {selectedAddServiceIds.length > 0 && <div className="rounded-xl bg-slate-100 p-4 text-sm"><b>{tr(`Đã chọn ${selectedAddServiceIds.length} dịch vụ.`,`${selectedAddServiceIds.length} service(s) selected.`)}</b> {tr("Chi phí dự kiến được cộng ở bước xác nhận.","The estimated cost is added at the confirmation step.")}</div>}
      <div className="flex gap-3"><button type="button" onClick={() => setCurrentStep(1)} className="rounded-xl border-2 border-slate-300 bg-white px-5 py-3 font-semibold text-slate-700">{tr("← Quay lại","← Back")}</button><button type="button" onClick={() => setCurrentStep(3)} className="flex-1 rounded-xl bg-blue-600 px-5 py-3 font-bold text-white hover:bg-blue-700">{selectedAddServiceIds.length ? tr("Tiếp tục với dịch vụ đã chọn →","Continue with selected services →") : tr("Bỏ qua, tiếp tục →","Skip, continue →")}</button></div>
    </section>
  );

  const renderStep2 = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = dateStr(today);

    return (
      <div className="max-w-3xl mx-auto">
        <h2 className="text-2xl font-bold text-slate-800 mb-2">
          {tr("Bước 3: Chọn hình thức đăng ký", "Step 3: Choose registration type")}
        </h2>
        <p className="text-base text-slate-500 mb-6">
          {tr("Gói đã chọn","Selected package")}:{" "}
          <strong className="text-blue-700">{cx(selectedPackage?.name)}</strong>
        </p>

        {/* Chọn cụ */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 mb-5 shadow-sm">
          <label className="block text-base font-semibold text-slate-700 mb-2">
            {tr("Chọn người thân sẽ sử dụng gói:", "Choose the relative who will use the package:")}
          </label>
          <p className="mb-3 text-sm text-slate-500">{tr("Gói dịch vụ, lịch chăm sóc và hóa đơn sẽ được gắn với hồ sơ người thân đã chọn.","The package, care schedule and invoice will be linked to the selected relative.")}</p>
          <select
            value={selectedElderlyId ?? ""}
            onChange={(e) => setSelectedElderlyId(e.target.value ? Number(e.target.value) : null)}
            className="w-full border border-slate-300 rounded-xl px-4 py-3 text-base text-slate-800 bg-white focus:ring-2 focus:ring-blue-400 focus:border-blue-400 outline-none"
          >
            {elderlyProfiles.map((el) => (
              <option key={el.elderlyId} value={el.elderlyId}>
                {el.fullName}{" "}
                {el.mobilityStatus === "Support" || el.mobilityStatus === "Cần hỗ trợ"
                  ? tr("(Support - Cần hỗ trợ)","(Support - Needs help)")
                  : tr("(Normal - Tự lập)","(Normal - Independent)")}
              </option>
            ))}
          </select>
          {selectedElderly &&
            selectedPackage?.name === "Cơ bản" &&
            (selectedElderly.mobilityStatus === "Support" || selectedElderly.mobilityStatus === "Cần hỗ trợ") && (
              <p className="text-sm text-amber-700 bg-amber-50 rounded-lg p-3 mt-3">
                {tr("Lưu ý: Gói Cơ bản sẽ có phụ phí hỗ trợ tăng cường cho người cần hỗ trợ di chuyển.","Note: the Basic package has an enhanced-support surcharge for people who need mobility assistance.")}
              </p>
            )}
        </div>

        {/* Toggle Theo ngày / Theo tháng */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 mb-5 shadow-sm">
          <label className="block text-base font-semibold text-slate-700 mb-3">
            {tr("Hình thức:", "Type:")}
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => setRegType("monthly")}
              className={`flex-1 py-3 rounded-xl text-base font-semibold transition ${
                regType === "monthly"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tr("Theo tháng", "Monthly")}
            </button>
            <button
              onClick={() => setRegType("daily")}
              className={`flex-1 py-3 rounded-xl text-base font-semibold transition ${
                regType === "daily"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tr("Theo ngày", "Daily")}
            </button>
          </div>
        </div>

        {/* THEO THÁNG */}
        {regType === "monthly" && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 mb-5 shadow-sm space-y-5">
            {/* Chọn lịch đến */}
            <div>
              <label className="block text-base font-semibold text-slate-700 mb-3">
                {tr("Cụ đến những ngày nào trong tuần?", "Which days of the week will your relative attend?")}
              </label>
              <div className="flex gap-2 flex-wrap">
                {[
                  { value: "all", label: tr("5 ngày/tuần (Thứ 2 – Thứ 6)","5 days/week (Mon – Fri)") },
                  { value: "mwf", label: tr("Thứ 2 – 4 – 6","Mon – Wed – Fri") },
                  { value: "tts", label: tr("Thứ 3 – 5 – 7","Tue – Thu – Sat") },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setMonthlyPattern(opt.value)}
                    className={`px-4 py-3 rounded-xl text-base font-medium transition border-2 ${
                      monthlyPattern === opt.value
                        ? "border-blue-500 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-white text-slate-600 hover:border-blue-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Chọn ngày bắt đầu */}
            <div>
              <label className="block text-base font-semibold text-slate-700 mb-2">
                {tr("Ngày bắt đầu:", "Start date:")}
              </label>
              <input
                type="date"
                value={monthlyStartDate}
                min={todayStr}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) {
                    const d = parseDateStr(val);
                    if (isSunday(d)) {
                      alert(tr("Chủ nhật trung tâm nghỉ, vui lòng chọn ngày khác.","The center is closed on Sundays, please choose another date."));
                      return;
                    }
                  }
                  setMonthlyStartDate(val);
                }}
                className="w-full border border-slate-300 rounded-xl px-4 py-3 text-base text-slate-800 focus:ring-2 focus:ring-blue-400 focus:border-blue-400 outline-none"
              />
              {monthlyStartDate && (
                <div className="mt-3 bg-green-50 border border-green-200 rounded-xl p-4 text-base">
                  <p className="text-green-800">
                    <strong>{tr("Từ:","From:")}</strong>{" "}
                    {formatDateVN(parseDateStr(monthlyStartDate))}{" "}
                    <strong>{tr("đến:","to:")}</strong> {monthlyEndDate}
                  </p>
                  <p className="text-green-700 mt-1">
                    {tr("Tổng","Total")} <strong>{totalDays} {tr("ngày","days")}</strong> {tr("đến trung tâm","at the center")}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* THEO NGÀY */}
        {regType === "daily" && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 mb-5 shadow-sm">
            <label className="block text-base font-semibold text-slate-700 mb-3">
              {tr("Chọn từng ngày (bấm vào ngày trên lịch):", "Choose individual days (click dates on the calendar):")}
            </label>

            {/* Calendar navigation */}
            <div className="flex items-center justify-between mb-3">
              <button
                onClick={() => {
                  setCalendarMonth((prev) => {
                    let m = prev.month - 1;
                    let y = prev.year;
                    if (m < 0) {
                      m = 11;
                      y--;
                    }
                    return { year: y, month: m };
                  });
                }}
                className="px-3 py-2 rounded-lg bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 transition"
              >
                ‹
              </button>
              <span className="text-lg font-bold text-slate-800">
                {tr("Tháng","Month")} {calendarMonth.month + 1}/{calendarMonth.year}
              </span>
              <button
                onClick={() => {
                  setCalendarMonth((prev) => {
                    let m = prev.month + 1;
                    let y = prev.year;
                    if (m > 11) {
                      m = 0;
                      y++;
                    }
                    return { year: y, month: m };
                  });
                }}
                className="px-3 py-2 rounded-lg bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 transition"
              >
                ›
              </button>
            </div>

            {/* Calendar grid */}
            <div className="grid grid-cols-7 gap-1 mb-3">
              {(lang === "en" ? ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] : ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]).map((d) => (
                <div
                  key={d}
                  className={`text-center text-sm font-bold py-2 ${
                    d === "CN" || d === "Su" ? "text-red-400" : "text-slate-500"
                  }`}
                >
                  {d}
                </div>
              ))}
              {(() => {
                const { year, month } = calendarMonth;
                const firstDay = new Date(year, month, 1);
                let startDow = firstDay.getDay(); // 0=Sun
                startDow = startDow === 0 ? 6 : startDow - 1; // Convert to 0=Mon
                const daysInMonth = new Date(year, month + 1, 0).getDate();
                const cells: React.ReactNode[] = [];
                const today = new Date();
                today.setHours(0, 0, 0, 0);

                // Blank cells before first day
                for (let i = 0; i < startDow; i++) {
                  cells.push(<div key={`blank-${i}`} />);
                }

                for (let day = 1; day <= daysInMonth; day++) {
                  const d = new Date(year, month, day);
                  const ds = dateStr(d);
                  const isSun = isSunday(d);
                  const isPast = d < today;
                  const isSelected = dailySelectedDates.includes(ds);
                  const disabled = isSun || isPast;

                  cells.push(
                    <button
                      key={day}
                      onClick={() => !disabled && handleToggleDate(ds)}
                      disabled={disabled}
                      className={`aspect-square rounded-lg text-base font-medium transition flex items-center justify-center ${
                        disabled
                          ? "text-slate-300 cursor-not-allowed"
                          : isSelected
                            ? "bg-blue-600 text-white font-bold shadow-sm"
                            : "text-slate-700 hover:bg-blue-100 cursor-pointer"
                      }`}
                      title={
                        isSun
                          ? tr("Chủ nhật trung tâm nghỉ","Center closed on Sunday")
                          : isPast
                            ? tr("Không chọn được ngày đã qua","Past dates cannot be selected")
                            : ""
                      }
                    >
                      {day}
                    </button>
                  );
                }
                return cells;
              })()}
            </div>

            <div className="bg-blue-50 rounded-xl p-4 text-base">
              <p className="text-blue-800">
                {tr("Đã chọn","Selected")} <strong>{dailySelectedDates.length} {tr("ngày","days")}</strong>
              </p>
              {dailySelectedDates.length >= 20 && (
                <p className="text-amber-700 mt-2 bg-amber-50 rounded-lg p-3 text-sm font-medium">
                  {tr("Gợi ý: Đăng ký theo tháng sẽ tiết kiệm hơn so với chọn từng ngày.","Tip: monthly registration is cheaper than choosing individual days.")}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Overlap error */}
        {overlapError && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-5 text-base text-red-700">
            {overlapError}
          </div>
        )}

        {/* Buttons */}
        <div className="flex gap-3 mt-6">
          <button
            onClick={() => setCurrentStep(2)}
            className="px-6 py-3 bg-white border-2 border-slate-300 text-slate-700 rounded-xl text-base font-semibold hover:bg-slate-50 transition"
          >
            {tr("← Quay lại", "← Back")}
          </button>
          <button
            onClick={handleGoToStep3}
            disabled={
              selectedDates.length === 0 || !selectedElderlyId || !!overlapError
            }
            className={`flex-1 py-3 rounded-xl text-base font-semibold transition ${
              selectedDates.length > 0 && selectedElderlyId && !overlapError
                ? "bg-blue-600 text-white hover:bg-blue-700 shadow-sm"
                : "bg-slate-200 text-slate-400 cursor-not-allowed"
            }`}
          >
            {tr("Tiếp tục →", "Continue →")}
          </button>
        </div>
      </div>
    );
  };

  // ===================================================================
  // STEP 4 — CHỌN PHÒNG
  // ===================================================================
  const renderStep3 = () => {
    if (!selectedPackageId) return null;
    const pkg = selectedPackage!;
    const isEndOfLife = pkg.endOfLifeRoomIncluded;

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 mb-1">
            {tr("Bước 4: Chọn loại phòng nghỉ trưa", "Step 4: Choose the nap room type")}
          </h2>
          <p className="text-base text-slate-500">
            {tr("Gói","Package")}: <strong className="text-blue-700">{cx(pkg.name)}</strong> ·{" "}
            {regType === "monthly"
              ? `${tr("Theo tháng","Monthly")} (${monthlyPattern === "all" ? tr("5 ngày/tuần T2–T6","5 days/week Mon–Fri") : monthlyPattern === "mwf" ? tr("T2-4-6","Mon-Wed-Fri") : tr("T3-5-7","Tue-Thu-Sat")})`
              : `${tr("Theo ngày","Daily")} (${totalDays} ${tr("ngày","days")})`}
          </p>
        </div>

        {/* Lựa chọn loại phòng */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-lg font-bold text-slate-800">
                {tr("Lựa chọn không gian phòng nghỉ", "Choose the rest space")}
              </h3>
              <p className="text-xs text-slate-500">
                {tr("Chọn không gian nghỉ trưa và sinh hoạt ban ngày phù hợp với người cao tuổi", "Choose a nap and daytime activity space suited to the senior")}
              </p>
            </div>
            <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
              {roomType === "large" ? tr("Đang chọn: Khu nghỉ chung","Selected: Shared rest area") : tr("Đang chọn: Khu nghỉ yên tĩnh","Selected: Quiet rest area")}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Thẻ Phòng 4-6 người */}
            <div
              onClick={() => {
                if (!isEndOfLife) {
                  setRoomType("large");
                }
              }}
              className={`p-5 rounded-2xl border-2 text-left transition relative flex flex-col justify-between ${
                isEndOfLife
                  ? "border-slate-200 bg-slate-50 opacity-50 cursor-not-allowed"
                  : roomType === "large"
                  ? "border-blue-600 bg-blue-50/50 shadow-sm cursor-pointer ring-2 ring-blue-500/20"
                  : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50/50 cursor-pointer"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-base font-bold text-slate-900">
                    {tr("Khu nghỉ trưa chung", "Shared nap area")}
                  </span>
                  <span className="text-xs font-bold text-green-700 bg-green-100 px-2.5 py-0.5 rounded-full">
                    {tr("Đã gồm trong gói", "Included in package")}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed mb-3">
                  {tr("Không gian sinh hoạt và nghỉ trưa chung, có nhân viên theo dõi trong thời gian ban ngày.", "Shared activity and nap space with staff supervision during the day.")}
                </p>
                <div className="space-y-1.5 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <span className="text-blue-500 font-bold">✔</span>
                    <span>{tr("Phù hợp người cao tuổi thích giao lưu bạn bè","Suits seniors who enjoy socializing")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-blue-500 font-bold">✔</span>
                    <span>{tr("Điều hòa 2 chiều và lọc không khí","Air conditioning and air filtration")}</span>
                  </div>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">{tr("Chi phí phát sinh:","Additional cost:")}</span>
                <span className="font-bold text-green-700">{tr("Đã gồm trong giá gói","Included in package price")}</span>
              </div>
            </div>

            {/* Thẻ Phòng 1-2 người */}
            <div
              onClick={() => {
                setRoomType("small");
              }}
              className={`p-5 rounded-2xl border-2 text-left transition relative flex flex-col justify-between cursor-pointer ${
                roomType === "small"
                  ? "border-blue-600 bg-blue-50/50 shadow-sm ring-2 ring-blue-500/20"
                  : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50/50"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-base font-bold text-slate-900">
                    {tr("Khu nghỉ trưa yên tĩnh", "Quiet nap area")}
                  </span>
                  {isEndOfLife ? (
                    <span className="text-xs font-bold text-green-700 bg-green-100 px-2.5 py-0.5 rounded-full">
                      {tr("Đã bao gồm trọn gói", "Included in the package")}
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-amber-700 bg-amber-100 px-2.5 py-0.5 rounded-full">
                      {tr("Phụ phí khu nghỉ yên tĩnh", "Quiet area surcharge")}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed mb-3">
                  {tr("Khu vực yên tĩnh hơn để nghỉ trưa, phù hợp với người cần hạn chế tiếng ồn.", "A quieter nap area, suited to people who need less noise.")}
                </p>
                <div className="space-y-1.5 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <span className="text-blue-500 font-bold">✔</span>
                    <span>{tr("Nghỉ ngơi yên tĩnh, phục hồi chuyên sâu","Quiet rest and deeper recovery")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-blue-500 font-bold">✔</span>
                    <span>{tr("Nhân viên hỗ trợ theo kế hoạch chăm sóc","Staff support per the care plan")}</span>
                  </div>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">{tr("Chi phí phát sinh:","Additional cost:")}</span>
                {isEndOfLife ? (
                  <span className="font-bold text-green-700">{tr("Đã bao gồm trong giá gói","Included in package price")}</span>
                ) : (
                  <span className="font-bold text-amber-700">
                    {regType === "daily"
                      ? tr(`+${formatCurrency(60000 * totalDays)} cho ${totalDays} lượt`,`+${formatCurrency(60000 * totalDays)} for ${totalDays} visits`)
                      : tr(`+${formatCurrency(60000 * totalDays)} cho ${totalDays} lượt`,`+${formatCurrency(60000 * totalDays)} for ${totalDays} visits`)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Buttons */}
        <div className="flex gap-3 pt-2">
          <button
            onClick={() => setCurrentStep(3)}
            className="px-6 py-3 bg-white border-2 border-slate-300 text-slate-700 rounded-xl text-base font-semibold hover:bg-slate-50 transition cursor-pointer"
          >
            {tr("← Quay lại", "← Back")}
          </button>
          <button
            onClick={handleGoToStep4}
            className="flex-1 py-3 rounded-xl text-base font-semibold bg-blue-600 text-white hover:bg-blue-700 shadow-sm transition cursor-pointer"
          >
            {tr("Tiếp tục sang bước Xác nhận & Thanh toán →", "Continue to Confirm & Payment →")}
          </button>
        </div>
      </div>
    );
  };

  // ===================================================================
  // STEP 5 — XÁC NHẬN & THANH TOÁN
  // ===================================================================
  const renderStep4 = () => {
    if (!selectedPackage || !selectedElderly || !pricing) return null;


    const formatCountdown = (secs: number) => {
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    };

    // Success screen
    if (paymentStatus === "success") {
      return (
        <div className="max-w-lg mx-auto text-center">
          <div className="bg-white rounded-2xl border border-green-200 shadow-lg p-8">
            <div className="text-6xl mb-4">✓</div>
            <h2 className="text-2xl font-bold text-green-700 mb-2">
              {tr("Đăng ký thành công!", "Registration successful!")}
            </h2>
            <p className="text-base text-slate-600 mb-6">
              {tr("Chỗ đã được xác nhận cho","Your spot is confirmed for")} {selectedElderly.fullName}.
            </p>
            <div className="bg-green-50 rounded-xl p-5 mb-6 text-left">
              <p className="text-sm text-slate-500 mb-1">{tr("Mã đăng ký","Registration code")}</p>
              <p className="text-2xl font-bold text-green-800 font-mono tracking-wider">
                {registrationCode}
              </p>
            </div>
            <div className="bg-slate-50 rounded-xl p-4 text-left text-base space-y-1 mb-6">
              <p>
                <strong>{tr("Người:","Person:")}</strong> {selectedElderly.fullName}
              </p>
              <p>
                <strong>{tr("Gói:","Package:")}</strong> {cx(selectedPackage.name)}
              </p>
              <p>
                <strong>{tr("Hình thức:","Type:")}</strong>{" "}
                {regType === "monthly"
                  ? `${tr("Theo tháng","Monthly")} (${monthlyPattern === "all" ? tr("5 ngày/tuần T2–T6","5 days/week Mon–Fri") : monthlyPattern === "mwf" ? tr("T2-4-6","Mon-Wed-Fri") : tr("T3-5-7","Tue-Thu-Sat")})`
                  : `${tr("Theo ngày","Daily")} (${totalDays} ${tr("ngày","days")})`}
              </p>
              <p>
                <strong>{tr("Không gian nghỉ:","Rest space:")}</strong>{" "}
                {roomType === "large" ? tr("Khu nghỉ trưa chung","Shared nap area") : tr("Khu nghỉ trưa yên tĩnh","Quiet nap area")}
              </p>
              <p>
                <strong>{tr("Tổng tiền:","Total:")}</strong>{" "}
                <span className="text-blue-700 font-bold">
                  {formatCurrency(registrationTotal)}
                </span>
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              {onNavigateToBilling && (
                <button
                  onClick={onNavigateToBilling}
                  className="flex-1 py-3 bg-blue-600 text-white rounded-xl text-base font-bold hover:bg-blue-700 transition shadow-sm cursor-pointer"
                >
                  {tr("Xem hóa đơn & chi phí →", "View invoices & costs →")}
                </button>
              )}
              <button
                onClick={handleStartOver}
                className="flex-1 py-3 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-base font-semibold transition cursor-pointer"
              >
                {tr("Đăng ký thêm", "Register another")}
              </button>
            </div>
          </div>
        </div>
      );
    }

    // Failed screen
    if (paymentStatus === "failed") {
      return (
        <div className="max-w-lg mx-auto text-center">
          <div className="bg-white rounded-2xl border border-red-200 shadow-lg p-8">
            <div className="text-6xl mb-4">✕</div>
            <h2 className="text-2xl font-bold text-red-700 mb-2">
              {tr("Thanh toán thất bại", "Payment failed")}
            </h2>
            <p className="text-base text-slate-600 mb-6">
              {tr("Giao dịch không thành công. Chỗ giữ đã được hủy.", "The transaction was unsuccessful. The held spot has been released.")}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setPaymentStatus(null);
                  setHoldActive(false);
                  setCountdown(900);
                }}
                className="flex-1 py-3 bg-white border-2 border-slate-300 text-slate-700 rounded-xl text-base font-semibold hover:bg-slate-50 transition"
              >
                {tr("Thử lại", "Try again")}
              </button>
              <button
                onClick={handleStartOver}
                className="flex-1 py-3 bg-blue-600 text-white rounded-xl text-base font-semibold hover:bg-blue-700 transition"
              >
                {tr("Về trang chọn gói", "Back to package selection")}
              </button>
            </div>
          </div>
        </div>
      );
    }

    // Expired screen
    if (paymentStatus === "expired") {
      return (
        <div className="max-w-lg mx-auto text-center">
          <div className="bg-white rounded-2xl border border-amber-200 shadow-lg p-8">
            <div className="text-6xl mb-4">⏰</div>
            <h2 className="text-2xl font-bold text-amber-700 mb-2">
              {tr("Hết thời gian giữ chỗ", "Reservation time expired")}
            </h2>
            <p className="text-base text-slate-600 mb-6">
              {tr("Thời gian giữ chỗ 15 phút đã hết. Chỗ đã được trả lại. Vui lòng thử lại.","The 15-minute hold has expired. The spot has been released. Please try again.")}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setPaymentStatus(null);
                  setHoldActive(false);
                  setCountdown(900);
                }}
                className="flex-1 py-3 bg-white border-2 border-slate-300 text-slate-700 rounded-xl text-base font-semibold hover:bg-slate-50 transition"
              >
                {tr("Giữ chỗ lại", "Reserve again")}
              </button>
              <button
                onClick={handleStartOver}
                className="flex-1 py-3 bg-blue-600 text-white rounded-xl text-base font-semibold hover:bg-blue-700 transition"
              >
                {tr("Về trang chọn gói", "Back to package selection")}
              </button>
            </div>
          </div>
        </div>
      );
    }

    // Payment pending screen (Real PayOS)
    if (paymentStatus === "pending" && payosInfo) {
      const vietQrUrl =
        payosInfo.bin && payosInfo.accountNumber
          ? `https://img.vietqr.io/image/${payosInfo.bin}-${payosInfo.accountNumber}-compact2.png?amount=${payosInfo.amount}&addInfo=${encodeURIComponent(
              payosInfo.description
            )}&accountName=${encodeURIComponent(payosInfo.accountName || "")}`
          : "";

      return (
        <div className="max-w-lg mx-auto text-center">
          <div className="bg-white rounded-2xl border border-blue-200 shadow-lg p-8">
            <h2 className="text-2xl font-bold text-slate-800 mb-2">
              {tr("Thanh toán qua PayOS", "Pay via PayOS")}
            </h2>
            <div
              className={`text-4xl font-bold font-mono mb-2 ${
                countdown <= 60 ? "text-red-600" : "text-blue-700"
              }`}
            >
              {formatCountdown(countdown)}
            </div>
            <p className="text-sm text-slate-500 mb-5">
              {tr("Quét mã QR bằng ứng dụng ngân hàng hoặc mở trang thanh toán PayOS để hoàn tất.", "Scan the QR code with your banking app or open the PayOS payment page to finish.")}
            </p>

            {vietQrUrl && (
              <div className="flex justify-center mb-5">
                <img
                  src={vietQrUrl}
                  alt={tr("Mã QR thanh toán PayOS","PayOS payment QR code")}
                  className="w-64 h-auto rounded-xl border border-slate-200 shadow-sm"
                />
              </div>
            )}

            <div className="bg-slate-50 rounded-xl p-4 text-left text-sm space-y-2 mb-5 border border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">{tr("Mã đơn PayOS:","PayOS order code:")}</span>
                <span className="font-mono font-semibold text-slate-800">{payosInfo.orderCode}</span>
              </div>
              {payosInfo.accountNumber && (
                <div className="flex justify-between">
                  <span className="text-slate-500">{tr("Số tài khoản:","Account number:")}</span>
                  <span className="font-mono font-semibold text-slate-800">{payosInfo.accountNumber}</span>
                </div>
              )}
              {payosInfo.accountName && (
                <div className="flex justify-between">
                  <span className="text-slate-500">{tr("Chủ tài khoản:","Account holder:")}</span>
                  <span className="font-semibold text-slate-800">{payosInfo.accountName}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">{tr("Nội dung CK:","Transfer note:")}</span>
                <span className="font-mono font-semibold text-slate-800">{payosInfo.description}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 text-base">
                <span className="font-bold text-slate-700">{tr("Số tiền:","Amount:")}</span>
                <span className="font-bold text-blue-700">{formatCurrency(payosInfo.amount)}</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 text-xs text-blue-600 mb-5">
              <div className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <span>{tr("Đang tự động kiểm tra trạng thái thanh toán...","Automatically checking payment status...")}</span>
            </div>

            <div className="space-y-3">
              {payosInfo.checkoutUrl && (
                <a
                  href={payosInfo.checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full py-3 bg-blue-600 text-white rounded-xl text-base font-semibold hover:bg-blue-700 transition shadow-sm"
                >
                  {tr("Mở trang thanh toán PayOS ↗", "Open PayOS payment page ↗")}
                </a>
              )}
              <button
                onClick={handleCheckPayOSNow}
                disabled={isCheckingPayment}
                className="w-full py-3 bg-green-600 text-white rounded-xl text-base font-semibold hover:bg-green-700 transition disabled:opacity-60 cursor-pointer"
              >
                {isCheckingPayment ? tr("Đang kiểm tra...","Checking...") : tr("Tôi đã thanh toán — Kiểm tra ngay","I have paid — Check now")}
              </button>
              <button
                onClick={handleCancelPayOS}
                className="w-full py-3 bg-slate-100 text-slate-700 rounded-xl text-base font-semibold hover:bg-slate-200 transition cursor-pointer"
              >
                {tr("Hủy thanh toán", "Cancel payment")}
              </button>
            </div>
          </div>
        </div>
      );
    }

    // Default — Summary + Confirm
    return (
      <div className="max-w-2xl mx-auto">
        <h2 className="text-2xl font-bold text-slate-800 mb-2">
          {tr("Bước 5: Xác nhận và thanh toán", "Step 5: Confirm and pay")}
        </h2>
        <p className="text-base text-slate-500 mb-6">
          {tr("Kiểm tra lại thông tin trước khi xác nhận.", "Review the information before confirming.")}
        </p>

        {/* Tóm tắt */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 mb-5 shadow-sm">
          <h3 className="text-lg font-bold text-slate-800 mb-4">
            {tr("Tóm tắt đăng ký", "Registration summary")}
          </h3>
          <div className="space-y-3 text-base">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">{tr("Người đăng ký","Registered person")}</span>
              <span className="font-semibold text-slate-800">
                {selectedElderly.fullName}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">{tr("Tình trạng vận động","Mobility status")}</span>
              <span className="font-semibold text-slate-800">
                {label(GROUP_TYPE_LABEL, selectedElderly.mobilityStatus)}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">{tr("Gói dịch vụ","Service package")}</span>
              <span className="font-semibold text-blue-700">
                {cx(selectedPackage.name)}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">{tr("Hình thức","Type")}</span>
              <span className="font-semibold text-slate-800">
                {regType === "monthly"
                  ? `${tr("Theo tháng","Monthly")} (${monthlyPattern === "all" ? tr("5 ngày/tuần T2–T6","5 days/week Mon–Fri") : monthlyPattern === "mwf" ? tr("T2-4-6","Mon-Wed-Fri") : tr("T3-5-7","Tue-Thu-Sat")})`
                  : tr("Theo ngày","Daily")}
              </span>
            </div>
            {regType === "monthly" && monthlyStartDate && (
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600">{tr("Khoảng ngày","Date range")}</span>
                <span className="font-semibold text-slate-800">
                  {formatDateVN(parseDateStr(monthlyStartDate))} –{" "}
                  {monthlyEndDate}
                </span>
              </div>
            )}
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">{tr("Số ngày","Number of days")}</span>
              <span className="font-semibold text-slate-800">
                {totalDays} {tr("ngày","days")}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">{tr("Không gian nghỉ","Rest space")}</span>
              <span className="font-semibold text-slate-800">
                {roomType === "large" ? tr("Khu nghỉ trưa chung","Shared nap area") : tr("Khu nghỉ trưa yên tĩnh","Quiet nap area")}
              </span>
            </div>
          </div>
        </div>

        {/* Bảng giá */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 mb-5 shadow-sm">
          <h3 className="text-lg font-bold text-slate-800 mb-4">
            {tr("Chi tiết thanh toán", "Payment details")}
          </h3>
          <div className="space-y-3 text-base">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <div>
                <span className="text-slate-700">{tr("Giá gói","Package price")} {cx(selectedPackage.name)}</span>
                <p className="text-sm text-slate-500">
                  {enLabel(pricing.packagePriceLabel)}
                </p>
              </div>
              <span className="font-semibold text-slate-800">
                {formatCurrency(pricing.packagePrice)}
              </span>
            </div>
            {pricing.supportSurcharge > 0 && (
              <div className="flex justify-between py-2 border-b border-slate-100">
                <div>
                  <span className="text-slate-700">
                    {tr("Phụ phí hỗ trợ tăng cường", "Enhanced support surcharge")}
                  </span>
                  <p className="text-sm text-slate-500">
                    {enLabel(pricing.supportLabel)}
                  </p>
                </div>
                <span className="font-semibold text-amber-700">
                  + {formatCurrency(pricing.supportSurcharge)}
                </span>
              </div>
            )}
            {pricing.roomSurcharge > 0 && (
              <div className="flex justify-between py-2 border-b border-slate-100">
                <div>
                  <span className="text-slate-700">
                    {tr("Phụ phí khu nghỉ trưa yên tĩnh", "Quiet nap area surcharge")}
                  </span>
                  <p className="text-sm text-slate-500">{enLabel(pricing.roomLabel)}</p>
                </div>
                <span className="font-semibold text-amber-700">
                  + {formatCurrency(pricing.roomSurcharge)}
                </span>
              </div>
            )}
            {roomType === "small" && selectedPackage.endOfLifeRoomIncluded && (
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-700">
                  {tr("Khu nghỉ trưa yên tĩnh (đã gồm trong giá gói)", "Quiet nap area (included in package price)")}
                </span>
                <span className="font-semibold text-green-600">{tr("Đã gồm","Included")}</span>
              </div>
            )}
            {selectedAddServiceIds.map((id) => {
              const service = addServices.find((item) => item.addServiceId === id);
              if (!service) return null;
              const fallback: Record<string, number> = { DIABETES_CARE: 150000, HYPERTENSION_CARE: 120000, HEART_CARE: 180000, RESPIRATORY_CARE: 150000, CHRONIC_CARE: 120000, SPECIAL_NUTRITION: 80000, SHUTTLE: 50000, MEDICATION_DELIVERY: 30000, EXTRA_MEAL: 45000 };
              const price = service.priceAmount || fallback[service.code] || 0;
              const quantity = service.code === "MEDICATION_DELIVERY" ? 1 : Math.max(totalDays, 1);
              return <div key={id} className="flex justify-between gap-4 border-b border-slate-100 py-2"><span className="text-slate-700">{cx(service.serviceName)}<small className="block text-slate-500">{formatCurrency(price)} / {service.priceUnit ? cx(service.priceUnit) : tr("ngày/lượt","day/trip")} × {quantity}</small></span><span className="shrink-0 font-semibold text-teal-700">+ {formatCurrency(price * quantity)}</span></div>;
            })}
            <div className="flex justify-between py-3 border-t-2 border-slate-300 mt-2">
              <span className="text-lg font-bold text-slate-800">
                {tr("TỔNG CỘNG", "TOTAL")}
              </span>
              <span className="text-xl font-bold text-blue-700">
                {formatCurrency(registrationTotal)}
              </span>
            </div>
          </div>
          <label className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={cancellationPolicyAccepted}
              onChange={(event) => setCancellationPolicyAccepted(event.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-teal-600"
            />
            <span>
              {lang === "en" ? <><b>I have read the cancellation and refund policy.</b> Cancel at least 24 hours before the next service time: the fee for unused sessions is refunded. Cancel within 24 hours: the center keeps 50% of the next session's fee; remaining sessions not yet started are refunded pro rata. A session that has started counts as used. The center will transfer the refund and update the status under Invoices & Costs.</> : <><b>Tôi đã đọc chính sách hủy và hoàn phí.</b> Hủy trước giờ phục vụ kế tiếp ít nhất 24 giờ: hoàn phần phí của các lượt chưa dùng. Hủy trong 24 giờ: trung tâm giữ 50% phí của lượt kế tiếp; các lượt chưa bắt đầu còn lại được hoàn theo tỷ lệ. Lượt đã bắt đầu được tính là đã sử dụng. Trung tâm sẽ chuyển khoản hoàn phí và cập nhật trạng thái tại mục Hóa đơn & Chi phí.</>}
            </span>
          </label>
        </div>

        {/* Buttons */}
        <div className="flex gap-3 mt-6">
          <button
            onClick={() => setCurrentStep(4)}
            className="px-6 py-3 bg-white border-2 border-slate-300 text-slate-700 rounded-xl text-base font-semibold hover:bg-slate-50 transition"
          >
            {tr("← Quay lại", "← Back")}
          </button>
          <button
            onClick={handleHoldAndPay}
            disabled={isSubmitting || !cancellationPolicyAccepted}
            className="flex-1 py-3 bg-blue-600 text-white rounded-xl text-base font-bold hover:bg-blue-700 transition shadow-md disabled:opacity-60 cursor-pointer"
          >
            {isSubmitting ? tr("Đang tạo mã thanh toán PayOS...","Creating PayOS payment...") : tr("Thanh toán qua PayOS","Pay via PayOS")}
          </button>
        </div>
      </div>
    );
  };

  // ===================================================================
  // RENDER CHÍNH
  // ===================================================================
  return (
    <div className="min-h-[600px]">
      {/* Nút quay lại hồ sơ */}
      {onBackToProfile && currentStep === 1 && (
        <button
          onClick={onBackToProfile}
          className="mb-4 text-sm text-blue-600 font-medium hover:underline"
        >
          {tr("← Quay lại Hồ sơ người thân", "← Back to Relative profile")}
        </button>
      )}

      {renderStepIndicator()}

      {currentStep === 1 && renderStep1()}
      {currentStep === 2 && renderAddServicesStep()}
      {currentStep === 3 && renderStep2()}
      {currentStep === 4 && renderStep3()}
      {currentStep === 5 && renderStep4()}
    </div>
  );
};

export default ServicePackagesView;
