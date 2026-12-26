export interface PayrollResource {
  name: string;
  url: string;
  typeVi: string;
  typeEn: string;
  noteVi: string;
  noteEn: string;
}

export const payrollResources: PayrollResource[] = [
  {
    name: "awesome-selfhosted",
    url: "https://github.com/awesome-selfhosted/awesome-selfhosted",
    typeVi: "Danh mục phần mềm tự host",
    typeEn: "Self-hosted software catalog",
    noteVi: "Danh sách tổng quát các ứng dụng self-hosted; không phải API bảng lương.",
    noteEn: "A broad self-hosted software catalog, not a payroll API.",
  },
  {
    name: "employee-payslip-generator",
    url: "https://github.com/paalamugan/employee-payslip-generator",
    typeVi: "Node.js · Express",
    typeEn: "Node.js · Express",
    noteVi: "Tham khảo luồng tạo PDF/gửi email; không dùng làm công thức thuế Việt Nam. Kiểm tra giấy phép trước khi tái sử dụng mã.",
    noteEn: "A PDF/email workflow reference; do not use for Vietnamese tax rules. Check its license before reusing code.",
  },
  {
    name: "Employee-Payroll-System",
    url: "https://github.com/ChintanAPatadiya/Employee-Payroll-System",
    typeVi: "Python · Tkinter",
    typeEn: "Python · Tkinter",
    noteVi: "Ứng dụng desktop mẫu; đánh giá giấy phép và mức độ phù hợp trước khi triển khai.",
    noteEn: "A sample desktop app; verify its license and suitability before production use.",
  },
  {
    name: "thue-2026",
    url: "https://github.com/googlesky/thue-2026",
    typeVi: "Gross–Net · Thuế TNCN",
    typeEn: "Gross–Net · Personal income tax",
    noteVi: "Nguồn tham khảo cộng đồng về thuế Việt Nam; không phải nguồn pháp lý chính thức, cần đối chiếu văn bản hiện hành.",
    noteEn: "A community reference for Vietnamese tax; not an official legal source, so verify current regulations.",
  },
  {
    name: "Odoo HR / Payroll student project",
    url: "https://github.com/Trung-190104/TTCNTT7_Hrthongquanl-ynhansu_chamcong_tienluong",
    typeVi: "Odoo · Quản lý nhân sự",
    typeEn: "Odoo · HR management",
    noteVi: "Đồ án tham khảo chấm công và tiền lương; kiểm tra phiên bản và giấy phép.",
    noteEn: "A student project reference for attendance and payroll; check its version and license.",
  },
  {
    name: "PhanMemQuanLyTienLuong",
    url: "https://github.com/QLTL123456/PhanMemQuanLyTienLuong",
    typeVi: "Phần mềm quản lý lương",
    typeEn: "Payroll management software",
    noteVi: "Kho mã tiếng Việt để tham khảo; xác minh giấy phép trước khi sử dụng hoặc sao chép.",
    noteEn: "A Vietnamese payroll project for reference; verify its license before use or copying.",
  },
  {
    name: "Payroll",
    url: "https://github.com/mademoixcel/Payroll",
    typeVi: "Microsoft Excel",
    typeEn: "Microsoft Excel",
    noteVi: "Mẫu bảng lương Excel; kiểm tra công thức và phạm vi áp dụng trước khi dùng.",
    noteEn: "An Excel payroll example; verify formulas and applicability before use.",
  },
  {
    name: "download-payslip-pdf topic",
    url: "https://github.com/topics/download-payslip-pdf",
    typeVi: "GitHub Topics",
    typeEn: "GitHub Topics",
    noteVi: "Trang tìm kiếm cộng đồng; chất lượng và giấy phép khác nhau theo từng repository.",
    noteEn: "A community discovery page; quality and licensing vary by repository.",
  },
];
