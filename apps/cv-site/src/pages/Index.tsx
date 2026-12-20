import { useEffect } from "react";
import { ArrowLeft, FileText } from "lucide-react";
import type { Language } from "@/content";
import { cvContent } from "@/content";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import HeroSection from "@/components/HeroSection";
import SnapshotSection from "@/components/SnapshotSection";
import TimelineSection from "@/components/TimelineSection";
import SkillsSection from "@/components/SkillsSection";
import ContactSection from "@/components/ContactSection";
import ThemeToggle from "@/components/ThemeToggle";

interface IndexProps {
  lang: Language;
}

const Index = ({ lang }: IndexProps) => {
  const content = cvContent[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${content.hero.name} — CV`;
  }, [lang, content.hero.name]);

  const pdfHref = lang === "ru" ? "/cv-pdf/ru" : "/cv-pdf/en";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header
        data-print-hide
        className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-sm"
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-3 sm:px-8">
          <nav aria-label="Site navigation" className="flex items-center gap-4 font-mono text-xs">
            <a
              href={`/${lang}`}
              className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>dnakov.ooo</span>
            </a>
            <span aria-hidden="true" className="text-border">
              /
            </span>
            <a
              href="/legacy/"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              {lang === "ru" ? "архив" : "archive"}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <a
              href={pdfHref}
              className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-2.5 font-mono text-xs text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground"
            >
              <FileText className="h-3.5 w-3.5 text-primary" />
              <span>PDF</span>
            </a>
            <LanguageSwitcher lang={lang} />
            <ThemeToggle ariaLabel={content.toggleThemeLabel} />
          </div>
        </div>
      </header>

      <main>
        <HeroSection
          name={content.hero.name}
          subtitle={content.hero.subtitle}
          intro={content.hero.intro}
        />
        <SnapshotSection items={content.hero.stats} />
        <TimelineSection
          title={content.sections.experience}
          items={content.experienceItems}
          expandLabel={content.ui.expand}
          collapseLabel={content.ui.collapse}
        />
        <TimelineSection
          title={content.sections.community}
          items={content.communityItems}
          expandLabel={content.ui.expand}
          collapseLabel={content.ui.collapse}
        />
        <TimelineSection
          title={content.sections.education}
          items={content.educationItems}
          expandLabel={content.ui.expand}
          collapseLabel={content.ui.collapse}
        />
        <TimelineSection
          title={content.sections.achievements}
          items={content.achievementItems}
          expandLabel={content.ui.expand}
          collapseLabel={content.ui.collapse}
        />
        <SkillsSection
          title={content.sections.skills}
          skills={content.skills}
          expandLabel={content.ui.expand}
          collapseLabel={content.ui.collapse}
        />
      </main>

      <ContactSection
        title={content.sections.contact}
        contacts={content.contacts}
        actions={content.actions}
        footer={content.footer}
      />
    </div>
  );
};

export default Index;
