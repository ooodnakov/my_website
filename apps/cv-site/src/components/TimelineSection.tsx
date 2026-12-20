import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { TimelineEntry } from "@/content";

interface TimelineSectionProps {
  title: string;
  items: TimelineEntry[];
  expandLabel: string;
  collapseLabel: string;
}

interface TimelineRowProps extends TimelineEntry {
  defaultOpen: boolean;
  expandLabel: string;
  collapseLabel: string;
}

const TimelineRow = ({
  period,
  title,
  subtitle,
  description,
  details,
  tags,
  defaultOpen,
  expandLabel,
  collapseLabel,
}: TimelineRowProps) => {
  const [open, setOpen] = useState(defaultOpen);
  const hasExpandable = Boolean((details && details.length > 0) || (tags && tags.length > 0));

  return (
    <article className="border-t border-border py-7 first:border-t-0 first:pt-2">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[190px_1fr] md:gap-8">
        <div className="pt-1 font-mono text-xs text-muted-foreground tabular-nums">
          {period}
        </div>

        <div className="min-w-0">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="font-display text-2xl font-medium leading-snug tracking-[-0.015em] text-foreground">
                {title}
              </h3>
              {subtitle && (
                <p className="mt-1 text-sm font-medium text-primary">{subtitle}</p>
              )}
            </div>

            {hasExpandable && (
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded border border-border bg-card px-2.5 py-1 font-mono text-xs text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground"
              >
                <span>{open ? collapseLabel : expandLabel}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    open ? "rotate-180 text-primary" : ""
                  }`}
                />
              </button>
            )}
          </div>

          {description && (
            <p className="mt-3 max-w-[68ch] text-[15px] leading-7 text-muted-foreground">
              {description}
            </p>
          )}

          <AnimatePresence initial={false}>
            {open && hasExpandable && (
              <motion.div
                key="details"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="pt-4">
                  {details && details.length > 0 && (
                    <ul className="max-w-[68ch] space-y-2.5 text-sm leading-6 text-foreground/90">
                      {details.map((detail) => (
                        <li key={detail} className="flex gap-3">
                          <span
                            aria-hidden="true"
                            className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-primary"
                          />
                          <span>{detail}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {tags && tags.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-border bg-card px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                        >
                          {tag}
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
};

const TimelineSection = ({
  title,
  items,
  expandLabel,
  collapseLabel,
}: TimelineSectionProps) => {
  return (
    <section className="mx-auto max-w-5xl px-6 pt-16 sm:px-8 sm:pt-20">
      <div className="mb-6 flex items-baseline gap-4 border-b border-border pb-3">
        <h2 className="font-display text-3xl font-medium tracking-[-0.02em] text-foreground">
          {title}
        </h2>
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {items.length}
        </span>
      </div>

      <div>
        {items.map((item, index) => (
          <TimelineRow
            key={`${item.title}-${item.period}`}
            {...item}
            defaultOpen={index === 0}
            expandLabel={expandLabel}
            collapseLabel={collapseLabel}
          />
        ))}
      </div>
    </section>
  );
};

export default TimelineSection;
