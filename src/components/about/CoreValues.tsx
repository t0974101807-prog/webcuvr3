import { Heart } from 'lucide-react';

export default function CoreValues() {
  return (
    <div className="rounded-[32px] border border-[#ece0cf] bg-[linear-gradient(180deg,rgba(255,255,255,0.94),rgba(249,245,239,0.96))] p-6 sm:p-8 lg:p-10 shadow-[0_24px_64px_-40px_rgba(15,47,61,0.18)]">
      <h4 className="flex items-center gap-3 text-2xl sm:text-3xl font-serif font-bold text-[var(--color-primary)] mb-4">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f5e9d3] text-[var(--color-accent)] shadow-inner">
          <Heart className="h-5 w-5" />
        </span>
        Giá trị cốt lõi
      </h4>

      <p className="text-slate-600 italic mb-8 text-base leading-relaxed">
        Để thực hiện tầm nhìn và sứ mệnh đó, Ánh Dương Law vận hành dựa trên 4 trụ cột giá trị vững chắc.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="group bg-white/90 p-6 rounded-[24px] border border-[#efe5d7] hover:border-[#c2a278]/50 hover:shadow-[0_24px_50px_-35px_rgba(15,47,61,0.25)] transition-all duration-300">
          <div className="mb-4 flex items-center justify-between">
            <h5 className="text-2xl font-serif font-bold text-[var(--color-primary)]">TRÍ</h5>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--color-accent)]">Intellectual Capital</span>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Lấy tư duy sắc bén và kiến thức chuyên môn sâu rộng làm công cụ sắc bén nhất để thực thi công lý.
          </p>
        </div>

        <div className="group bg-white/90 p-6 rounded-[24px] border border-[#efe5d7] hover:border-[#c2a278]/50 hover:shadow-[0_24px_50px_-35px_rgba(15,47,61,0.25)] transition-all duration-300">
          <div className="mb-4 flex items-center justify-between">
            <h5 className="text-2xl font-serif font-bold text-[var(--color-primary)]">TÍN</h5>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--color-accent)]">Integrity</span>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Sự minh bạch và trung thực là nền tảng của mọi mối quan hệ. Chúng tôi coi chữ tín là tài sản lớn nhất của thương hiệu.
          </p>
        </div>

        <div className="group bg-white/90 p-6 rounded-[24px] border border-[#efe5d7] hover:border-[#c2a278]/50 hover:shadow-[0_24px_50px_-35px_rgba(15,47,61,0.25)] transition-all duration-300">
          <div className="mb-4 flex items-center justify-between">
            <h5 className="text-2xl font-serif font-bold text-[var(--color-primary)]">TÂM</h5>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--color-accent)]">Dedication</span>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Đặt lợi ích hợp pháp của khách hàng lên hàng đầu. Mọi vụ việc không chỉ là hồ sơ, mà là sự tin tưởng và kỳ vọng được đồng hành.
          </p>
        </div>

        <div className="group bg-white/90 p-6 rounded-[24px] border border-[#efe5d7] hover:border-[#c2a278]/50 hover:shadow-[0_24px_50px_-35px_rgba(15,47,61,0.25)] transition-all duration-300">
          <div className="mb-4 flex items-center justify-between">
            <h5 className="text-2xl font-serif font-bold text-[var(--color-primary)]">TỐI ƯU</h5>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--color-accent)]">Efficiency</span>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Không chỉ đưa ra lời khuyên đúng luật, chúng tôi đưa ra giải pháp thực tiễn nhất, tối ưu thời gian và nguồn lực cho khách hàng.
          </p>
        </div>
      </div>
    </div>
  );
}
