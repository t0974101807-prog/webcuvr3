import { useState, useEffect } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import AboutHeader from './about/AboutHeader';
import Vision from './about/Vision';
import Mission from './about/Mission';
import AboutModal from './AboutModal';
import { useContactSettings } from '../hooks/useContactSettings';

export default function About() {
  const { settings } = useContactSettings();
  const { scrollYProgress } = useScroll();
  const y = useTransform(scrollYProgress, [0, 1], [0, -50]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState('overview');

  useEffect(() => {
    const handleOpenAbout = (e: Event) => {
      const customEvent = e as CustomEvent<{ tab?: string }>;
      const tab = customEvent.detail?.tab || 'overview';
      setModalTab(tab);
      setIsModalOpen(true);
    };

    window.addEventListener('open-about-modal', handleOpenAbout);
    return () => window.removeEventListener('open-about-modal', handleOpenAbout);
  }, []);

  return (
    <section id="about" className="relative overflow-x-clip py-16 md:py-24 bg-[radial-gradient(circle_at_top_left,rgba(194,162,120,0.12),transparent_30%),linear-gradient(180deg,#fdfbf9_0%,#f5f0e7_100%)] dark:bg-[radial-gradient(circle_at_top_left,rgba(194,162,120,0.10),transparent_32%),linear-gradient(180deg,#121824_0%,#0A0E17_100%)] dark:text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-start">
          {/* Image Section - Editorial Style */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1 }}
            viewport={{ once: true }}
            className="lg:col-span-5 relative lg:sticky lg:top-32"
          >
            <div className="relative z-10 overflow-hidden rounded-[30px] border border-[#ece0cf] shadow-[0_28px_80px_-42px_rgba(15,47,61,0.3)]">
              <motion.img
                style={{ y }}
                src={settings.about_image_url || "https://images.unsplash.com/photo-1556761175-5973dc0f32e7?q=60&w=800&auto=format&fit=crop"}
                alt="Modern Law Office"
                className="w-full aspect-[4/3] lg:aspect-[3/4] object-cover transition-transform duration-1000 hover:scale-[1.04]"
                loading="lazy"
              />
            </div>

            <div className="absolute -top-8 -left-8 h-32 w-32 rounded-full border border-[var(--color-primary)]/15 bg-white/50 blur-sm z-0"></div>
            <div className="absolute -bottom-8 -right-8 h-36 w-36 rounded-full bg-[var(--color-accent)]/10 blur-2xl z-0"></div>

            <div className="absolute bottom-4 right-4 md:bottom-8 md:right-3 bg-white/95 dark:bg-[#121824]/95 p-5 md:p-7 shadow-[0_20px_50px_-24px_rgba(15,47,61,0.32)] z-20 max-w-[220px] md:max-w-xs border-l-[3px] border-[var(--color-accent)] rounded-r-2xl backdrop-blur-sm">
              <p className="font-serif text-3xl md:text-5xl font-bold text-[var(--color-primary)] mb-1 md:mb-2 leading-none">
                {settings.about_years_exp || "15+"}
              </p>
              <p className="text-slate-600 dark:text-slate-300 text-[10px] md:text-xs font-semibold uppercase tracking-[0.18em]">
                {settings.about_years_label || "NĂM KINH NGHIỆM VỮNG CHẮC"}
              </p>
            </div>
          </motion.div>

          {/* Content Section */}
          <motion.div
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            viewport={{ once: true }}
            className="lg:col-span-7 min-w-0 max-w-full pl-0 lg:pl-10 space-y-12"
          >
            <AboutHeader />
            <Vision />
            <Mission />
          </motion.div>
        </div>

        <div className="mt-20 space-y-12 lg:space-y-16">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8 }}
            viewport={{ once: true }}
            className="relative mx-auto max-w-5xl overflow-hidden rounded-[32px] bg-[linear-gradient(135deg,#0f2f3d_0%,#123b4c_45%,#0d2a36_100%)] px-6 py-10 text-white shadow-[0_30px_80px_-35px_rgba(15,47,61,0.45)] sm:px-10 lg:px-14"
          >
            <div className="absolute left-6 top-6 text-[var(--color-accent)] dark:text-[#F2D27A]/70 text-6xl font-serif leading-none">“</div>
            <p className="relative z-10 px-4 text-center text-lg leading-relaxed font-serif italic text-white/90 md:text-2xl">
              Tại Ánh Dương Law, pháp lý không chỉ là những dòng điều luật khô khan. Đó là ánh sáng dẫn lối để mỗi bước đi của bạn trên hành trình kinh doanh và đời sống đều nằm trong hành lang an toàn nhất.
            </p>
            <div className="absolute bottom-4 right-6 rotate-180 text-[var(--color-accent)] dark:text-[#F2D27A]/70 text-6xl font-serif leading-none">“</div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            viewport={{ once: true }}
            className="flex flex-col justify-center gap-5 pt-4 sm:flex-row"
          >
            <button 
              onClick={() => {
                setModalTab('overview');
                setIsModalOpen(true);
              }}
              className="group inline-flex items-center justify-center gap-3 rounded-full bg-[var(--color-primary)] px-8 py-3.5 text-sm font-semibold uppercase tracking-[0.18em] text-white shadow-[0_18px_35px_-20px_rgba(15,47,61,0.5)] transition-all duration-300 hover:bg-[var(--color-primary-light)] active:scale-95"
            >
              <span>Hồ sơ năng lực</span>
              <div className="h-px w-8 bg-white transition-all group-hover:w-12"></div>
            </button>

            <button 
              onClick={() => document.getElementById('team')?.scrollIntoView({ behavior: 'smooth' })}
              className="group inline-flex items-center justify-center gap-3 rounded-full border border-[var(--color-primary)] bg-white dark:bg-[#121824] px-8 py-3.5 text-sm font-semibold uppercase tracking-[0.18em] text-[var(--color-primary)] shadow-[0_18px_35px_-20px_rgba(15,47,61,0.25)] transition-all duration-300 hover:bg-[var(--color-primary)] hover:text-white active:scale-95"
            >
              <span>Đội ngũ luật sư</span>
              <div className="h-px w-8 bg-[var(--color-primary)] transition-all group-hover:w-12 group-hover:bg-white"></div>
            </button>
          </motion.div>
        </div>
      </div>

      <AboutModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        initialTab={modalTab} 
      />
    </section>
  );
}
