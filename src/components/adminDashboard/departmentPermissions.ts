export const PERMISSION_KEYS = [
  { key: 'litigation', label: 'Hồ sơ Tranh tụng', desc: 'Xem & quản trị hồ sơ vụ án tranh tụng, tố tụng' },
  { key: 'advisory', label: 'Tư vấn Pháp luật', desc: 'Xem & quản trị hồ sơ tư vấn pháp luật, hợp đồng' },
  { key: 'external_rep', label: 'Đại diện Ngoài tố tụng', desc: 'Xem & quản trị hồ sơ đại diện đàm phán, thương lượng' },
  { key: 'in_house', label: 'Pháp chế & Nội bộ', desc: 'Xem & quản trị hồ sơ tư vấn pháp chế doanh nghiệp' },
  { key: 'arbitration', label: 'Trọng tài / Hòa giải', desc: 'Xem & giải quyết các tranh chấp trọng tài, hòa giải' },
  { key: 'reports_finance', label: 'Báo cáo & Tài chính', desc: 'Xem thống kê doanh thu, báo cáo thu chi, bảng lương' },
  { key: 'expense_approvals', label: 'Phê duyệt Chi tiêu', desc: 'Duyệt các khoản chi tiêu tài chính, tạm ứng, thanh toán' },
  { key: 'user_management', label: 'Quản trị Người dùng', desc: 'Thêm, sửa, xóa tài khoản nhân sự và phân quyền' },
  { key: 'hr_recruitment', label: 'Nhân sự & Tuyển dụng', desc: 'Xem thông tin CPD, chấm công, tuyển dụng, đào tạo' },
  { key: 'news_editor', label: 'Quản lý Tin tức', desc: 'Đăng tải tin tức, sự kiện, chỉnh sửa nội dung website' },
];

export const DEFAULT_DEPARTMENT_PERMISSIONS = {
  ban_giam_doc: {
    label: 'Ban Giám đốc',
    permissions: {
      litigation: true,
      advisory: true,
      external_rep: true,
      in_house: true,
      arbitration: true,
      reports_finance: true,
      expense_approvals: true,
      user_management: true,
      hr_recruitment: true,
      news_editor: true,
    }
  },
  phong_van_hanh: {
    label: 'Phòng Vận hành',
    permissions: {
      litigation: false,
      advisory: false,
      external_rep: false,
      in_house: false,
      arbitration: false,
      reports_finance: true,
      expense_approvals: false,
      user_management: false,
      hr_recruitment: true,
      news_editor: true,
    }
  },
  hanh_chinh_nhan_su: {
    label: 'Hành chính – Nhân sự',
    permissions: {
      litigation: false,
      advisory: false,
      external_rep: false,
      in_house: false,
      arbitration: false,
      reports_finance: false,
      expense_approvals: false,
      user_management: false,
      hr_recruitment: true,
      news_editor: false,
    }
  },
  ke_toan_tai_chinh: {
    label: 'Kế toán – Tài chính',
    permissions: {
      litigation: false,
      advisory: false,
      external_rep: false,
      in_house: false,
      arbitration: false,
      reports_finance: true,
      expense_approvals: true,
      user_management: false,
      hr_recruitment: false,
      news_editor: false,
    }
  },
  phong_nghiep_vu: {
    label: 'Phòng Nghiệp vụ',
    permissions: {
      litigation: true,
      advisory: true,
      external_rep: true,
      in_house: true,
      arbitration: true,
      reports_finance: false,
      expense_approvals: false,
      user_management: false,
      hr_recruitment: false,
      news_editor: false,
    }
  },
  kinh_doanh_cskh: {
    label: 'Kinh doanh – CSKH',
    permissions: {
      litigation: false,
      advisory: false,
      external_rep: false,
      in_house: false,
      arbitration: false,
      reports_finance: false,
      expense_approvals: false,
      user_management: false,
      hr_recruitment: false,
      news_editor: false,
    }
  },
  cong_nghe_thong_tin: {
    label: 'Công nghệ thông tin (IT)',
    permissions: {
      litigation: false,
      advisory: false,
      external_rep: false,
      in_house: false,
      arbitration: false,
      reports_finance: true,
      expense_approvals: false,
      user_management: true,
      hr_recruitment: false,
      news_editor: true,
    }
  }
};