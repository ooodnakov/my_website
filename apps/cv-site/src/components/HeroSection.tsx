import { motion } from "framer-motion";

interface HeroSectionProps {
  name: string;
  subtitle: string;
  intro: string;
}

const HeroSection = ({ name, subtitle, intro }: HeroSectionProps) => {
  return (
    <section className="mx-auto max-w-5xl px-6 pt-12 pb-10 sm:px-8 sm:pt-16 sm:pb-12">
      <motion.div
        initial={{ opacity: 0.01, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      >
        <h1 className="font-display text-[clamp(2.6rem,6vw,4.5rem)] font-medium leading-[1.04] tracking-[-0.025em] text-foreground">
          {name}
        </h1>
        <p className="mt-4 font-mono text-sm text-primary sm:text-[15px]">
          {subtitle}
        </p>
        <p className="mt-5 max-w-[66ch] font-body text-base leading-7 text-muted-foreground sm:text-[17px] sm:leading-8">
          {intro}
        </p>
      </motion.div>
    </section>
  );
};

export default HeroSection;
