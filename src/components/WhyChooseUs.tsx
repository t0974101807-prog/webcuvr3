import { motion } from 'motion/react';
import { Heart, Shield, TrendingUp, Briefcase, CheckCircle2 } from 'lucide-react';

export default function WhyChooseUs() {
  const reasons = [
    {
      icon: Briefcase,
      title: 'Đội ngũ Luật sư giỏi',
      description: 'Đội ngũ luật sư giàu kinh nghiệm, chuyên môn cao, từng giải quyết thành công nhiều vụ việc phức tạp.'
    },
    {
      icon: TrendingUp,
      title: 'Chi phí hợp lý',
      description: 'Cam kết chi phí minh bạch, cạnh tranh và phù hợp với chất lượng dịch vụ cung cấp.'
    },
    {
      icon: Heart,
      title: 'Tận tâm',
      description: 'Luôn đặt lợi ích của khách hàng lên hàng đầu, lắng nghe và đồng hành cùng khách hàng trong mọi giai đoạn.'
    },
    {
      icon: Shield,
      title: 'Bảo mật',
      description: 'Cam kết bảo mật tuyệt đối thông tin khách hàng và vụ việc theo quy định của pháp luật và đạo đức nghề nghiệp.'
    }
  ];

  return (
    <section id="why-choose-us" className="relative py-16 md:py-24 bg-[linear-gradient(180deg,#f7f3ed_0%,#f4efe8_100%)] dark:bg-[linear-gradient(180deg,#121824_0%,#0A0E17_100%)] dark:text-slate-100 transition-colors duration-300">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(194,162,120,0.08),transparent_28%)]"></div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-16 max-w-3xl text-center">
          <div className="mb-4 flex items-center justify-center gap-3">
            <span className="h-px w-12 bg-[var(--color-accent)]"></span>
            <h2 className="text-[var(--color-accent)] dark:text-[#F2D27A] font-semibold uppercase tracking-[0.24em] text-[10px] sm:text-xs">
              Giá Trị Khác Biệt
            </h2>
            <span className="h-px w-12 bg-[var(--color-accent)]"></span>
          </div>

          <h3 className="mb-6 text-[2.7rem] font-serif font-bold leading-[0.96] tracking-[-0.05em] text-[var(--color-text-dark)] sm:text-5xl">
            Vì sao chọn Ánh Dương Law?
          </h3>

          <p className="text-base leading-relaxed text-slate-600 sm:text-lg">
            Chúng tôi cam kết mang lại giá trị thực sự cho khách hàng thông qua sự chuyên nghiệp, trách nhiệm và sự đồng hành lâu dài.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 xl:grid-cols-4">
          {reasons.map((reason, index) => {
            const Icon = reason.icon;
            return (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                viewport={{ once: true }}
                className="group rounded-[28px] border border-[#dfe9e7] bg-white/90 p-7 shadow-[0_20px_60px_-36px_rgba(15,47,61,0.25)] transition-all duration-300 hover:-translate-y-2 hover:border-[#01434e]/40 hover:shadow-[0_28px_70px_-34px_rgba(15,47,61,0.28)]"
              >
                <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-[linear-gradient(135deg,rgba(15,47,61,0.08),rgba(200,155,47,0.12))] text-[var(--color-primary)] shadow-inner">
                  <Icon size={28} />
                </div>

                <h4 className="mb-3 text-center text-xl font-serif font-bold text-[var(--color-text-dark)] sm:text-2xl">
                  {reason.title}
                </h4>

                <p className="text-center text-sm leading-relaxed text-slate-600">
                  {reason.description}
                </p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
