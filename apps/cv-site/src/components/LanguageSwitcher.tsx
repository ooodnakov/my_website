import { Link } from "react-router-dom";
import type { Language } from "@/content";

interface LanguageSwitcherProps {
  lang: Language;
}

const LanguageSwitcher = ({ lang }: LanguageSwitcherProps) => {
  return (
    <div
      role="group"
      aria-label="Language"
      className="inline-flex h-8 items-stretch rounded border border-border bg-card p-0.5 font-mono text-xs"
    >
      <Link
        to="/en"
        className={`inline-flex items-center rounded-sm px-2.5 font-medium transition-colors ${
          lang === "en"
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        EN
      </Link>
      <Link
        to="/ru"
        className={`inline-flex items-center rounded-sm px-2.5 font-medium transition-colors ${
          lang === "ru"
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        RU
      </Link>
    </div>
  );
};

export default LanguageSwitcher;
