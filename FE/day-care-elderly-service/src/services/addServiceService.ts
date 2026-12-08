import api from "./api";
import type { ApiResponse } from "../types/common";

export interface AddService {
  addServiceId: number;
  code: string;
  serviceName: string;
  category: string;
  description: string;
  details: string[];
  targetAudience: string;
  priceNote: string;
  priceAmount?: number;
  priceUnit?: string;
}

/** Danh mục cố định để thẻ dịch vụ vẫn hiện ngay cả khi API chưa kết nối. */
export const DEFAULT_ADD_SERVICES: AddService[] = [
  {
    addServiceId: 1,
    code: "DIABETES_CARE",
    serviceName: "Chăm sóc người mắc bệnh tiểu đường",
    category: "Chăm sóc sức khỏe",
    description: "Hỗ trợ theo dõi sinh hoạt và sức khỏe hằng ngày theo kế hoạch chăm sóc đã thống nhất với gia đình.",
    details: [
      "Theo dõi và ghi nhận đường huyết theo lịch do bác sĩ hoặc gia đình cung cấp",
      "Hỗ trợ bữa ăn theo chế độ đã thống nhất, ghi nhận lượng ăn",
      "Nhắc thuốc theo đơn và hỗ trợ thuốc do gia đình chuẩn bị",
      "Thông báo gia đình khi có dấu hiệu bất thường theo quy trình của trung tâm",
    ],
    targetAudience: "Người cao tuổi mắc tiểu đường cần được hỗ trợ theo dõi trong ngày.",
    priceNote: "Liên hệ trung tâm để xác nhận phạm vi và chi phí.",
  },
  {
    addServiceId: 2,
    code: "HYPERTENSION_CARE",
    serviceName: "Chăm sóc người cao huyết áp",
    category: "Chăm sóc sức khỏe",
    description: "Theo dõi huyết áp và hỗ trợ sinh hoạt phù hợp với hướng dẫn chăm sóc cá nhân.",
    details: [
      "Đo và ghi nhận huyết áp theo lịch hoặc ngưỡng gia đình cung cấp",
      "Nhắc nghỉ ngơi, uống nước và vận động nhẹ theo khả năng",
      "Nhắc thuốc theo đơn, không tự ý thay đổi liều",
      "Báo gia đình khi chỉ số hoặc tình trạng có thay đổi đáng chú ý",
    ],
    targetAudience: "Người cao tuổi cần theo dõi huyết áp thường xuyên trong ngày.",
    priceNote: "Liên hệ trung tâm để xác nhận phạm vi và chi phí.",
  },
  {
    addServiceId: 3,
    code: "HEART_CARE",
    serviceName: "Gói chăm sóc người mắc bệnh tim mạch",
    category: "Chăm sóc sức khỏe",
    description: "Gói hỗ trợ theo dõi sức khỏe, nghỉ ngơi và vận động nhẹ theo kế hoạch được gia đình cung cấp.",
    details: [
      "Theo dõi các chỉ số được ghi trong kế hoạch chăm sóc cá nhân",
      "Sắp xếp thời gian nghỉ và vận động nhẹ phù hợp khả năng",
      "Nhắc thuốc theo đơn và lưu ý triệu chứng gia đình cần theo dõi",
      "Cập nhật tình hình cho gia đình, liên hệ khi xuất hiện dấu hiệu cảnh báo",
    ],
    targetAudience: "Người cao tuổi mắc bệnh tim mạch cần hỗ trợ và theo dõi trong ngày.",
    priceNote: "Liên hệ trung tâm để xác nhận phạm vi và chi phí.",
  },
  {
    addServiceId: 4,
    code: "RESPIRATORY_CARE",
    serviceName: "Chăm sóc bệnh hô hấp",
    category: "Chăm sóc sức khỏe",
    description: "Hỗ trợ theo dõi hô hấp và thực hiện hướng dẫn chăm sóc đã được gia đình hoặc bác sĩ thống nhất.",
    details: [
      "Ghi nhận tình trạng ho, khó thở hoặc thay đổi hô hấp được gia đình lưu ý",
      "Bố trí nghỉ ngơi và môi trường sinh hoạt thông thoáng",
      "Nhắc thuốc hoặc dụng cụ hô hấp theo đúng hướng dẫn được cung cấp",
      "Báo ngay cho gia đình khi có biểu hiện nặng lên hoặc dấu hiệu bất thường",
    ],
    targetAudience: "Người cao tuổi mắc bệnh hô hấp cần được quan sát và hỗ trợ trong ngày.",
    priceNote: "Liên hệ trung tâm để xác nhận phạm vi và chi phí.",
  },
  {
    addServiceId: 5,
    code: "CHRONIC_CARE",
    serviceName: "Chăm sóc bệnh mạn",
    category: "Chăm sóc sức khỏe",
    description: "Hỗ trợ chăm sóc cá nhân hóa cho người có bệnh mạn tính theo thông tin và kế hoạch gia đình cung cấp.",
    details: [
      "Ghi nhận tình trạng sức khỏe và sinh hoạt theo kế hoạch cá nhân",
      "Nhắc thuốc theo đơn và lịch do gia đình cung cấp",
      "Hỗ trợ ăn uống, nghỉ ngơi và vận động phù hợp khả năng",
      "Cập nhật diễn biến trong ngày để gia đình tiện theo dõi",
    ],
    targetAudience: "Người cao tuổi có bệnh mạn tính cần hỗ trợ sinh hoạt và theo dõi thường xuyên.",
    priceNote: "Liên hệ trung tâm để xác nhận phạm vi và chi phí.",
  },
  {
    addServiceId: 6,
    code: "SPECIAL_NUTRITION",
    serviceName: "Gói dinh dưỡng đặc biệt",
    category: "Dinh dưỡng",
    description: "Bữa ăn được trao đổi trước để phù hợp tình trạng sức khỏe, khả năng nhai nuốt và nhu cầu dinh dưỡng.",
    details: [
      "Tiếp nhận thông tin dị ứng, món kiêng và chế độ ăn do gia đình cung cấp",
      "Có thể trao đổi lựa chọn thức ăn mềm hoặc cách chế biến phù hợp",
      "Thống nhất khẩu phần và thực đơn trước khi áp dụng",
      "Ghi nhận lượng ăn và phản hồi của người cao tuổi",
    ],
    targetAudience: "Người cao tuổi cần điều chỉnh món ăn, kết cấu thức ăn hoặc chế độ ăn riêng.",
    priceNote: "Liên hệ trung tâm để xác nhận thực đơn và chi phí.",
  },
  {
    addServiceId: 7,
    code: "SHUTTLE",
    serviceName: "Dịch vụ xe đưa đón",
    category: "Đi lại",
    description: "Đăng ký đón buổi sáng, trả buổi chiều hoặc cả hai chiều; trung tâm xác nhận tuyến và lịch trước khi duyệt.",
    details: [
      "Đăng ký địa chỉ đón và chiều đưa đón cho từng người thân",
      "Khai báo nhu cầu xe lăn hoặc hỗ trợ lên xuống xe",
      "Theo dõi trạng thái đăng ký và thông tin xác nhận từ trung tâm",
      "Tuyến xe và chi phí được trung tâm xác nhận trước khi áp dụng",
    ],
    targetAudience: "Gia đình cần trung tâm hỗ trợ đưa đón người cao tuổi.",
    priceNote: "Tuyến xe và chi phí do trung tâm xác nhận.",
  },
  {
    addServiceId: 8,
    code: "MEDICATION_DELIVERY",
    serviceName: "Dịch vụ đưa thuốc",
    category: "Hỗ trợ tiện ích",
    description: "Hỗ trợ tiếp nhận và chuyển thuốc gia đình chuẩn bị đến trung tâm theo lịch đã thống nhất.",
    details: [
      "Gia đình cung cấp thuốc còn nguyên bao bì và thông tin đơn thuốc",
      "Ghi nhận việc bàn giao thuốc và các lưu ý sử dụng được cung cấp",
      "Nhân viên hỗ trợ nhắc hoặc chuyển thuốc theo hướng dẫn có sẵn",
      "Không kê thuốc, thay thuốc hoặc thay đổi liều sử dụng",
    ],
    targetAudience: "Gia đình cần gửi thuốc đến trung tâm cho người thân đang sử dụng dịch vụ.",
    priceNote: "Liên hệ trung tâm để xác nhận cách bàn giao và chi phí.",
  },
  {
    addServiceId: 9,
    code: "EXTRA_MEAL",
    serviceName: "Dịch vụ phần ăn thêm",
    category: "Dinh dưỡng",
    description: "Đăng ký thêm bữa hoặc khẩu phần phụ theo lịch, đồng thời thông báo trước các lưu ý về dị ứng và chế độ ăn.",
    details: [
      "Trao đổi loại bữa hoặc khẩu phần muốn bổ sung",
      "Thông báo dị ứng, món kiêng và khả năng nhai nuốt",
      "Trung tâm xác nhận thời gian phục vụ và chi phí trước khi áp dụng",
      "Ghi nhận lượng ăn và phản hồi để gia đình tiện theo dõi",
    ],
    targetAudience: "Gia đình muốn bổ sung bữa ăn hoặc khẩu phần phụ trong ngày.",
    priceNote: "Liên hệ trung tâm để xác nhận thực đơn và chi phí.",
  },
];

const addServiceService = {
  async list(): Promise<ApiResponse<AddService[]>> {
    const response = await api.get<ApiResponse<AddService[]>>("/api/add-services");
    return response.data;
  },
};

export default addServiceService;
