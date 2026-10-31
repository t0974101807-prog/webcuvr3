export type CulturePolicyStatus = "draft" | "review" | "approved" | "effective";

export interface CompanyCultureSection {
  id: string;
  slug: string;
  title: string;
  summary: string;
  content: string;
  highlight: string;
  published: boolean;
  order: number;
}

export interface CompanyCultureValue {
  id: string;
  title: string;
  description: string;
}

export interface CompanyCulturePolicy {
  code: string;
  title: string;
  summary: string;
  content: string;
  status: CulturePolicyStatus;
  version: string;
  owner: string;
  reviewer: string;
  approver: string;
  approvalDate: string;
  effectiveDate: string;
  notes: string;
}

export interface CompanyCultureForm {
  code: string;
  title: string;
  purpose: string;
  fields: string[];
  version: string;
  status: CulturePolicyStatus;
  owner: string;
  reviewer: string;
  approver: string;
  approvalDate: string;
  effectiveDate: string;
}

export interface CompanyCultureRevisionChange {
  category: string;
  code: string;
  label: string;
  before: string;
  after: string;
}

export interface CompanyCultureRevision {
  id: string;
  updatedAt: string;
  updatedBy: string;
  reason: string;
  changes: CompanyCultureRevisionChange[];
}

export interface CompanyCultureData {
  title: string;
  subtitle: string;
  sections: CompanyCultureSection[];
  values: CompanyCultureValue[];
  policies: CompanyCulturePolicy[];
  forms: CompanyCultureForm[];
  updatedAt: string;
  updatedBy: string;
}

export interface PublicCompanyCulture {
  title: string;
  subtitle: string;
  sections: CompanyCultureSection[];
  values: CompanyCultureValue[];
}

const initialSections: CompanyCultureSection[] = [
  {
    id: "culture",
    slug: "van-hoa-anh-duong",
    title: "Văn hóa Ánh Dương",
    summary: "Con người tạo nên giá trị – Văn hóa tạo nên sức mạnh.",
    content: "Văn hóa Ánh Dương được xây dựng trên nền tảng chuyên môn, chính trực, tôn trọng và tinh thần hợp tác. Chúng tôi hướng đến việc tạo ra giá trị bền vững cho khách hàng, đội ngũ và cộng đồng.",
    highlight: "Một cá nhân giỏi tạo ra giá trị. Một tập thể giỏi tạo nên sức mạnh bền vững.",
    published: true,
    order: 1,
  },
  {
    id: "philosophy",
    slug: "triet-ly-hoat-dong",
    title: "Triết lý hoạt động",
    summary: "Trí tuệ dẫn lối – Pháp lý thực thi.",
    content: "Chúng tôi tin vào sức mạnh của tri thức, tư duy độc lập và sự tận tâm. Mỗi giải pháp pháp lý hướng đến tính phù hợp, thận trọng và giá trị thiết thực.",
    highlight: "Hiểu đúng bản chất – Lựa chọn đúng giải pháp – Thực hiện có trách nhiệm.",
    published: true,
    order: 2,
  },
  {
    id: "mission-vision",
    slug: "su-menh-tam-nhin",
    title: "Sứ mệnh – Tầm nhìn",
    summary: "Dịch vụ pháp lý chuyên nghiệp, có cơ sở và hướng đến hiệu quả thực tiễn.",
    content: "Sứ mệnh của chúng tôi là đồng hành cùng khách hàng bằng dịch vụ pháp lý chuyên nghiệp và đáng tin cậy. Ánh Dương hướng đến một tổ chức phát triển bền vững, đóng góp tích cực cho xã hội.",
    highlight: "Đồng hành bằng tri thức, chính trực và sự tận tâm.",
    published: true,
    order: 3,
  },
  {
    id: "core-values",
    slug: "gia-tri-cot-loi",
    title: "Sáu giá trị cốt lõi",
    summary: "Sáu nguyên tắc định hướng cách chúng tôi hành động và hợp tác.",
    content: "Sáu giá trị cốt lõi thể hiện những nguyên tắc Ánh Dương theo đuổi trong quan hệ với khách hàng, đồng nghiệp và cộng đồng.",
    highlight: "Năng lực thực chất · Chính trực và đạo đức · Sức mạnh tập thể · Công bằng và minh bạch · Trách nhiệm đến cùng · Phát triển bền vững",
    published: true,
    order: 4,
  },
  {
    id: "people",
    slug: "con-nguoi-anh-duong",
    title: "Con người Ánh Dương",
    summary: "Tôn trọng tài năng – Nuôi dưỡng nhân cách – Phát triển con người.",
    content: "Con người là nền tảng của mọi giá trị. Ánh Dương trân trọng chuyên môn, sự tận tâm, tinh thần học hỏi và những góc nhìn đa dạng.",
    highlight: "Tôn trọng tài năng – Nuôi dưỡng nhân cách – Phát triển con người.",
    published: true,
    order: 5,
  },
  {
    id: "teamwork",
    slug: "van-hoa-dong-doi",
    title: "Văn hóa đồng đội",
    summary: "Tôn trọng, sẻ chia và cùng hướng đến thành công chung.",
    content: "Chúng tôi tin rằng sự tin cậy và tôn trọng giúp mỗi cá nhân phát huy thế mạnh. Thành công chung bắt đầu từ tinh thần sẻ chia và hợp tác.",
    highlight: "Cùng hợp tác, cùng phát triển.",
    published: true,
    order: 6,
  },
  {
    id: "client-service",
    slug: "van-hoa-phuc-vu-khach-hang",
    title: "Văn hóa phục vụ khách hàng",
    summary: "Lấy niềm tin làm nền tảng, lấy trách nhiệm làm cam kết.",
    content: "Chúng tôi trân trọng niềm tin của khách hàng và luôn hướng đến sự chuyên nghiệp, tận tâm, tôn trọng trong mọi tương tác.",
    highlight: "Lắng nghe bằng sự tôn trọng, đồng hành bằng sự tận tâm.",
    published: true,
    order: 7,
  },
  {
    id: "integrity",
    slug: "dao-duc-va-chinh-truc",
    title: "Đạo đức và chính trực",
    summary: "Uy tín được xây dựng từ những điều không thể thỏa hiệp.",
    content: "Chính trực là nền tảng của niềm tin. Ánh Dương luôn trân trọng sự trung thực, công bằng và đạo đức nghề nghiệp.",
    highlight: "Chính trực trong suy nghĩ và hành động.",
    published: true,
    order: 8,
  },
  {
    id: "development",
    slug: "phat-trien-nhan-su",
    title: "Phát triển nhân sự",
    summary: "Cơ hội phát triển dành cho người sẵn sàng trưởng thành.",
    content: "Chúng tôi khuyến khích tinh thần học hỏi suốt đời, phát triển chuyên môn và hoàn thiện bản thân để cùng tạo nên những giá trị tốt đẹp hơn.",
    highlight: "Học tập liên tục – Nâng cao năng lực – Cùng tạo cơ hội.",
    published: true,
    order: 9,
  },
  {
    id: "workplace",
    slug: "moi-truong-lam-viec",
    title: "Môi trường làm việc",
    summary: "Tôn trọng con người – Rõ ràng trách nhiệm – Công bằng trong ứng xử.",
    content: "Ánh Dương hướng đến môi trường chuyên nghiệp, cởi mở và tôn trọng, nơi mỗi người có thể phát huy năng lực và đóng góp tích cực.",
    highlight: "Cởi mở · Tôn trọng · Tích cực",
    published: true,
    order: 10,
  },
  {
    id: "sustainability",
    slug: "phat-trien-ben-vung",
    title: "Phát triển bền vững",
    summary: "Phát triển doanh nghiệp bằng giá trị lâu dài.",
    content: "Chúng tôi theo đuổi sự phát triển hài hòa giữa chất lượng chuyên môn, trách nhiệm xã hội và những giá trị lâu dài cho cộng đồng.",
    highlight: "Cùng tích lũy tri thức, cùng nâng cao chất lượng, cùng phát triển dài hạn.",
    published: true,
    order: 11,
  },
  {
    id: "commitment",
    slug: "cam-ket-anh-duong",
    title: "Cam kết Ánh Dương",
    summary: "Cùng xây dựng giá trị. Cùng phát triển năng lực. Cùng hướng đến tương lai bền vững.",
    content: "Ánh Dương cam kết giữ gìn các giá trị chuyên nghiệp, chính trực, tận tâm và tôn trọng trong hành trình đồng hành cùng khách hàng, đội ngũ và cộng đồng.",
    highlight: "Trí tuệ dẫn lối – Pháp lý thực thi.",
    published: true,
    order: 12,
  },
];

const initialValues: CompanyCultureValue[] = [
  { id: "capability", title: "Năng lực thực chất", description: "Đánh giá qua kiến thức, tư duy, chất lượng công việc và kết quả thực tế." },
  { id: "integrity", title: "Chính trực và đạo đức", description: "Trung thực, minh bạch, tuân thủ pháp luật, bảo mật và giữ gìn uy tín nghề nghiệp." },
  { id: "teamwork", title: "Sức mạnh tập thể", description: "Phối hợp, hỗ trợ và tôn trọng đóng góp để cùng tạo ra kết quả tốt hơn." },
  { id: "fairness", title: "Công bằng và minh bạch", description: "Cơ hội, trách nhiệm và sự ghi nhận dựa trên tiêu chí rõ ràng, có căn cứ." },
  { id: "accountability", title: "Trách nhiệm đến cùng", description: "Thực hiện cam kết, chủ động nhận diện rủi ro và quan tâm đến kết quả chung." },
  { id: "sustainability", title: "Phát triển bền vững", description: "Học tập liên tục, cải tiến và tạo giá trị lâu dài cho khách hàng, đội ngũ và doanh nghiệp." },
];

const initialPolicies: CompanyCulturePolicy[] = [
  { code: "VH-01", title: "Nhân sự và phát triển nghề nghiệp", summary: "Tuyển dụng, đánh giá, bổ nhiệm và thăng tiến.", content: "TRẠNG THÁI: DỰ THẢO NỘI BỘ – CHƯA CÓ HIỆU LỰC.\n\n1. Phạm vi và nguyên tắc\nÁp dụng cho nhân sự, người quản lý và bộ phận liên quan theo thẩm quyền được phê duyệt. Quyết định nhân sự dựa trên nhu cầu công việc, năng lực chuyên môn, đạo đức nghề nghiệp, kết quả và khả năng hợp tác; không thiên vị trên cơ sở không liên quan đến công việc hoặc trái pháp luật.\n\n2. Tuyển dụng và hội nhập\nQuy trình đề xuất: xác định nhu cầu và mô tả vị trí; đánh giá hồ sơ; phỏng vấn chuyên môn/tình huống; đánh giá giao tiếp và khả năng phối hợp; phê duyệt điều kiện làm việc; bàn giao tài khoản, phạm vi truy cập và kế hoạch hội nhập. Hồ sơ ứng viên và nhân sự chỉ được thu thập, sử dụng, lưu trữ theo mục đích hợp pháp và quyền truy cập được giao.\n\n3. Phát triển nghề nghiệp\nCó thể xây dựng lộ trình chuyên môn và lộ trình quản lý riêng. Thăng tiến không tự động theo thâm niên; cần tiêu chuẩn vị trí, kết quả thực tế, năng lực, đạo đức và quyết định của người có thẩm quyền. Tiêu chí và cơ hội cần được truyền đạt rõ ràng.\n\n4. Đánh giá và phản hồi\nMục tiêu công việc cần thống nhất trước kỳ đánh giá. Nhận xét phải cụ thể, dựa trên bằng chứng, có trao đổi và cơ hội giải trình; không sử dụng nhận xét mơ hồ như “không hợp văn hóa” làm căn cứ duy nhất cho quyết định bất lợi. Kết quả và kế hoạch cải thiện được lưu theo phân quyền.\n\n5. Trách nhiệm quản lý\nNgười quản lý phân công rõ việc, nguồn lực, tiến độ và tiêu chuẩn chất lượng; không chiếm công, giữ thông tin có chủ đích hoặc cản trở cơ hội phát triển. Tranh chấp đánh giá được chuyển cấp có thẩm quyền xem xét.\n\n6. Hồ sơ và rà soát\nBiểu mẫu tham khảo: mô tả vị trí, phiếu phỏng vấn, kế hoạch hội nhập, đánh giá định kỳ, kế hoạch phát triển và đề xuất bổ nhiệm. Bộ phận nhân sự rà soát định kỳ và bảo đảm thống nhất với hợp đồng lao động, nội quy lao động và quy định pháp luật hiện hành.", status: "draft", version: "0.1", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "", notes: "Dự thảo nội bộ; cần rà soát quy định lao động, dữ liệu cá nhân, hợp đồng lao động và thẩm quyền trước khi ban hành." },
  { code: "VH-02", title: "Thu nhập, hoa hồng và thưởng", summary: "Quy định lương, thưởng hợp đồng và thưởng hồ sơ.", content: "TRẠNG THÁI: DỰ THẢO NỘI BỘ – CHƯA CÓ HIỆU LỰC. Mọi tỷ lệ dưới đây chỉ là phương án tham khảo, không phải cam kết chi trả.\n\n1. Cấu trúc thu nhập\nCần tách bạch tiền lương theo thỏa thuận, phụ cấp/phúc lợi và khoản thưởng theo chính sách. Thưởng không thay thế nghĩa vụ trả lương hoặc quyền lợi bắt buộc. Mỗi chương trình phải xác định đối tượng, điều kiện, cơ sở tính, thời điểm ghi nhận, nguồn ngân sách, thuế và thẩm quyền phê duyệt.\n\n2. Phát triển kinh doanh và giới hạn nghề nghiệp\nTài liệu tham chiếu nêu phương án bậc 5%–10%, nhưng chưa xác định ngưỡng, cơ sở tính và điều kiện hưởng. Không triển khai khoản trả có bản chất thuê/môi giới khách hàng hoặc khoản bị quy tắc đạo đức nghề nghiệp luật sư cấm; không đổi tên khoản chi để né quy định. Trước khi xây dựng chính sách phải rà soát văn bản pháp luật và quy tắc nghề nghiệp hiện hành, mô tả công việc thực tế, chứng từ và cơ chế xử lý hủy hợp đồng/hoàn phí.\n\n3. Thưởng hoàn thành hồ sơ\nPhương án tham khảo trong tài liệu là bậc A/B/C với tỷ lệ dự kiến 10%/15%/20%. Chỉ xem xét sau khi xác định hợp lệ cơ sở lợi nhuận, điều kiện thu tiền, chi phí, thuế, vai trò đóng góp, cách chia quỹ và thẩm quyền. Bậc hồ sơ cần được xác định trước khi thực hiện phần việc chính hoặc khi phát sinh thay đổi trọng yếu; mọi ngoại lệ phải có lý do và phê duyệt lưu vết. Các tỷ lệ này chưa được áp dụng cho đến khi hoàn tất rà soát và ban hành chính thức.\n\n4. Quy trình đề xuất và thanh toán\nNgười đề xuất nêu căn cứ, người nhận, vai trò và số liệu. Người phụ trách chuyên môn xác nhận kết quả; kế toán kiểm tra số liệu/chứng từ/thuế; người có thẩm quyền độc lập phê duyệt. Không tự phê duyệt khoản thưởng của mình; không chi trả trên hợp đồng chưa đạt điều kiện thu tiền hoặc hồ sơ chưa được quyết toán.\n\n5. Công khai và kiểm soát\nQuy định thưởng chính thức phải được phổ biến theo yêu cầu pháp luật, tham vấn tổ chức đại diện người lao động khi thuộc trường hợp áp dụng, có cơ chế giải trình và lưu hồ sơ. Biểu mẫu tham khảo: đề xuất thưởng hợp đồng, xếp bậc hồ sơ, quyết toán lợi nhuận, phân bổ thưởng và phê duyệt chi.", status: "draft", version: "0.1", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "", notes: "Bắt buộc rà soát pháp luật, thuế, quy tắc đạo đức nghề nghiệp và thẩm quyền. Không tự áp dụng tỷ lệ 5%–10% hoặc 10%–20% từ tài liệu tham khảo." },
  { code: "VH-03", title: "Quản lý chi phí và lợi nhuận hồ sơ", summary: "Xác định doanh thu, chi phí, lợi nhuận và quỹ thưởng.", content: "TRẠNG THÁI: DỰ THẢO NỘI BỘ – CHƯA CÓ HIỆU LỰC.\n\n1. Mục đích\nMỗi hồ sơ cần có căn cứ đối chiếu doanh thu, chi phí, công nợ và kết quả tài chính. Không phân phối lợi nhuận hoặc tính thưởng khi số liệu thiếu, chưa được đối chiếu hoặc chưa được người có trách nhiệm xác nhận.\n\n2. Phân loại doanh thu\nGhi nhận riêng phí dịch vụ theo hợp đồng, doanh thu bổ sung đã thỏa thuận và các khoản khác đủ điều kiện hạch toán. Tiền thu hộ/chi hộ, tiền chưa đến hạn hoặc khoản chưa đủ điều kiện ghi nhận không mặc nhiên là doanh thu tính thưởng. Kế toán áp dụng chuẩn mực và quy định hiện hành.\n\n3. Phân loại chi phí\nTách chi phí trực tiếp có chứng từ khỏi chi phí quản lý chung; xác định nguyên tắc phân bổ nhất quán, có căn cứ và được phê duyệt. Mọi khoản chi cần gắn hồ sơ, mục đích, người đề xuất, người xác nhận và chứng từ phù hợp; khoản điều chỉnh cần nêu lý do.\n\n4. Quyết toán và xác định lợi nhuận\nĐối chiếu hợp đồng, khoản đã thu, công nợ, chi phí hợp lệ và nghĩa vụ thuế do kế toán xác định theo tình trạng thực tế của doanh nghiệp. Không áp dụng một tỷ lệ thuế cố định cho mọi hồ sơ. Công thức quỹ thưởng (nếu được ban hành) phải dùng cơ sở lợi nhuận đã được kế toán và người có thẩm quyền xác nhận, nêu rõ khoản khấu trừ, ngày chốt và phương thức phân bổ.\n\n5. Trách nhiệm và lưu trữ\nNgười phụ trách hồ sơ xác nhận phạm vi/kết quả; kế toán kiểm tra số liệu; quản lý rà soát các khoản phân bổ; người có thẩm quyền phê duyệt quyết toán/ngoại lệ. Lưu bảng doanh thu, chi phí trực tiếp, phân bổ chi phí chung, căn cứ thuế, quyết toán và biên bản xác nhận hoàn thành cùng hồ sơ theo phân quyền.\n\n6. Kiểm tra\nĐịnh kỳ đối chiếu chênh lệch và cập nhật nguyên nhân; cấm sửa số liệu không có lịch sử. Quy trình này cần thống nhất với chính sách kế toán, thuế và quy chế thưởng đã được phê duyệt.", status: "draft", version: "0.1", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "", notes: "Kế toán cần rà soát chính sách kế toán, chứng từ, thuế áp dụng và căn cứ phân bổ trước khi ban hành." },
  { code: "VH-04", title: "Cấp phát thiết bị và phúc lợi gắn bó", summary: "Cấp máy tính, nâng cấp, quản lý tài sản.", content: "TRẠNG THÁI: DỰ THẢO NỘI BỘ – CHƯA CÓ HIỆU LỰC. Các mốc thâm niên/định mức là đề xuất, chưa phải quyền lợi đã cam kết.\n\n1. Nguyên tắc\nCấp phát căn cứ nhu cầu công việc, yêu cầu bảo mật, ngân sách và tiêu chuẩn cấu hình được phê duyệt. Thiết bị mặc định là tài sản công ty, trừ khi có quyết định chuyển quyền sở hữu bằng văn bản.\n\n2. Đề xuất và phê duyệt\nTrưởng bộ phận mô tả nhu cầu; bộ phận công nghệ đánh giá cấu hình, khả năng quản trị và bảo mật; kế toán xác nhận ngân sách; người có thẩm quyền phê duyệt. Khi bàn giao phải ghi mã tài sản, số serial, tình trạng, phụ kiện, người nhận và trách nhiệm bảo quản.\n\n3. Sử dụng và bảo mật\nKhông tự ý cho mượn, cài phần mềm không được phép, vô hiệu hóa biện pháp bảo vệ hoặc chuyển dữ liệu công ty sang môi trường cá nhân trái quy định. Báo ngay mất mát, hư hỏng hoặc nghi ngờ lộ dữ liệu. Bảo trì, sửa chữa, nâng cấp và thay mới cần có đánh giá kỹ thuật, ngân sách và lịch sử.\n\n4. Nâng cấp và phúc lợi\nTài liệu tham chiếu gợi ý các mốc 12 tháng, 2 năm, 3 năm và 5 năm để xem xét thiết bị/phúc lợi. Đây chỉ là đề xuất; công ty phải chốt cách tính thâm niên, tình trạng thiết bị, định mức, ngân sách, đối tượng, điều kiện và xử lý khi chuyển vị trí trước khi công bố. Không tự phát sinh quyền lợi chỉ từ các mốc đề xuất.\n\n5. Điều chuyển và thu hồi\nKhi thay đổi vị trí hoặc chấm dứt công việc, người dùng bàn giao thiết bị và quyền truy cập. Bộ phận phụ trách sao lưu dữ liệu công việc theo thẩm quyền, thu hồi tài khoản và xử lý/xóa dữ liệu an toàn trước khi cấp lại thiết bị.\n\n6. Hồ sơ\nDùng phiếu đề nghị, biên bản bàn giao, đánh giá nâng cấp, biên bản thu hồi và danh mục tài sản; lưu người đề xuất, người kiểm tra và người phê duyệt.", status: "draft", version: "0.1", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "", notes: "Mọi mốc thâm niên, định mức thiết bị và phúc lợi cần được phê duyệt ngân sách và pháp chế trước khi công bố." },
  { code: "VH-05", title: "Quản trị hồ sơ pháp lý", summary: "Phân công, kiểm tra, phê duyệt, bàn giao và đóng hồ sơ.", content: "TRẠNG THÁI: DỰ THẢO NỘI BỘ – CHƯA CÓ HIỆU LỰC.\n\n1. Nguyên tắc\nMỗi hồ sơ có mã định danh, khách hàng, phạm vi dịch vụ, người phụ trách, người thực hiện, người rà soát/phê duyệt, thời hạn, trạng thái, quyền truy cập và lịch sử xử lý. Không để hồ sơ phụ thuộc duy nhất vào trí nhớ, thiết bị hoặc tài khoản cá nhân.\n\n2. Quy trình bảy bước\n(1) Tiếp nhận: ghi yêu cầu, kiểm tra xung đột lợi ích và tài liệu. (2) Phân công: xác định vai trò, trách nhiệm và quyền truy cập. (3) Lập kế hoạch: đầu việc, thời hạn, rủi ro, chi phí và mốc cập nhật khách hàng. (4) Thực hiện: nghiên cứu, thu thập tài liệu, soạn thảo và ghi tiến độ. (5) Rà soát: kiểm tra căn cứ, chứng cứ, tính nhất quán, thẩm quyền và rủi ro. (6) Phê duyệt/bàn giao: chỉ phát hành tài liệu hoặc cam kết bởi người có thẩm quyền. (7) Đóng hồ sơ: đối chiếu kết quả, công nợ, chi phí, lưu trữ và bài học kinh nghiệm.\n\n3. Phân định trách nhiệm\nNgười phụ trách điều phối và báo cáo; người thực hiện chịu trách nhiệm phần việc được giao; người rà soát kiểm tra chất lượng trong phạm vi; người phê duyệt quyết định phát hành; kế toán xác nhận dữ liệu tài chính thuộc trách nhiệm. Bất đồng chuyên môn được trình bày có căn cứ và chuyển cấp có thẩm quyền nếu cần.\n\n4. Trao đổi với khách hàng\nCập nhật tiến độ, phạm vi, tài liệu cần bổ sung và rủi ro theo cam kết dịch vụ. Không hứa hẹn kết quả ngoài khả năng kiểm soát. Chỉ chia sẻ thông tin đúng người, đúng mục đích và kênh được phép.\n\n5. Đóng và bàn giao\nKiểm tra đủ sản phẩm bàn giao, trạng thái công nợ, tài liệu gốc, quyền truy cập, thời hạn lưu trữ và các công việc còn mở. Ghi nhận bài học đã loại bỏ thông tin nhận diện khách hàng.\n\n6. Kiểm soát chất lượng\nSai sót được phân tích theo nguyên nhân, quy trình và biện pháp phòng ngừa, không quy kết thiếu căn cứ. Biểu mẫu tham khảo gồm tiếp nhận, giao việc, rà soát, phê duyệt, bàn giao và đóng hồ sơ.", status: "draft", version: "0.1", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "", notes: "Cần đối chiếu với hợp đồng dịch vụ, quy trình xử lý hồ sơ và phân quyền dữ liệu đang vận hành." },
  { code: "VH-06", title: "Đạo đức, bảo mật và xung đột lợi ích", summary: "Bảo vệ khách hàng, dữ liệu và uy tín nghề nghiệp.", content: "TRẠNG THÁI: DỰ THẢO NỘI BỘ – CHƯA CÓ HIỆU LỰC.\n\n1. Chính trực và đạo đức\nTrung thực trong tư vấn, báo cáo và giao tiếp; tôn trọng khách hàng; không làm giả tài liệu, che giấu sai sót hoặc dùng vị trí/thông tin để trục lợi. Luật sư và người tham gia công việc pháp lý tuân thủ pháp luật và quy tắc đạo đức nghề nghiệp hiện hành; khi có nghi vấn phải xin ý kiến người phụ trách chuyên môn.\n\n2. Phân loại thông tin\nPhân loại tối thiểu: công khai đã được phép công bố; nội bộ; bảo mật theo vai trò; đặc biệt nhạy cảm như hồ sơ khách hàng, chiến lược vụ việc, dữ liệu cá nhân và thông tin cần kiểm soát nghiêm ngặt. Quyền truy cập theo nhu cầu công việc, được cấp/thu hồi có lưu vết.\n\n3. Bảo vệ dữ liệu\nKhông sao chép hồ sơ sang thiết bị cá nhân, gửi qua tài khoản không được duyệt, chia sẻ mật khẩu hoặc nhập dữ liệu khách hàng vào công cụ AI/dịch vụ bên ngoài chưa được cho phép. Chỉ sử dụng dữ liệu đúng mục đích, phạm vi và thẩm quyền; bảo đảm lưu trữ, truyền tải và tiêu hủy an toàn.\n\n4. Xung đột lợi ích\nChủ động khai báo quan hệ, lợi ích hoặc hoạt động có thể ảnh hưởng đến độc lập, khách hàng hay công việc. Người xử lý đánh giá xung đột và quyết định biện pháp như hạn chế truy cập, thay đổi người phụ trách, xin chấp thuận phù hợp hoặc từ chối công việc theo quy định.\n\n5. Sự cố bảo mật\nBáo ngay thất lạc, truy cập trái phép, gửi nhầm hoặc nguy cơ lộ dữ liệu qua kênh nội bộ được chỉ định. Người phụ trách ghi nhận, giới hạn ảnh hưởng, bảo toàn chứng cứ, thông báo đúng cấp và triển khai khắc phục theo quy trình.\n\n6. Hồ sơ và đào tạo\nDùng cam kết bảo mật, khai báo xung đột, phiếu cấp quyền và báo cáo sự cố. Đào tạo định kỳ và rà soát theo pháp luật về dữ liệu, bảo mật và quy tắc nghề nghiệp hiện hành.", status: "draft", version: "0.1", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "", notes: "Bắt buộc rà soát nghĩa vụ bảo mật, dữ liệu cá nhân, quy tắc đạo đức nghề nghiệp và quy trình phản ứng sự cố." },
  { code: "VH-07", title: "Quản trị tri thức và đào tạo", summary: "Chia sẻ kinh nghiệm, xây dựng tài liệu dùng chung.", content: "TRẠNG THÁI: DỰ THẢO NỘI BỘ – CHƯA CÓ HIỆU LỰC.\n\n1. Mục tiêu\nChuyển kinh nghiệm phù hợp thành tri thức có thể tìm kiếm, kế thừa và sử dụng đúng phạm vi; giảm phụ thuộc vào một cá nhân và nâng chất lượng chuyên môn.\n\n2. Loại tri thức\nTài liệu/mẫu đã duyệt; phân tích vấn đề pháp lý; bài học từ hồ sơ; hướng dẫn nghiệp vụ, quy trình và danh sách kiểm tra; tài liệu đào tạo; lỗi đã gặp và cách phòng ngừa. Mỗi tài liệu có người phụ trách, phiên bản, ngày cập nhật, trạng thái, nguồn và phạm vi truy cập.\n\n3. Biên soạn và rà soát\nNgười soạn phân biệt thông tin đã xác minh với nhận định, trích dẫn nguồn và nêu ngày rà soát. Tài liệu chuyên môn phải được người phù hợp rà soát trước khi dùng như hướng dẫn chung. Tài liệu hết hiệu lực phải được đánh dấu, lưu phiên bản lịch sử và dẫn tới bản thay thế để tránh sử dụng nhầm.\n\n4. Bảo vệ thông tin\nKhông đưa dữ liệu nhận diện khách hàng, bí mật vụ việc hoặc dữ liệu cá nhân vào tài liệu chia sẻ/đào tạo nếu chưa được phép hoặc chưa xử lý ẩn danh phù hợp. Quyền xem, tải và sửa phải theo vai trò và nhu cầu công việc.\n\n5. Đào tạo\nKế hoạch đào tạo căn cứ nhu cầu công việc, năng lực còn thiếu và định hướng đã được phê duyệt. Ghi nhận mục tiêu, người tham gia, tài liệu, kết quả và phản hồi. Người quản lý hỗ trợ nhân sự áp dụng kiến thức vào công việc.\n\n6. Ghi nhận đóng góp\nChất lượng tài liệu, khả năng tái sử dụng, tính chính xác và tuân thủ bảo mật có thể là căn cứ ghi nhận theo chính sách riêng đã được ban hành; không tự phát sinh khoản thưởng. Dùng phiếu bài học, đề xuất tài liệu chuẩn, kế hoạch và đánh giá sau đào tạo.", status: "draft", version: "0.1", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "", notes: "Không đưa bí mật khách hàng hoặc dữ liệu nhận diện vào kho tri thức; xác định quyền truy cập và quy trình kiểm duyệt tài liệu." },
  { code: "VH-08", title: "Đánh giá hiệu quả và khen thưởng", summary: "Đo lường kết quả cá nhân và tập thể.", content: "TRẠNG THÁI: DỰ THẢO NỘI BỘ – CHƯA CÓ HIỆU LỰC. Khung trọng số bên dưới là đề xuất cần tham vấn và phê duyệt.\n\n1. Nguyên tắc\nĐánh giá kết quả cá nhân cùng đóng góp tập thể, dùng tiêu chí được thông báo trước, bằng chứng cụ thể và cơ hội trao đổi/giải trình. Không đánh giá chỉ theo doanh thu, số hồ sơ hoặc mức độ thân cận. Không dùng điểm kết quả cao để bù trừ vi phạm đạo đức, bảo mật hoặc tuân thủ.\n\n2. Khung 100 điểm tham khảo\nChất lượng chuyên môn và kết quả: 35; tiến độ và hiệu quả: 20; đồng đội và đóng góp chung: 20; học tập và cải tiến: 15; đạo đức, bảo mật và tuân thủ: 10. Trọng số phải được kiểm chứng theo từng nhóm vị trí, thống nhất với yêu cầu công việc và ban hành trước khi sử dụng.\n\n3. Chu kỳ\nĐầu kỳ thống nhất mục tiêu; giữa kỳ trao đổi tiến độ/hỗ trợ; cuối kỳ nhân sự tự đánh giá và nộp bằng chứng; quản lý đánh giá theo tiêu chí; tổ chức trao đổi để nhân sự giải trình; người có thẩm quyền phê duyệt; kết quả và kế hoạch phát triển được lưu có phân quyền. Cơ chế khiếu nại/xem xét lại cần quy định rõ.\n\n4. Bằng chứng và công bằng\nCó thể xem xét chất lượng sản phẩm, thời hạn, kết quả rà soát, phản hồi khách hàng phù hợp, hỗ trợ đồng đội, đào tạo và sáng kiến. Bảo vệ dữ liệu khách hàng khi dùng làm bằng chứng; bảo đảm đánh giá tương xứng vai trò, nguồn lực và mức độ phức tạp.\n\n5. Khen thưởng\nGhi nhận cần căn cứ, ngân sách, tiêu chí, người nhận, lý do, kiểm tra xung đột lợi ích và phê duyệt độc lập. Không hứa trước khoản thưởng chưa được duyệt. Chính sách chi trả phải tuân thủ quy định lao động, thuế và quy định áp dụng.\n\n6. Biểu mẫu\nPhiếu tự đánh giá, phiếu quản lý, biên bản trao đổi và đề xuất khen thưởng. Lưu giới hạn theo mục đích, thời hạn và quyền truy cập hồ sơ nhân sự.", status: "draft", version: "0.1", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "", notes: "Khung điểm là đề xuất; cần tham vấn, hiệu chỉnh theo vị trí và rà soát pháp luật lao động trước khi áp dụng." },
  { code: "VH-09", title: "Phản ánh nội bộ và giải quyết bất đồng", summary: "Chống thiên vị, bảo vệ phản ánh thiện chí.", content: "TRẠNG THÁI: DỰ THẢO NỘI BỘ – CHƯA CÓ HIỆU LỰC.\n\n1. Phạm vi\nTiếp nhận phản ánh thiện chí về thiên vị, chiếm công, phân phối thiếu minh bạch, ứng xử không phù hợp, xung đột lợi ích, bảo mật, chất lượng chuyên môn hoặc dấu hiệu vi phạm quy định. Phản ánh không thay thế các kênh khiếu nại/báo cáo bắt buộc theo pháp luật.\n\n2. Quy trình sáu bước\n(1) Tiếp nhận và ghi ngày, sự việc, người liên quan, tài liệu hiện có. (2) Phân loại mức độ, tính khẩn cấp, thẩm quyền và xung đột lợi ích. (3) Xác minh khách quan, giới hạn người được biết và bảo toàn chứng cứ. (4) Kết luận dựa trên thông tin kiểm chứng, phân biệt sự kiện và nội dung chưa đủ chứng cứ. (5) Đề xuất khắc phục/xử lý đúng thẩm quyền. (6) Theo dõi khắc phục và nguy cơ trả đũa.\n\n3. Bảo đảm công bằng\nNgười bị phản ánh không tự quyết định xác minh; người xử lý khai báo xung đột. Các bên được trình bày và cung cấp tài liệu. Thông tin giữ kín trong phạm vi cần thiết. Không trả đũa người phản ánh thiện chí và không áp dụng biện pháp bất lợi chỉ dựa trên tin đồn/cáo buộc chưa xác minh.\n\n4. Chuyển cấp độc lập\nNếu nội dung liên quan người đứng đầu hoặc người có thẩm quyền cuối cùng, chuyển tới người/cơ chế độc lập hơn do doanh nghiệp chỉ định; người tiếp nhận phải ghi nhận lý do và giới hạn truy cập.\n\n5. Hồ sơ và thời hạn\nBiểu mẫu gồm phiếu phản ánh, biên bản xác minh, bản giải trình, kết luận/xử lý và theo dõi khắc phục. Thời hạn, kênh tiếp nhận, người thay thế khi xung đột và quy định lưu giữ cần được doanh nghiệp phê duyệt trước khi vận hành. Thông tin sai lệch cố ý được xử lý theo quy trình phù hợp, không làm nản lòng phản ánh thiện chí.", status: "draft", version: "0.1", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "", notes: "Cần chỉ định đầu mối độc lập, kênh tiếp nhận an toàn, thời hạn xử lý và biện pháp chống trả đũa trước khi công bố nội bộ." },
  { code: "VH-10", title: "Phân quyền, phê duyệt và kiểm soát", summary: "Xác định thẩm quyền và trách nhiệm giải trình.", content: "TRẠNG THÁI: DỰ THẢO NỘI BỘ – CHƯA CÓ HIỆU LỰC.\n\n1. Nguyên tắc\nMỗi quyết định trọng yếu có người đề xuất, người kiểm tra và người phê duyệt phù hợp; tách nhiệm vụ theo mức rủi ro pháp lý, tài chính và bảo mật. Không tự phê duyệt lợi ích của mình. Người thực hiện chỉ hành động trong phạm vi ủy quyền còn hiệu lực.\n\n2. Ma trận thẩm quyền cần ban hành\nPhân công hồ sơ: quản lý chuyên môn đề xuất, người có thẩm quyền quyết định theo quy chế. Phát hành tài liệu pháp lý: người được giao rà soát/phê duyệt theo từng hồ sơ. Chi phí: người phụ trách và kế toán kiểm tra, người có thẩm quyền tài chính phê duyệt. Thưởng: quản lý đề xuất, kế toán/chuyên môn xác nhận căn cứ, người độc lập có thẩm quyền quyết định. Thiết bị: bộ phận đề xuất, quản lý tài sản/công nghệ kiểm tra, người có thẩm quyền ngân sách phê duyệt. Quyền dữ liệu: chủ thể có thẩm quyền phê duyệt, quản trị hệ thống thực hiện và lưu vết. Phản ánh: đầu mối độc lập xác minh, cấp không có xung đột quyết định.\n\n3. Ủy quyền và ngoại lệ\nVăn bản ủy quyền phải ghi người ủy quyền/được ủy quyền, phạm vi, hạn mức, thời hạn, điều kiện và cơ chế thu hồi. Ngoại lệ phải có lý do, đánh giá rủi ro, biện pháp giảm thiểu, người rà soát và người phê duyệt; không dùng ngoại lệ để hợp thức hóa hành vi trái pháp luật.\n\n4. Nhật ký và kiểm tra\nLưu người thực hiện, thời điểm, quyết định, căn cứ, thay đổi và phê duyệt đối với tiền, tài sản, quyền truy cập, phát hành tài liệu và xử lý phản ánh. Rà soát theo rủi ro, phân quyền tối thiểu, thu hồi quyền khi đổi vai trò/nghỉ việc và kiểm tra định kỳ.\n\n5. Trách nhiệm\nMỗi chức danh phải gắn với cá nhân/nhóm được ủy quyền, giới hạn và người thay thế. Ma trận cần thống nhất với sơ đồ tổ chức, quy trình ERP, quy chế tài chính, nghiệp vụ và pháp luật. Bộ phận phụ trách trình lãnh đạo phê duyệt, công bố nội bộ và cập nhật khi cơ cấu hoặc quy định thay đổi.", status: "draft", version: "0.1", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "", notes: "Cần gắn ma trận với chức danh, hạn mức cụ thể, sơ đồ tổ chức và các quy trình hiện hành; không dùng tài liệu dự thảo làm căn cứ trao quyền." },
];

const initialForms: CompanyCultureForm[] = [
  { code: "BM-01", title: "Phiếu giao việc", purpose: "Người thực hiện, đầu ra, thời hạn, người rà soát.", fields: ["Mã hồ sơ / công việc", "Người giao việc", "Người thực hiện", "Nội dung và phạm vi công việc", "Đầu ra cần bàn giao", "Thời hạn", "Người rà soát", "Tiến độ / kết quả", "Ghi chú và xác nhận"], version: "0.1", status: "draft", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "" },
  { code: "BM-02", title: "Phiếu đánh giá nhân sự", purpose: "Kết quả, tiêu chí, bằng chứng, kế hoạch cải thiện.", fields: ["Nhân sự / vị trí", "Kỳ đánh giá", "Mục tiêu và tiêu chí", "Kết quả thực hiện", "Bằng chứng", "Điểm mạnh", "Nội dung cần cải thiện", "Kế hoạch phát triển", "Ý kiến nhân sự và quản lý"], version: "0.1", status: "draft", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "" },
  { code: "BM-03", title: "Phiếu đề xuất thưởng hợp đồng", purpose: "Căn cứ, vai trò, cơ sở tính, kiểm tra tính hợp pháp.", fields: ["Mã hợp đồng / hồ sơ", "Căn cứ đề xuất", "Vai trò và đóng góp", "Cơ sở tính và chứng từ", "Mức đề xuất", "Kiểm tra tuân thủ pháp luật và đạo đức nghề nghiệp", "Nguồn ngân sách", "Người rà soát", "Người phê duyệt"], version: "0.1", status: "draft", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "" },
  { code: "BM-04", title: "Bảng quyết toán hồ sơ", purpose: "Doanh thu, chi phí, thuế phân bổ, lợi nhuận, quỹ thưởng.", fields: ["Mã hồ sơ", "Doanh thu và chứng từ", "Chi phí trực tiếp", "Chi phí chung phân bổ", "Thuế và căn cứ phân bổ", "Lợi nhuận", "Quỹ thưởng đề xuất", "Người lập / rà soát / phê duyệt"], version: "0.1", status: "draft", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "" },
  { code: "BM-05", title: "Phiếu phân bổ thưởng hồ sơ", purpose: "Bậc đề xuất, người nhận, lý do, phê duyệt.", fields: ["Mã hồ sơ", "Quỹ thưởng được duyệt", "Danh sách người nhận và vai trò", "Tỷ lệ / số tiền đề xuất", "Căn cứ và lý do phân bổ", "Kiểm tra giới hạn chính sách", "Người rà soát", "Người phê duyệt", "Xác nhận chi trả"], version: "0.1", status: "draft", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "" },
  { code: "BM-06", title: "Phiếu cấp phát thiết bị", purpose: "Tài sản, cấu hình, người dùng, thời gian bàn giao.", fields: ["Mã tài sản", "Tên thiết bị / cấu hình / số serial", "Người sử dụng / bộ phận", "Tình trạng khi bàn giao", "Ngày cấp phát", "Thời hạn / điều kiện sử dụng", "Cam kết bảo quản và bảo mật", "Biên bản bàn giao / thu hồi"], version: "0.1", status: "draft", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "" },
  { code: "BM-07", title: "Phiếu rà soát hồ sơ", purpose: "Vấn đề pháp lý, căn cứ, rủi ro, kết luận.", fields: ["Mã hồ sơ", "Vấn đề cần rà soát", "Tài liệu / tình tiết liên quan", "Căn cứ pháp lý", "Phân tích và phương án", "Rủi ro và biện pháp kiểm soát", "Kết luận / kiến nghị", "Người rà soát / phê duyệt"], version: "0.1", status: "draft", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "" },
  { code: "BM-08", title: "Phiếu bài học kinh nghiệm", purpose: "Vấn đề, cách xử lý, kinh nghiệm, quyền truy cập.", fields: ["Tình huống / vấn đề", "Cách xử lý", "Kết quả", "Bài học kinh nghiệm", "Tài liệu có thể chuẩn hóa", "Thông tin cần ẩn danh", "Phạm vi quyền truy cập", "Người biên soạn / duyệt"], version: "0.1", status: "draft", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "" },
  { code: "BM-09", title: "Phiếu phản ánh nội bộ", purpose: "Nội dung, bằng chứng, mức độ khẩn cấp.", fields: ["Ngày tiếp nhận", "Nội dung phản ánh", "Sự việc / thời gian / địa điểm", "Bằng chứng kèm theo", "Mức độ khẩn cấp / rủi ro", "Yêu cầu bảo mật / liên hệ an toàn", "Người tiếp nhận độc lập", "Kết quả xác minh / biện pháp"], version: "0.1", status: "draft", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "" },
  { code: "BM-10", title: "Phiếu phê duyệt ngoại lệ", purpose: "Lý do, rủi ro, người phê duyệt, thời hạn áp dụng.", fields: ["Quy định / quy trình xin ngoại lệ", "Lý do và phạm vi", "Phương án thay thế", "Rủi ro và biện pháp giảm thiểu", "Người đề xuất", "Người rà soát", "Người có thẩm quyền phê duyệt", "Thời hạn / điều kiện rà soát lại"], version: "0.1", status: "draft", owner: "", reviewer: "", approver: "", approvalDate: "", effectiveDate: "" },
];

const supplementalPolicyDrafts: Array<Pick<CompanyCulturePolicy, "title" | "summary" | "content">> = [
  {
    title: "Làm việc và phối hợp nội bộ",
    summary: "Phân công rõ người phụ trách, người thực hiện, người kiểm tra, thời hạn và đầu ra.",
    content: "Mỗi công việc cần xác định người chịu trách nhiệm chính, người thực hiện, người kiểm tra khi cần, thời hạn, kết quả đầu ra và trạng thái. Công việc được ghi nhận trên hệ thống do công ty chỉ định để bảo đảm theo dõi và bàn giao.\n\nKhông giữ riêng hồ sơ, khách hàng hoặc kết quả công việc làm lợi thế cá nhân; không tự ý thay đổi nội dung đã duyệt, cam kết vượt thẩm quyền, chuyển giao hồ sơ, xóa hoặc di chuyển dữ liệu. Khi có rủi ro hoặc bất đồng, báo người phụ trách và lưu phương án xử lý.",
  },
  {
    title: "Họp và báo cáo",
    summary: "Tổ chức họp để giải quyết công việc, ghi nhận quyết định và theo dõi đầu việc.",
    content: "Cuộc họp cần có mục tiêu, người chủ trì, nội dung cần quyết định và thành phần phù hợp. Họp hồ sơ tập trung vào phương án chuyên môn, chứng cứ, thời hạn và rủi ro; họp vận hành tập trung vào tiến độ, nguồn lực và vướng mắc.\n\nBiên bản ghi kết luận, người chịu trách nhiệm, thời hạn và nội dung theo dõi. Không yêu cầu báo cáo lặp lại thông tin đã có đầy đủ trên Legal OS nếu không cần xác minh hoặc tổng hợp. Báo cáo phải đúng phạm vi truy cập và hạn chế dữ liệu khách hàng, nhân sự không cần thiết.",
  },
  {
    title: "Quản lý tài liệu và tri thức",
    summary: "Phân loại, kiểm soát phiên bản và chia sẻ tri thức theo quyền truy cập.",
    content: "Phân loại tài liệu tối thiểu thành công khai, nội bộ, nghiệp vụ, khách hàng và hạn chế. Mỗi tài liệu chính thức cần mã/tên, người soạn, người kiểm tra, người phê duyệt, phiên bản, ngày ban hành, trạng thái và tài liệu thay thế nếu có. Không sử dụng bản dự thảo hoặc bản hết hiệu lực như tài liệu chính thức.\n\nTài liệu tri thức phải ghi nguồn pháp lý, phạm vi sử dụng, ngày kiểm tra và trạng thái xác minh. Khi chia sẻ bài học hồ sơ, loại bỏ hoặc kiểm soát thông tin nhận diện khách hàng; người sử dụng phải đánh giá lại tình tiết, chứng cứ và pháp luật áp dụng.",
  },
  {
    title: "Sử dụng AI và công nghệ",
    summary: "AI hỗ trợ nghiệp vụ nhưng không thay thế trách nhiệm chuyên môn của luật sư.",
    content: "AI có thể hỗ trợ tóm tắt tài liệu được phép xử lý, tra cứu, phân tích, lập bản nháp, kiểm tra cấu trúc, phân loại và tự động hóa hành chính. Người sử dụng phải kiểm tra nguồn luật, hiệu lực, trích dẫn, dữ kiện và tính chính xác trước khi dùng kết quả để tư vấn hoặc gửi khách hàng/cơ quan.\n\nKhông đưa dữ liệu khách hàng, bí mật nghề nghiệp hoặc dữ liệu cá nhân vào công cụ chưa được phê duyệt. Không giao cho AI quyết định phân công, phê duyệt, kỷ luật hay quyền lợi nhân sự. Báo cáo khi phát hiện kết quả sai lệch hoặc nguy cơ lộ dữ liệu.",
  },
  {
    title: "Bảo mật và xử lý sự cố",
    summary: "Báo cáo, khoanh vùng, xác minh và khắc phục sự cố bảo mật có lưu vết.",
    content: "Sự cố cần báo cáo gồm mất thiết bị, gửi nhầm tài liệu, truy cập trái quyền, lộ thông tin khách hàng, tài khoản bị chiếm quyền, xóa nhầm dữ liệu hoặc chuyển dữ liệu sang hệ thống không được phép.\n\nQuy trình tham khảo: báo cáo ngay; tiếp nhận và phân loại; khoanh vùng, hạn chế thiệt hại; bảo toàn chứng cứ và nhật ký; xác minh nguyên nhân; khôi phục an toàn; thực hiện nghĩa vụ thông báo nếu áp dụng; ghi nhận bài học và biện pháp phòng ngừa. Không tự ý xóa nhật ký hoặc che giấu sự cố.",
  },
  {
    title: "Nghỉ phép, vắng mặt và bàn giao",
    summary: "Duy trì công việc và bảo vệ thời hạn trong thời gian nhân sự vắng mặt.",
    content: "Việc xin nghỉ, thông báo vắng mặt và phê duyệt thực hiện theo quy định lao động, hợp đồng và quy trình nhân sự được ban hành; không đặt thêm điều kiện làm giảm quyền theo pháp luật.\n\nTrước khi vắng mặt, người phụ trách cập nhật trạng thái công việc, thời hạn, tài liệu, việc cần xử lý, người tiếp nhận và rủi ro cần lưu ý. Hồ sơ có thời hạn pháp lý quan trọng phải được bàn giao rõ và xác nhận. Người tiếp nhận chỉ được cấp quyền cần thiết.",
  },
  {
    title: "Ghi nhận thành tích và đóng góp",
    summary: "Ghi nhận chất lượng công việc và đóng góp thiết thực cho tập thể.",
    content: "Đóng góp có thể gồm phát triển khách hàng hợp pháp, hoàn thành hồ sơ chất lượng, hỗ trợ đồng nghiệp, xây dựng tài liệu/quy trình, đào tạo, cải tiến công nghệ và chủ động ngăn ngừa rủi ro.\n\nCó thể ghi nhận bằng phản hồi, cơ hội đào tạo/phát triển hoặc chính sách khen thưởng được ban hành. Tiêu chí phải minh bạch, có căn cứ, xét cả đóng góp trực tiếp và hỗ trợ. Không tự tạo quyền hưởng thưởng, tỷ lệ chia hoặc cam kết chi trả từ bản dự thảo.",
  },
  {
    title: "Tiếp nhận và xử lý vi phạm nội bộ",
    summary: "Xác minh khách quan, có chứng cứ, đúng thẩm quyền và bảo đảm quyền giải trình.",
    content: "Việc xem xét phải xác định hành vi, căn cứ, chứng cứ, trách nhiệm và quy định liên quan; cho người liên quan cơ hội giải trình; bảo đảm khách quan, bảo mật và đúng thẩm quyền.\n\nQuy trình tham khảo: tiếp nhận thông tin; xác minh; ghi nhận ý kiến; đánh giá căn cứ pháp lý và quy tắc nghề nghiệp; đề xuất phương án; phê duyệt; thông báo kết quả; lưu hồ sơ. Không tự đặt ra phạt tiền, cắt lương hoặc biện pháp trái pháp luật. Không trả đũa người phản ánh thiện chí.",
  },
  {
    title: "Tiếp nhận đề xuất và cải tiến",
    summary: "Tạo kênh để mọi nhân sự đề xuất cải tiến hoạt động và môi trường làm việc.",
    content: "Đề xuất có thể liên quan đến quy trình nghiệp vụ, quản lý hồ sơ, CMS/Legal OS, dịch vụ khách hàng, đào tạo, chi phí hoặc môi trường làm việc. Việc đánh giá xem xét nhu cầu, khả năng thực hiện, hiệu quả dự kiến, chi phí, rủi ro và khả năng áp dụng.\n\nNgười đề xuất nhận trạng thái xử lý hoặc lý do từ chối phù hợp. Thử nghiệm hoặc thay đổi ảnh hưởng hồ sơ, khách hàng, bảo mật, quyền nhân sự hay ngân sách phải được phê duyệt trước; ghi nhận kết quả và điều chỉnh quy trình nếu được thông qua.",
  },
  {
    title: "Quản lý khi nhân sự nghỉ việc",
    summary: "Bàn giao hồ sơ, tài sản, nghĩa vụ và quyền truy cập một cách an toàn.",
    content: "Khi chấm dứt công việc, các bên thực hiện nghĩa vụ theo pháp luật, hợp đồng và quy định áp dụng. Danh mục bàn giao gồm hồ sơ khách hàng/vụ việc, công việc đang làm, tài liệu nghiệp vụ, thiết bị/tài sản, tài khoản/quyền truy cập, khoản tạm ứng/công nợ và nghĩa vụ bảo mật còn tiếp tục.\n\nNgười nhận xác nhận nội dung, trạng thái, thời hạn và rủi ro; quản lý bảo đảm tính liên tục phục vụ khách hàng. Quyền truy cập được rà soát và thu hồi phù hợp thời điểm, thẩm quyền và kế hoạch bàn giao; bảo toàn dữ liệu và nhật ký.",
  },
  {
    title: "Tổ chức và vận hành công ty",
    summary: "Thống nhất định hướng, phân công rõ trách nhiệm và phối hợp liên chức năng.",
    content: "Mô hình vận hành tham khảo gồm quản lý vận hành, khối chuyên môn pháp lý, phát triển khách hàng và khối hỗ trợ. Cơ cấu cụ thể phụ thuộc quy mô thực tế; đây không phải yêu cầu phải thành lập đủ các phòng ban.\n\nTôn trọng tính độc lập chuyên môn của luật sư, đồng thời bảo đảm chuẩn mực dịch vụ, nguồn lực, quản trị hồ sơ và mục tiêu chung. Người quản lý chịu trách nhiệm về chất lượng phân công, phối hợp, phát triển nhân sự, thời hạn hồ sơ, nhận diện rủi ro, công bằng nơi làm việc và việc thực hiện quy chế.",
  },
  {
    title: "Phân quyền và trách nhiệm",
    summary: "Quyền hạn đi cùng trách nhiệm; quyết định quan trọng có kiểm tra và lưu vết.",
    content: "Người được giao quyền sử dụng đúng mục đích, không vượt phạm vi, chịu trách nhiệm về quyết định và báo cáo rủi ro vượt thẩm quyền. Xác định người thực hiện, người kiểm tra và người phê duyệt cho việc tiếp nhận khách hàng, phân công hồ sơ, phát hành văn bản, chi phí, thưởng, cấp quyền và ban hành quy chế.\n\nTách biệt nhiệm vụ phù hợp để hạn chế xung đột lợi ích; không tự đề xuất, tự kiểm tra và tự phê duyệt quyền lợi tài chính của mình. Ma trận vai trò và hạn mức cần được công ty quyết định riêng.",
  },
  {
    title: "Quản lý khách hàng và quan hệ khách hàng",
    summary: "Quản lý quan hệ khách hàng theo hệ thống và bảo đảm tính liên tục dịch vụ.",
    content: "Quy trình tham khảo: tiếp nhận yêu cầu; kiểm tra xung đột lợi ích; xác định nhu cầu/phạm vi; đề xuất phương án; thống nhất hợp đồng/phí; phân công; cập nhật tiến độ; chăm sóc, nghiệm thu và kết thúc dịch vụ.\n\nKhách hàng được phục vụ bởi công ty qua đội ngũ được phân công; hồ sơ và lịch sử liên hệ cần được ghi nhận theo quyền truy cập. Không giữ thông tin ngoài hệ thống hoặc tự ý chuyển giao hồ sơ/khách hàng. Khi người phụ trách vắng mặt hoặc nghỉ việc, phải có kế hoạch bàn giao.",
  },
  {
    title: "Phối hợp giữa các nhóm chuyên môn",
    summary: "Phối hợp theo hồ sơ, xác định đầu mối, phạm vi và trách nhiệm cuối cùng.",
    content: "Hồ sơ có thể cần phối hợp giữa tư vấn, tranh tụng, tuân thủ, trọng tài, đại diện ngoài tố tụng và tài chính. Các nhóm cùng phục vụ mục tiêu chung, không cạnh tranh nội bộ.\n\nVới hồ sơ liên nhóm, xác định người phụ trách chính, phạm vi từng nhóm, đầu ra, mốc thời gian, người kiểm tra và người quyết định theo thẩm quyền. Ghi nhận ý kiến chuyên môn khác nhau và căn cứ lựa chọn phương án. Không dùng bất đồng chuyên môn để gây áp lực, cô lập hoặc hạn chế sự tham gia.",
  },
  {
    title: "Quản lý chất lượng dịch vụ pháp lý",
    summary: "Kiểm soát phạm vi, căn cứ, thời hạn, rủi ro và chất lượng trước khi phát hành.",
    content: "Chất lượng được kiểm soát theo yêu cầu khách hàng, phạm vi hợp đồng, căn cứ pháp lý, quy trình, chứng cứ, rủi ro, thời hạn và khả năng truy vết.\n\nTrước khi phát hành văn bản quan trọng, kiểm tra thông tin các bên, phạm vi yêu cầu, căn cứ và hiệu lực pháp luật, lập luận, tính nhất quán, thời hạn/thủ tục, tài liệu đính kèm và thẩm quyền ký/phát hành. Mức độ kiểm tra phụ thuộc tính chất và rủi ro hồ sơ; sai sót cần được báo cáo và khắc phục.",
  },
  {
    title: "Quản lý thời hạn và công việc trọng yếu",
    summary: "Ghi nhận thời hạn trên hệ thống, phân công người chịu trách nhiệm và cảnh báo sớm.",
    content: "Ghi nhận riêng thời hạn pháp lý/tố tụng, hợp đồng, khách hàng, nội bộ và quản lý. Không dùng trí nhớ, tin nhắn riêng hoặc lịch cá nhân làm nguồn quản lý duy nhất cho hạn pháp lý.\n\nMỗi mốc cần có nguồn xác định, ngày/giờ, người phụ trách, người dự phòng khi phù hợp, trạng thái và tài liệu liên quan. Cảnh báo trước hạn và theo dõi việc quá hạn, nguyên nhân, biện pháp xử lý. Cảnh báo hệ thống không tự chứng minh nhân sự đã nhận hoặc đã xử lý.",
  },
  {
    title: "Quản lý chi phí và sử dụng nguồn lực",
    summary: "Ghi nhận thu chi, công nợ, chứng từ và phê duyệt theo thẩm quyền.",
    content: "Phân loại theo hồ sơ: doanh thu, khoản phải thu, chi phí trực tiếp, chi phí nhân sự/phân bổ, chi phí quản lý, tạm ứng, khoản hoàn trả và thưởng. Không che giấu thu/chi qua tài khoản cá nhân hoặc tự thu tiền ngoài quy trình.\n\nQuy trình tham khảo: đề xuất nhu cầu và dự toán; kiểm tra ngân sách; phê duyệt; thực hiện; nộp chứng từ; kế toán kiểm tra; bổ sung/giải trình nếu cần; quyết toán và lưu hệ thống. Tách kết quả tài chính quản trị, lợi nhuận kế toán và thu nhập chịu thuế. Chính sách thưởng chưa được phê duyệt không tạo nghĩa vụ chi trả.",
  },
  {
    title: "Quản lý tài sản và thiết bị",
    summary: "Theo dõi cấp phát, tình trạng, sửa chữa, thu hồi và bàn giao tài sản.",
    content: "Tài sản có mã quản lý, người nhận, người quản lý, tình trạng, quy tắc sử dụng, lịch sử sửa chữa/thay thế và biên bản bàn giao. Mất hoặc hư hỏng cần báo cáo kịp thời. Tài sản và tài khoản công ty chỉ dùng đúng mục đích; dữ liệu công việc cần được bảo vệ và bàn giao.\n\nCác mốc nâng cấp thiết bị theo thâm niên trong tài liệu tham khảo chỉ là đề xuất phúc lợi, không phải quyền lợi bắt buộc. Cần xác định ngân sách, điều kiện, quyền sở hữu và việc bàn giao trước khi ban hành.",
  },
  {
    title: "Môi trường làm việc công bằng",
    summary: "Ngăn ngừa quấy rối, phân biệt đối xử, lạm quyền và trả đũa người phản ánh.",
    content: "Không chấp nhận phân biệt đối xử trái pháp luật, quấy rối, đe dọa, cô lập có chủ đích, lạm dụng chức vụ, chiếm dụng công sức đồng nghiệp hoặc trả đũa người phản ánh thiện chí.\n\nCó thể phản ánh đến quản lý, nhân sự, người có thẩm quyền độc lập hoặc kênh nội bộ được công bố. Người tiếp nhận bảo mật phù hợp, đánh giá xung đột lợi ích, xử lý khách quan và chỉ chia sẻ thông tin cần thiết. Bảo đảm cơ hội trình bày, không kết luận khi chưa xác minh.",
  },
  {
    title: "Rà soát và cập nhật quy định",
    summary: "Cập nhật chính sách khi pháp luật, hoạt động, công nghệ hoặc rủi ro thay đổi.",
    content: "Rà soát khi có thay đổi pháp luật/quy tắc nghề nghiệp, cơ cấu, quy trình, hệ thống Legal OS, sự cố đáng kể hoặc phản ánh cho thấy quy định không còn phù hợp.\n\nQuy trình tham khảo: đề xuất sửa đổi; đánh giá tác động; rà soát pháp lý và nghiệp vụ; lấy ý kiến bộ phận liên quan; phê duyệt đúng thẩm quyền; ban hành phiên bản mới; thông báo và xác nhận đã đọc; lưu phiên bản cũ. Mọi thay đổi sau phê duyệt phải có lý do, phiên bản, người soạn/kiểm tra/phê duyệt và ngày áp dụng.",
  },
];

initialPolicies.push(...supplementalPolicyDrafts.map((policy, index): CompanyCulturePolicy => ({
  code: `VH-${String(index + 11).padStart(2, "0")}`,
  ...policy,
  content: `TRẠNG THÁI: DỰ THẢO NỘI BỘ – CHƯA CÓ HIỆU LỰC.\n\n${policy.content}`,
  version: "0.1",
  status: "draft",
  owner: "",
  reviewer: "",
  approver: "",
  approvalDate: "",
  effectiveDate: "",
  notes: "Bản dự thảo tham khảo từ tài liệu bổ sung; cần rà soát pháp luật, thẩm quyền và thực tế hoạt động trước khi ban hành.",
})));

const policyAppendices = [
  {
    code: "VH-01",
    title: "Nội quy lao động và sổ tay nhân sự",
    content: "Khung nội quy cần quy định phạm vi áp dụng, quyền và nghĩa vụ, thời giờ làm việc/nghỉ ngơi, chấm công, an toàn, ứng xử, bảo vệ tài sản và dữ liệu, tiếp nhận phản ánh, quy trình xem xét vi phạm và bàn giao khi chấm dứt công việc. Mọi điều khoản phải được đối chiếu Bộ luật Lao động, hợp đồng, nghĩa vụ tham vấn/đăng ký (nếu thuộc trường hợp áp dụng) và thẩm quyền trước khi ban hành; không tự đặt hình thức kỷ luật hoặc khấu trừ trái luật.",
  },
  {
    code: "VH-02",
    title: "Quy chế lương, thưởng và phúc lợi",
    content: "Tách tiền lương theo hợp đồng khỏi khoản thưởng/phúc lợi; quy định tiêu chí, cơ sở tính, điều kiện, kỳ xét, thuế, chứng từ, thẩm quyền và cơ chế giải trình. Trọng số đánh giá, tỷ lệ chia thưởng/hoa hồng và mốc nâng cấp thiết bị trong tài liệu tham khảo chỉ là đề xuất; chưa được phê duyệt thì không tạo cam kết hoặc quyền hưởng. Chính sách phải được rà soát pháp luật lao động, thuế, quy tắc nghề nghiệp và nghĩa vụ công bố/tham vấn liên quan.",
  },
  {
    code: "VH-03",
    title: "Quản trị tài chính và chi phí hồ sơ",
    content: "Ghi nhận doanh thu, khoản phải thu, chi phí trực tiếp/quản lý, tạm ứng, khoản hoàn trả và thưởng bằng chứng từ phù hợp. Tách kết quả tài chính quản trị theo hồ sơ, lợi nhuận kế toán và thu nhập chịu thuế; không suy diễn một khái niệm từ khái niệm khác. Quy trình chi gồm đề xuất, kiểm tra ngân sách, phê duyệt, chi, nộp chứng từ, kiểm tra, quyết toán và lưu vết; người đề xuất không tự phê duyệt lợi ích của mình.",
  },
  {
    code: "VH-05",
    title: "Quy trình quản lý hồ sơ pháp lý",
    content: "Trình tự tham khảo: tiếp nhận và kiểm tra xung đột lợi ích; tạo mã hồ sơ và lưu hợp đồng/tài liệu; phân công người phụ trách, người thực hiện và người kiểm tra; thống nhất phạm vi công việc; ghi nhận thời hạn và cảnh báo; kiểm soát chất lượng trước phát hành; cập nhật trao đổi với khách hàng; quyết toán, bàn giao, lưu trữ và đóng hồ sơ. Tách trạng thái nghiệp vụ khỏi trạng thái thanh toán; không dùng cảnh báo hệ thống làm bằng chứng duy nhất rằng thời hạn đã được tiếp nhận hoặc xử lý.",
  },
  {
    code: "VH-08",
    title: "Khung đánh giá hiệu quả công việc",
    content: "Bộ tiêu chí tham khảo gồm chất lượng/kết quả 35%, tiến độ/hiệu quả nguồn lực 20%, phối hợp/hỗ trợ 20%, phát triển năng lực/cải tiến 15%, đạo đức/bảo mật/tuân thủ 10%. Các trọng số này chỉ là đề xuất thảo luận, chưa phải chính sách được duyệt. Mọi đánh giá cần có mục tiêu thống nhất trước kỳ đánh giá, bằng chứng, phản hồi hai chiều, cơ hội giải trình và xem xét đóng góp tập thể; không dùng điểm số đơn lẻ làm căn cứ tự động cho lương, thưởng, kỷ luật hoặc chấm dứt hợp đồng.",
  },
  {
    code: "VH-30",
    title: "Các bước hoàn thiện và áp dụng quy định",
    content: "Phân biệt ba mốc: hoàn thành bản dự thảo; đủ điều kiện ban hành sau rà soát pháp lý, thực tiễn, thẩm quyền ký và thủ tục cần thiết; hoàn thành tích hợp Legal OS sau khi chức năng, phân quyền và kiểm thử được nghiệm thu. Việc đưa nội dung vào CMS chỉ là bước quản lý bản dự thảo, không chứng minh quy chế đã được rà soát pháp lý, ban hành, triển khai hoặc xác nhận đã đọc.",
  },
];

const appendPolicyAppendices = (items: unknown[]) => items.map(item => {
  if (!item || typeof item !== "object" || Array.isArray(item)) return item;
  const policy = item as Record<string, unknown>;
  const appendix = policyAppendices.find(entry => entry.code === policy.code);
  if (!appendix || typeof policy.content !== "string") return item;
  const marker = `PHỤ LỤC DỰ THẢO: ${appendix.title}`;
  if (policy.content.includes(marker)) return item;
  return { ...policy, content: `${policy.content}\n\n${marker}\n${appendix.content}` };
});

for (const policy of initialPolicies) {
  const updated = appendPolicyAppendices([policy])[0] as CompanyCulturePolicy;
  policy.content = updated.content;
}

const supplementalFormDrafts: Array<Pick<CompanyCultureForm, "title" | "purpose" | "fields">> = [
  { title: "Phiếu phối hợp công việc", purpose: "Phân chia trách nhiệm, đầu ra và thời hạn phối hợp.", fields: ["Mã hồ sơ/công việc", "Nội dung và kết quả cần đạt", "Người phụ trách", "Người thực hiện", "Người kiểm tra", "Nhóm phối hợp", "Thời hạn", "Rủi ro/lưu ý", "Trạng thái", "Tệp đính kèm"] },
  { title: "Biên bản họp và theo dõi kết luận", purpose: "Ghi nhận quyết định, đầu việc, người chịu trách nhiệm và thời hạn.", fields: ["Tên cuộc họp", "Mục tiêu", "Thời gian", "Người chủ trì", "Thành phần", "Nội dung trao đổi", "Kết luận/quyết định", "Đầu việc", "Người phụ trách", "Thời hạn", "Người ghi biên bản"] },
  { title: "Phiếu quản lý tài liệu", purpose: "Theo dõi phiên bản, rà soát, phê duyệt và thay thế tài liệu.", fields: ["Mã tài liệu", "Tên tài liệu", "Loại/phân loại", "Người soạn", "Người kiểm tra", "Người phê duyệt", "Ngày ban hành", "Phiên bản", "Trạng thái", "Tài liệu thay thế", "Lịch sử cập nhật"] },
  { title: "Phiếu đăng ký và báo cáo sự cố AI", purpose: "Đánh giá mục đích sử dụng, dữ liệu, kiểm soát đầu ra và sự cố AI.", fields: ["Công cụ AI", "Mục đích sử dụng", "Loại dữ liệu xử lý", "Đánh giá nhà cung cấp", "Biện pháp ẩn danh", "Người chịu trách nhiệm", "Kết quả kiểm tra đầu ra", "Sự cố phát sinh", "Biện pháp khắc phục", "Người phê duyệt"] },
  { title: "Báo cáo sự cố bảo mật", purpose: "Ghi nhận sự cố, phạm vi ảnh hưởng, ứng phó và biện pháp phòng ngừa.", fields: ["Thời điểm phát hiện", "Người báo cáo", "Loại sự cố", "Hệ thống/tài liệu liên quan", "Dữ liệu có thể bị ảnh hưởng", "Phạm vi ảnh hưởng", "Biện pháp khẩn cấp", "Chứng cứ/nhật ký", "Nguyên nhân", "Khắc phục và phòng ngừa", "Người tiếp nhận"] },
  { title: "Phiếu nghỉ phép và bàn giao công việc", purpose: "Đề nghị vắng mặt và duy trì công việc, thời hạn trong thời gian nghỉ.", fields: ["Người đề nghị", "Thời gian nghỉ/vắng mặt", "Lý do theo quy định", "Công việc đang thực hiện", "Thời hạn quan trọng", "Người tiếp nhận", "Tài liệu/vị trí lưu", "Rủi ro và lưu ý", "Phê duyệt", "Xác nhận bàn giao"] },
  { title: "Phiếu ghi nhận thành tích và đóng góp", purpose: "Ghi nhận kết quả, chất lượng và đóng góp cho công ty.", fields: ["Người/nhóm được ghi nhận", "Hồ sơ/công việc", "Mô tả đóng góp", "Kết quả và bằng chứng", "Vai trò các bên", "Tiêu chí áp dụng", "Hình thức đề xuất", "Người đề xuất", "Người kiểm tra", "Người phê duyệt"] },
  { title: "Biên bản xác minh và xử lý vụ việc nội bộ", purpose: "Ghi nhận căn cứ, chứng cứ, giải trình và quyết định đúng thẩm quyền.", fields: ["Mã vụ việc", "Người tiếp nhận", "Nội dung phản ánh", "Quy định liên quan", "Chứng cứ", "Người liên quan", "Ý kiến giải trình", "Kết quả xác minh", "Xung đột lợi ích", "Đề xuất xử lý", "Người phê duyệt", "Biện pháp bảo mật"] },
  { title: "Phiếu đề xuất cải tiến", purpose: "Đánh giá tính cần thiết, khả thi, hiệu quả, chi phí và rủi ro.", fields: ["Người đề xuất", "Vấn đề hiện tại", "Giải pháp đề xuất", "Phạm vi ảnh hưởng", "Hiệu quả dự kiến", "Chi phí/nguồn lực", "Rủi ro", "Kế hoạch thử nghiệm", "Kết quả đánh giá", "Quyết định"] },
  { title: "Phiếu bàn giao và kết thúc công việc", purpose: "Bàn giao hồ sơ, tài sản, quyền truy cập, công nợ và công việc tồn.", fields: ["Người bàn giao", "Ngày kết thúc", "Hồ sơ khách hàng/vụ việc", "Công việc đang thực hiện", "Thời hạn và rủi ro", "Tài liệu nghiệp vụ", "Thiết bị/tài sản", "Tài khoản/quyền truy cập", "Tạm ứng/công nợ", "Người nhận", "Xác nhận các bên"] },
];

initialForms.push(...supplementalFormDrafts.map((form, index): CompanyCultureForm => ({
  code: `BM-${String(index + 11).padStart(2, "0")}`,
  ...form,
  version: "0.1",
  status: "draft",
  owner: "",
  reviewer: "",
  approver: "",
  approvalDate: "",
  effectiveDate: "",
})));

export const DEFAULT_COMPANY_CULTURE: CompanyCultureData = {
  title: "Văn hóa doanh nghiệp Ánh Dương Law",
  subtitle: "Con người tạo nên giá trị – Văn hóa tạo nên sức mạnh",
  sections: initialSections,
  values: initialValues,
  policies: initialPolicies,
  forms: initialForms,
  updatedAt: "",
  updatedBy: "",
};

function text(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string") throw new Error(`${field} phải là văn bản.`);
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) {
    throw new Error(`${field} không được để trống và tối đa ${maxLength} ký tự.`);
  }
  return normalized;
}

function optionalText(value: unknown, field: string, maxLength: number): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new Error(`${field} phải là văn bản.`);
  const normalized = value.trim();
  if (normalized.length > maxLength) throw new Error(`${field} tối đa ${maxLength} ký tự.`);
  return normalized;
}

function approvalFields(item: Record<string, unknown>, code: string, validateWorkflow: boolean) {
  const status = item.status;
  if (!["draft", "review", "approved", "effective"].includes(String(status))) {
    throw new Error(`Trạng thái ${code} không hợp lệ.`);
  }
  const owner = optionalText(item.owner, `Người phụ trách ${code}`, 120);
  const reviewer = optionalText(item.reviewer, `Người rà soát ${code}`, 120);
  const approver = optionalText(item.approver, `Người phê duyệt ${code}`, 120);
  const approvalDate = optionalText(item.approvalDate, `Ngày phê duyệt ${code}`, 20);
  const effectiveDate = optionalText(item.effectiveDate, `Ngày hiệu lực ${code}`, 20);
  const isValidDate = (value: string) => {
    if (!value) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  };
  if (!isValidDate(approvalDate) || !isValidDate(effectiveDate)) {
    throw new Error(`Ngày phê duyệt hoặc ngày hiệu lực ${code} không đúng định dạng YYYY-MM-DD.`);
  }
  if (approvalDate && effectiveDate && effectiveDate < approvalDate) {
    throw new Error(`Ngày hiệu lực ${code} không thể trước ngày phê duyệt.`);
  }
  if (validateWorkflow && status !== "draft" && !owner) {
    throw new Error(`${code} cần người phụ trách trước khi rời trạng thái dự thảo.`);
  }
  if (validateWorkflow && status !== "draft" && !reviewer) {
    throw new Error(`${code} cần có người rà soát trước khi chuyển chờ rà soát hoặc được thông qua.`);
  }
  if (validateWorkflow && status !== "effective" && effectiveDate) {
    throw new Error(`${code} chỉ được có ngày hiệu lực khi đang ở trạng thái đang có hiệu lực.`);
  }
  if (validateWorkflow && (status === "approved" || status === "effective") && (!approver || !approvalDate)) {
    throw new Error(`${code} cần người phê duyệt và ngày phê duyệt trước khi thông qua.`);
  }
  if (validateWorkflow && status === "effective" && !effectiveDate) {
    throw new Error(`${code} cần ngày hiệu lực trước khi chuyển trạng thái đang có hiệu lực.`);
  }
  return {
    status: status as CulturePolicyStatus,
    owner,
    reviewer,
    approver,
    approvalDate,
    effectiveDate,
  };
}

export function normalizeCompanyCulture(
  input: unknown,
  options: { validateWorkflow?: boolean } = {},
): CompanyCultureData {
  const validateWorkflow = options.validateWorkflow !== false;
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Dữ liệu văn hóa doanh nghiệp không hợp lệ.");
  }
  const source = input as Record<string, unknown>;
  if (!Array.isArray(source.sections) || source.sections.length < 1 || source.sections.length > 30) {
    throw new Error("Danh sách nội dung công khai phải có từ 1 đến 30 mục.");
  }
  if (!Array.isArray(source.values) || source.values.length < 1 || source.values.length > 12) {
    throw new Error("Danh sách giá trị cốt lõi phải có từ 1 đến 12 mục.");
  }
  if (!Array.isArray(source.policies) || source.policies.length < 10 || source.policies.length > 30) {
    throw new Error("Danh mục quy chế nội bộ phải có từ 10 đến 30 mã VH-01 đến VH-30.");
  }
  const rawForms = source.forms === undefined ? initialForms : source.forms;
  if (!Array.isArray(rawForms) || rawForms.length < 10 || rawForms.length > 20) {
    throw new Error("Bộ biểu mẫu nội bộ phải có từ 10 đến 20 mã BM-01 đến BM-20.");
  }
  const rawPolicies = [...appendPolicyAppendices(source.policies), ...initialPolicies.slice(source.policies.length)];
  const completeForms = [...rawForms, ...initialForms.slice(rawForms.length)];

  const sections = source.sections.map((raw, index): CompanyCultureSection => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error(`Mục văn hóa ${index + 1} không hợp lệ.`);
    }
    const item = raw as Record<string, unknown>;
    const id = text(item.id, `Mã mục ${index + 1}`, 60);
    const slug = text(item.slug, `Đường dẫn mục ${index + 1}`, 100);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new Error(`Đường dẫn "${slug}" chỉ được dùng chữ thường không dấu, số và dấu gạch ngang.`);
    }
    if (typeof item.published !== "boolean") throw new Error(`Trạng thái xuất bản của "${id}" không hợp lệ.`);
    const order = Number(item.order);
    if (!Number.isInteger(order) || order < 1 || order > 999) throw new Error(`Thứ tự của "${id}" không hợp lệ.`);
    return {
      id,
      slug,
      title: text(item.title, `Tiêu đề mục ${index + 1}`, 120),
      summary: text(item.summary, `Mô tả mục ${index + 1}`, 500),
      content: text(item.content, `Nội dung mục ${index + 1}`, 20000),
      highlight: optionalText(item.highlight, `Thông điệp mục ${index + 1}`, 500),
      published: item.published,
      order,
    };
  });
  const sectionIds = sections.map(item => item.id);
  const sectionSlugs = sections.map(item => item.slug);
  if (new Set(sectionIds).size !== sectionIds.length || new Set(sectionSlugs).size !== sectionSlugs.length) {
    throw new Error("Mã mục và đường dẫn văn hóa phải là duy nhất.");
  }

  const values = source.values.map((raw, index): CompanyCultureValue => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error(`Giá trị cốt lõi ${index + 1} không hợp lệ.`);
    }
    const item = raw as Record<string, unknown>;
    return {
      id: text(item.id, `Mã giá trị ${index + 1}`, 60),
      title: text(item.title, `Tên giá trị ${index + 1}`, 120),
      description: text(item.description, `Mô tả giá trị ${index + 1}`, 1000),
    };
  });
  if (new Set(values.map(item => item.id)).size !== values.length) {
    throw new Error("Mã giá trị cốt lõi phải là duy nhất.");
  }

  const policies = rawPolicies.map((raw, index): CompanyCulturePolicy => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error(`Quy chế ${index + 1} không hợp lệ.`);
    }
    const item = raw as Record<string, unknown>;
    const expectedCode = `VH-${String(index + 1).padStart(2, "0")}`;
    if (item.code !== expectedCode) throw new Error(`Danh mục quy chế phải đủ và đúng thứ tự ${expectedCode}.`);
    return {
      code: expectedCode,
      title: text(item.title, `Tên ${expectedCode}`, 160),
      summary: text(item.summary, `Mô tả ${expectedCode}`, 500),
      content: optionalText(item.content, `Nội dung ${expectedCode}`, 30000),
      ...approvalFields(item, expectedCode, validateWorkflow),
      version: text(item.version, `Phiên bản ${expectedCode}`, 30),
      notes: optionalText(item.notes, `Ghi chú ${expectedCode}`, 2000),
    };
  });

  const forms = completeForms.map((raw, index): CompanyCultureForm => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error(`Biểu mẫu ${index + 1} không hợp lệ.`);
    }
    const item = raw as Record<string, unknown>;
    const expectedCode = `BM-${String(index + 1).padStart(2, "0")}`;
    if (item.code !== expectedCode) throw new Error(`Bộ biểu mẫu phải đủ và đúng thứ tự ${expectedCode}.`);
    if (!Array.isArray(item.fields) || item.fields.length < 1 || item.fields.length > 20) {
      throw new Error(`Biểu mẫu ${expectedCode} phải có từ 1 đến 20 trường.`);
    }
    return {
      code: expectedCode,
      title: text(item.title, `Tên ${expectedCode}`, 160),
      purpose: text(item.purpose, `Mục đích ${expectedCode}`, 500),
      fields: item.fields.map((field, fieldIndex) => text(field, `Trường ${fieldIndex + 1} của ${expectedCode}`, 160)),
      ...approvalFields(item, expectedCode, validateWorkflow),
      version: text(item.version, `Phiên bản ${expectedCode}`, 30),
    };
  });

  return {
    title: text(source.title, "Tiêu đề bộ văn hóa", 160),
    subtitle: text(source.subtitle, "Thông điệp bộ văn hóa", 300),
    sections: sections.sort((left, right) => left.order - right.order),
    values,
    policies,
    forms,
    updatedAt: optionalText(source.updatedAt, "Thời điểm cập nhật", 40),
    updatedBy: optionalText(source.updatedBy, "Người cập nhật", 120),
  };
}

export function validateCompanyCultureWorkflow(previous: CompanyCultureData, next: CompanyCultureData): void {
  const statusOrder: CulturePolicyStatus[] = ["draft", "review", "approved", "effective"];
  const validateItems = <T extends {
    code: string;
    version: string;
    status: CulturePolicyStatus;
    approver: string;
    approvalDate: string;
    effectiveDate: string;
  }>(
    category: string,
    oldItems: T[],
    newItems: T[],
    contentFields: (keyof T)[],
  ) => {
    const oldByCode = new Map(oldItems.map(item => [item.code, item]));
    newItems.forEach(item => {
      const oldItem = oldByCode.get(item.code);
      if (!oldItem) return;
      const oldPosition = statusOrder.indexOf(oldItem.status);
      const newPosition = statusOrder.indexOf(item.status);
      if (newPosition > oldPosition + 1) {
        throw new Error(`${category} ${item.code} phải chuyển lần lượt qua từng bước rà soát và phê duyệt.`);
      }
      if ((item.status === "draft" || item.status === "review")
        && (item.approver || item.approvalDate || item.effectiveDate)) {
        throw new Error(`${category} ${item.code} cần xóa metadata phê duyệt và ngày hiệu lực khi quay lại dự thảo hoặc rà soát.`);
      }
      const contentChanged = contentFields.some(field => JSON.stringify(oldItem[field]) !== JSON.stringify(item[field]));
      if (contentChanged && ["approved", "effective"].includes(oldItem.status) && item.status !== "review") {
        throw new Error(`${category} ${item.code} đã được thông qua; thay đổi nội dung phải chuyển lại trạng thái rà soát.`);
      }
      if (contentChanged && ["approved", "effective"].includes(oldItem.status)
        && item.status === "review" && item.version === oldItem.version) {
        throw new Error(`${category} ${item.code} có nội dung mới; cần tăng phiên bản trước khi gửi rà soát.`);
      }
    });
  };

  validateItems("Quy chế", previous.policies, next.policies, [
    "title", "summary", "content",
  ]);
  validateItems("Biểu mẫu", previous.forms, next.forms, [
    "title", "purpose", "fields",
  ]);
}

export function toPublicCompanyCulture(culture: CompanyCultureData): PublicCompanyCulture {
  return {
    title: culture.title,
    subtitle: culture.subtitle,
    sections: culture.sections.filter(section => section.published).sort((left, right) => left.order - right.order),
    values: culture.values,
  };
}
