import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { SkillEntry } from "@/content";

interface SkillsSectionProps {
  title: string;
  skills: SkillEntry[];
  expandLabel: string;
  collapseLabel: string;
}

const SkillsSection = ({ title, skills, expandLabel, collapseLabel }: SkillsSectionProps) => {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section className="mx-auto max-w-5xl px-6 pt-16 sm:px-8 sm:pt-20">
      <div className="mb-6 flex items-baseline gap-4 border-b border-border pb-3">
        <h2 className="font-display text-3xl font-medium tracking-[-0.02em] text-foreground">
          {title}
        </h2>
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {skills.length}
        </span>
      </div>

      <div className="divide-y divide-border">
        {skills.map((skill, index) => {
          const open = openIndex === index;
          return (
            <article key={skill.category} className="py-6 first:pt-2">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-[190px_1fr] md:gap-8">
                <h3 className="font-display text-xl font-medium text-foreground">
                  {skill.category}
                </h3>

                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-4">
                    <p className="max-w-[68ch] text-[15px] leading-7 text-muted-foreground">
                      {skill.detail}
                    </p>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenIndex(open ? -1 : index)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded border border-border bg-card px-2.5 py-1 font-mono text-xs text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground"
                    >
                      <span>{open ? collapseLabel : expandLabel}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          open ? "rotate-180 text-primary" : ""
                        }`}
                      />
                    </button>
                  </div>

                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        key="skill-details"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="pt-4">
                          {skill.items && (
                            <ul className="max-w-[68ch] space-y-2 text-sm leading-6 text-foreground/90">
                              {skill.items.map((item) => (
                                <li key={item} className="flex gap-3">
                                  <span
                                    aria-hidden="true"
                                    className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-primary"
                                  />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {skill.tools && (
                            <div className="mt-4 flex flex-wrap gap-1.5">
                              {skill.tools.map((tool) => (
                                <span
                                  key={tool}
                                  className="rounded border border-border bg-card px-2 py-0.5 font-mono text-[11px] text-primary"
                                >
                                  {tool}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};

export default SkillsSection;
