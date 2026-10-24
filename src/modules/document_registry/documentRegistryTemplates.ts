export type DocumentRegistryTemplateField = {
  id: string;
  label: string;
  placeholder: string;
};

export type DocumentRegistryTemplate = {
  id: string;
  name: string;
  typeId: string;
  title: string;
  fields: DocumentRegistryTemplateField[];
  buildContent: (values: Record<string, string>) => string;
};

function field(values: Record<string, string>, id: string, label: string) {
  return values[id]?.trim() || `[Nhập ${label}]`;
}

export const DOCUMENT_REGISTRY_TEMPLATES: DocumentRegistryTemplate[] = [
  {
    id: "legal-service-contract",
    name: "Hợp đồng dịch vụ pháp lý",
    typeId: "legal-service-contract",
    title: "Hợp đồng dịch vụ pháp lý",
    fields: [
      { id: "client", label: "Khách hàng / Bên B", placeholder: "Tên cá nhân hoặc tổ chức" },
      { id: "identity", label: "Thông tin định danh", placeholder: "CCCD/MST, ngày cấp và nơi cấp" },
      { id: "address", label: "Địa chỉ liên hệ", placeholder: "Địa chỉ của khách hàng" },
      { id: "scope", label: "Phạm vi dịch vụ", placeholder: "Mô tả công việc pháp lý" },
      { id: "fee", label: "Phí dịch vụ", placeholder: "Số tiền và cách ghi bằng chữ" },
      { id: "payment", label: "Tiến độ thanh toán", placeholder: "Các đợt và thời hạn thanh toán" },
    ],
    buildContent: values => [
      "HỢP ĐỒNG DỊCH VỤ PHÁP LÝ",
      "",
      "BÊN A: CÔNG TY LUẬT TRÁCH NHIỆM HỮU HẠN TRUNG TIẾN",
      `BÊN B: ${field(values, "client", "tên khách hàng")}`,
      `Thông tin định danh: ${field(values, "identity", "thông tin định danh")}`,
      `Địa chỉ: ${field(values, "address", "địa chỉ liên hệ")}`,
      "",
      "ĐIỀU 1. PHẠM VI DỊCH VỤ",
      field(values, "scope", "phạm vi dịch vụ"),
      "",
      "ĐIỀU 2. PHÍ VÀ THANH TOÁN",
      `Phí dịch vụ: ${field(values, "fee", "phí dịch vụ")}`,
      `Tiến độ thanh toán: ${field(values, "payment", "tiến độ thanh toán")}`,
      "",
      "ĐIỀU 3. TRÁCH NHIỆM VÀ PHỐI HỢP",
      "Các bên cung cấp thông tin trung thực, phối hợp thực hiện công việc và trao đổi kịp thời khi phát sinh vấn đề.",
      "",
      "ĐIỀU 4. HIỆU LỰC VÀ THỎA THUẬN CHUNG",
      "Hợp đồng có hiệu lực kể từ ngày ký. Nội dung cần được các bên rà soát, thống nhất trước khi ký.",
    ].join("\n"),
  },
  {
    id: "legal-consultation",
    name: "Phiếu tư vấn pháp lý",
    typeId: "legal-opinion",
    title: "Phiếu tư vấn pháp lý",
    fields: [
      { id: "client", label: "Khách hàng", placeholder: "Họ tên hoặc tên tổ chức" },
      { id: "matter", label: "Vụ việc", placeholder: "Tóm tắt vụ việc cần tư vấn" },
      { id: "question", label: "Câu hỏi tư vấn", placeholder: "Các nội dung khách hàng yêu cầu" },
      { id: "documents", label: "Tài liệu đã xem xét", placeholder: "Danh sách tài liệu và văn bản pháp luật" },
      { id: "advice", label: "Ý kiến tư vấn", placeholder: "Phân tích và hướng xử lý đề xuất" },
    ],
    buildContent: values => [
      "PHIẾU TƯ VẤN PHÁP LÝ",
      "",
      `Khách hàng: ${field(values, "client", "khách hàng")}`,
      `Vụ việc: ${field(values, "matter", "vụ việc")}`,
      "",
      "1. NỘI DUNG YÊU CẦU",
      field(values, "question", "câu hỏi tư vấn"),
      "",
      "2. TÀI LIỆU VÀ CƠ SỞ XEM XÉT",
      field(values, "documents", "tài liệu đã xem xét"),
      "",
      "3. Ý KIẾN TƯ VẤN / HƯỚNG XỬ LÝ",
      field(values, "advice", "ý kiến tư vấn"),
      "",
      "Phiếu này được lập trên cơ sở thông tin do khách hàng cung cấp tại thời điểm tư vấn; cần luật sư phụ trách rà soát trước khi phát hành.",
    ].join("\n"),
  },
  {
    id: "contract-liquidation",
    name: "Thông báo / biên bản thanh lý hợp đồng",
    typeId: "contract-liquidation",
    title: "Thông báo thanh lý hợp đồng dịch vụ pháp lý",
    fields: [
      { id: "client", label: "Khách hàng", placeholder: "Tên bên còn lại trong hợp đồng" },
      { id: "contract", label: "Hợp đồng được thanh lý", placeholder: "Số hợp đồng và ngày ký" },
      { id: "total", label: "Tổng phí hợp đồng", placeholder: "Số tiền và đơn vị tiền tệ" },
      { id: "paid", label: "Đã thanh toán", placeholder: "Số tiền đã thanh toán" },
      { id: "balance", label: "Còn phải thanh toán", placeholder: "Số dư hoặc ghi đã hoàn tất" },
      { id: "handover", label: "Bàn giao hồ sơ", placeholder: "Thời điểm / cách thức bàn giao" },
    ],
    buildContent: values => [
      "THÔNG BÁO / BIÊN BẢN THANH LÝ HỢP ĐỒNG",
      "",
      `Khách hàng: ${field(values, "client", "khách hàng")}`,
      `Hợp đồng dịch vụ pháp lý: ${field(values, "contract", "số hợp đồng và ngày ký")}`,
      "",
      "1. TÌNH HÌNH THỰC HIỆN VÀ THANH TOÁN",
      `Tổng phí hợp đồng: ${field(values, "total", "tổng phí hợp đồng")}`,
      `Đã thanh toán: ${field(values, "paid", "số tiền đã thanh toán")}`,
      `Còn phải thanh toán: ${field(values, "balance", "số dư thanh toán")}`,
      "",
      "2. BÀN GIAO VÀ XÁC NHẬN",
      `Hồ sơ, tài liệu được bàn giao: ${field(values, "handover", "thời điểm / cách thức bàn giao")}`,
      "Các bên kiểm tra thông tin thanh toán, nghĩa vụ còn lại và thống nhất nội dung trước khi ký.",
    ].join("\n"),
  },
  {
    id: "legal-advice-letter",
    name: "Thư tư vấn",
    typeId: "legal-advice-letter",
    title: "Thư tư vấn pháp lý",
    fields: [
      { id: "client", label: "Người nhận", placeholder: "Tên khách hàng / tổ chức" },
      { id: "matter", label: "Vấn đề tư vấn", placeholder: "Chủ đề chính của thư" },
      { id: "facts", label: "Thông tin vụ việc", placeholder: "Tóm tắt dữ kiện đã được cung cấp" },
      { id: "questions", label: "Yêu cầu tư vấn", placeholder: "Các câu hỏi cần trả lời" },
      { id: "basis", label: "Cơ sở pháp lý", placeholder: "Văn bản pháp luật áp dụng" },
      { id: "advice", label: "Ý kiến và đề xuất", placeholder: "Phân tích, kết luận và hướng thực hiện" },
    ],
    buildContent: values => [
      `Kính gửi: ${field(values, "client", "người nhận")}`,
      "",
      `V/v: ${field(values, "matter", "vấn đề tư vấn")}`,
      "",
      "I. THÔNG TIN VỤ VIỆC",
      field(values, "facts", "thông tin vụ việc"),
      "",
      "II. NỘI DUNG KHÁCH HÀNG YÊU CẦU",
      field(values, "questions", "yêu cầu tư vấn"),
      "",
      "III. CƠ SỞ PHÁP LÝ",
      field(values, "basis", "cơ sở pháp lý"),
      "",
      "IV. Ý KIẾN VÀ ĐỀ XUẤT",
      field(values, "advice", "ý kiến và đề xuất"),
      "",
      "Ý kiến trên được soạn theo thông tin hiện có và cần luật sư phụ trách kiểm tra, cập nhật trước khi gửi khách hàng.",
    ].join("\n"),
  },
];
