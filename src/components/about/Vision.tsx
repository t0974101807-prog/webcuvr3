import { Target } from 'lucide-react';

export default function Vision() {
  return (
    <div className="prose prose-lg text-gray-600 dark:text-slate-300">
      <h4 className="flex items-center gap-3 text-2xl font-serif font-bold text-[var(--color-primary)] dark:text-[#F2D27A] mb-4">
        <Target className="text-[var(--color-accent)] dark:text-[#F2D27A]" />
        1. Tầm nhìn (Vision)
      </h4>
      <p className="font-medium text-[var(--color-text-dark)] dark:text-slate-100 mb-2">
        "Trở thành định chế pháp lý biểu tượng cho sự Tin cậy và Sáng tạo."
      </p>
      <p className="leading-relaxed font-light text-base dark:text-slate-300">
        Ánh Dương Law định hướng xác lập vị thế là một trong những tổ chức hành nghề Luật sư hàng đầu tại Việt Nam, 
        tiên phong trong việc kết hợp giữa <strong className="text-[var(--color-primary)] dark:text-[#F2D27A]">nền tảng pháp lý vững chắc và tư duy giải pháp hiện đại</strong>.   
        Chúng tôi không chỉ giải quyết các vấn đề hiện hữu mà còn đón đầu các xu hướng biến động của thị trường, 
        trở thành đối tác chiến lược không thể thiếu trong lộ trình phát triển bền vững của khách hàng.
      </p>
    </div>
  );
}
