import type { HeroStat } from "@/content";

interface SnapshotSectionProps {
  items: HeroStat[];
}

const SnapshotSection = ({ items }: SnapshotSectionProps) => {
  return (
    <section className="mx-auto max-w-5xl px-6 sm:px-8">
      <dl className="grid grid-cols-1 divide-y divide-border border-y border-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
        {items.map((item, index) => (
          <div
            key={item.label}
            className={`py-5 sm:px-5 first:sm:pl-0 last:sm:pr-0 ${
              index > 0 ? "lg:border-l lg:border-border" : ""
            } ${index % 2 === 1 ? "sm:border-l sm:border-border" : ""} ${
              index >= 2 ? "sm:border-t sm:border-border lg:border-t-0" : ""
            }`}
          >
            <dt className="font-mono text-xs text-muted-foreground">{item.label}</dt>
            <dd className="mt-1.5 font-display text-2xl font-medium tracking-[-0.015em] text-foreground tabular-nums">
              {item.value}
            </dd>
            <dd className="mt-1.5 text-sm leading-6 text-muted-foreground">{item.detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

export default SnapshotSection;
