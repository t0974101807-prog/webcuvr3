export const ROLE_NAMES: Record<string, string> = {
  admin: 'Quản trị viên',
  director: 'Giám đốc',
  deputyDirector: 'Phó giám đốc',
  deputy_director: 'Phó giám đốc',
  head_of_department: 'Trưởng phòng',
  manager: 'Quản lý',
  manage: 'Quản lý',
  prosecutor: 'Kiểm soát chất lượng',
  controller: 'Kiểm soát viên',
  lawyer: 'Luật sư',
  specialist: 'Chuyên viên pháp lý',
  legal_associate: 'Trợ lý pháp lý',
  accountant: 'Kế toán',
  hr_admin: 'Hành chính nhân sự',
  editor: 'Biên tập viên',
  trainee_lawyer: 'Luật sư Tập sự',
  legal_intern: 'Thực tập sinh',
  uploader: 'IT - Quản trị hồ sơ',
  user: 'Người dùng',
  client: 'Khách hàng',
};

export const PRACTICE_AREAS = [
  {
    key: 'ban_giam_doc',
    label: 'Ban Giám đốc',
    department: 'Ban Giám đốc',
    desc: 'Chỉ đạo, điều hành tổng thể toàn bộ hoạt động Hãng luật, chiến lược phát triển và quyết định điều hành.'
  },
  {
    key: 'phong_van_hanh',
    label: 'Phòng Vận hành',
    department: 'Phòng Vận hành',
    desc: 'Điều phối quy trình vận hành, giám sát SLA, quy định hoạt động và hạ tầng cơ sở vật chất.'
  },
  {
    key: 'hanh_chinh_nhan_su',
    label: 'Hành chính – Nhân sự',
    department: 'Hành chính – Nhân sự',
    desc: 'Quản lý nhân sự, tuyển dụng, chấm công, đào tạo CPD, chế độ chính sách và thủ tục hành chính.'
  },
  {
    key: 'ke_toan_tai_chinh',
    label: 'Kế toán – Tài chính',
    department: 'Kế toán – Tài chính',
    desc: 'Quản lý thu chi, ngân sách, hóa đơn, bảng lương, báo cáo tài chính và phê duyệt chi tiêu tài chính.'
  },
  {
    key: 'phong_nghiep_vu',
    label: 'Phòng Nghiệp vụ (Khối Chuyên môn)',
    department: 'Phòng Nghiệp vụ',
    desc: 'Khối chuyên môn luật: Tranh tụng, Tư vấn, Đại diện ngoài tố tụng, Pháp chế nội bộ, Trọng tài/Hòa giải.'
  },
  {
    key: 'tranh_tung',
    label: 'Phòng Nghiệp vụ - Tranh tụng',
    department: 'Phòng Nghiệp vụ',
    desc: 'Tham gia bảo vệ, bào chữa tại Tòa án, Trọng tài; Đại diện khách hàng trong các vụ án dân sự, hình sự, hành chính, kinh doanh thương mại, lao động…'
  },
  {
    key: 'tu_van',
    label: 'Phòng Nghiệp vụ - Tư vấn Pháp luật',
    department: 'Phòng Nghiệp vụ',
    desc: 'Tư vấn pháp luật cho cá nhân, doanh nghiệp; Soạn thảo hợp đồng, ý kiến pháp lý, xử lý rủi ro, tuân thủ pháp luật'
  },
  {
    key: 'dai_dien_ngoai_to_tung',
    label: 'Phòng Nghiệp vụ - Đại diện ngoài tố tụng',
    department: 'Phòng Nghiệp vụ',
    desc: 'Đại diện khách hàng làm việc với cơ quan nhà nước, đối tác, ngân hàng, cơ quan thuế... Đàm phán, thương lượng, hòa giải.'
  },
  {
    key: 'noi_bo',
    label: 'Phòng Nghiệp vụ - Pháp chế & Nội bộ',
    department: 'Phòng Nghiệp vụ',
    desc: 'Không tham gia phiên tòa với tư cách luật sư tranh tụng; Làm việc cho doanh nghiệp, tập đoàn; Phụ trách pháp chế, quản trị rủi ro, tuân thủ, hợp đồng.'
  },
  {
    key: 'trong_tai_hoa_giai',
    label: 'Phòng Nghiệp vụ - Trọng tài / Hòa giải',
    department: 'Phòng Nghiệp vụ',
    desc: 'Tham gia giải quyết tranh chấp bằng trọng tài hoặc hòa giải; Đại diện cho khách hàng hoặc kiêm trọng tài viên, hòa giải viên.'
  },
  {
    key: 'kinh_doanh_cskh',
    label: 'Kinh doanh – Chăm sóc khách hàng',
    department: 'Kinh doanh – Chăm sóc khách hàng',
    desc: 'Phát triển thị trường, tiếp nhận thông tin yêu cầu dịch vụ pháp lý, tư vấn ban đầu và chăm sóc khách hàng.'
  },
  {
    key: 'cong_nghe_thong_tin',
    label: 'Công nghệ thông tin (IT)',
    department: 'Công nghệ thông tin (IT)',
    desc: 'Quản trị hạ tầng mạng, bảo mật WAF, hỗ trợ kỹ thuật, vận hành hệ thống phần mềm ERP & AI Studio.'
  }
];

export function getFilteredPracticeAreas(role: string, title: string = '') {
  const roleLower = (role || '').toLowerCase();
  const titleLower = (title || '').toLowerCase();

  if (['admin', 'director', 'deputydirector', 'deputy_director', 'head_of_department', 'manager', 'manage'].includes(roleLower) ||
      titleLower.includes('giám đốc') || titleLower.includes('trưởng phòng') || titleLower.includes('quản lý')) {
    return PRACTICE_AREAS;
  }

  if (roleLower === 'hr' || titleLower.includes('nhân sự') || titleLower.includes('hành chính')) {
    return PRACTICE_AREAS.filter(area => area.key === 'hanh_chinh_nhan_su');
  }

  if (roleLower === 'accountant' || titleLower.includes('kế toán') || titleLower.includes('tài chính')) {
    return PRACTICE_AREAS.filter(area => area.key === 'ke_toan_tai_chinh');
  }

  if (roleLower === 'it' || roleLower === 'uploader' || roleLower === 'it_admin' || titleLower.includes('it') || titleLower.includes('công nghệ') || titleLower.includes('kỹ thuật') || titleLower.includes('quản trị hồ sơ')) {
    return PRACTICE_AREAS.filter(area => area.key === 'cong_nghe_thong_tin');
  }

  if (roleLower === 'consultant' || titleLower.includes('tư vấn') || titleLower.includes('kinh doanh') || titleLower.includes('cskh')) {
    return PRACTICE_AREAS.filter(area => area.key === 'kinh_doanh_cskh');
  }

  if (roleLower === 'editor' || titleLower.includes('biên tập') || titleLower.includes('báo chí') || titleLower.includes('truyền thông')) {
    return PRACTICE_AREAS.filter(area => area.key === 'phong_van_hanh');
  }

  if (
    ['lawyer', 'trainee_lawyer', 'traineelawyer', 'legal_intern', 'intern', 'prosecutor', 'controller', 'specialist', 'legal_associate'].includes(roleLower) ||
    titleLower.includes('luật sư') ||
    titleLower.includes('chuyên viên') ||
    titleLower.includes('trợ lý') ||
    titleLower.includes('thực tập') ||
    titleLower.includes('kiểm soát') ||
    titleLower.includes('pháp lý')
  ) {
    return PRACTICE_AREAS.filter(area =>
      ['phong_nghiep_vu', 'tranh_tung', 'tu_van', 'dai_dien_ngoai_to_tung', 'noi_bo', 'trong_tai_hoa_giai'].includes(area.key)
    );
  }

  return PRACTICE_AREAS.filter(area => area.key !== 'ban_giam_doc');
}