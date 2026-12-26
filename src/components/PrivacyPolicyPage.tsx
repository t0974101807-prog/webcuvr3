import React from 'react';
import { ArrowLeft, Camera, Database, Mail, ShieldCheck, Trash2 } from 'lucide-react';

export default function PrivacyPolicyPage({ onBack }: { onBack: () => void }) {
  return (
    <div className="min-h-[70vh] px-4 py-10 sm:px-6 lg:px-8">
      <article className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 text-slate-700 shadow-sm dark:border-slate-800 dark:bg-[#151A20] dark:text-slate-300 sm:p-10">
        <button type="button" onClick={onBack} className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-primary)] hover:underline dark:text-[#F2D27A]">
          <ArrowLeft size={16} /> Quay lại trang chủ
        </button>
        <header className="border-b border-slate-200 pb-6 dark:border-slate-800">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#e7f2f1] text-[var(--color-primary)] dark:bg-[#1D242B] dark:text-[#F2D27A]">
            <ShieldCheck size={24} />
          </div>
          <h1 className="font-serif text-3xl font-bold text-slate-900 dark:text-white">Chính sách bảo mật</h1>
          <p className="mt-2 text-sm text-slate-500">Áp dụng cho ứng dụng Ánh Dương Law và các dịch vụ liên quan.</p>
        </header>

        <div className="mt-8 space-y-8 text-sm leading-7">
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white"><Database size={18} /> Dữ liệu chúng tôi xử lý</h2>
            <p>Chúng tôi xử lý tên, tên đăng nhập, số điện thoại, email, thông tin hồ sơ công việc, hồ sơ vụ việc, tài liệu do người dùng tải lên, lịch hẹn, nhật ký thao tác và dữ liệu thiết bị cần thiết để bảo vệ phiên đăng nhập.</p>
          </section>
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white"><ShieldCheck size={18} /> Mục đích sử dụng</h2>
            <p>Dữ liệu được sử dụng để xác thực tài khoản, cung cấp dịch vụ pháp lý, đồng bộ công việc, bảo mật, hỗ trợ khách hàng và cải thiện độ ổn định của hệ thống. Chúng tôi không bán dữ liệu cá nhân.</p>
          </section>
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white"><Camera size={18} /> Camera, microphone và AI</h2>
            <p>Camera chỉ dùng khi người dùng quét tài liệu hoặc thực hiện cuộc gọi video. Microphone chỉ dùng trong cuộc gọi. Nội dung gửi cho AI phải được người dùng chủ động đồng ý trước lần đầu sử dụng; nhà cung cấp AI và loại dữ liệu gửi đi được hiển thị rõ trong hộp thoại đồng ý.</p>
          </section>
          <section>
            <h2 className="mb-3 text-lg font-bold text-slate-900 dark:text-white">Quyền, lưu trữ và cung cấp cho bên thứ ba</h2>
            <p>Dữ liệu chỉ được chia sẻ khi cần vận hành dịch vụ, theo yêu cầu pháp luật hoặc với nhà cung cấp hạ tầng đã được cấu hình. Người dùng có thể yêu cầu sửa dữ liệu, giới hạn truy cập hoặc xóa tài khoản trong mục hồ sơ cá nhân.</p>
          </section>
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white"><Trash2 size={18} /> Xóa tài khoản và dữ liệu</h2>
            <p>Người dùng có thể chọn “Xóa tài khoản” trong hồ sơ cá nhân. Sau xác nhận, hệ thống thu hồi phiên, khóa tài khoản và xóa dữ liệu cá nhân khả dụng theo quy trình của tổ chức. Một số bản ghi bắt buộc lưu giữ vì nghĩa vụ pháp lý có thể được giữ ẩn danh hoặc giới hạn truy cập theo thời hạn quy định.</p>
          </section>
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white"><Mail size={18} /> Liên hệ</h2>
            <p>Mọi yêu cầu về quyền riêng tư hoặc xóa dữ liệu: <a className="font-semibold text-[var(--color-primary)] underline dark:text-[#F2D27A]" href="mailto:privacy@anhduonglaw.vn">privacy@anhduonglaw.vn</a>.</p>
          </section>
        </div>
      </article>
    </div>
  );
}
