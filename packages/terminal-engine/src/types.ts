export type Language = "en" | "ru";

export interface SocialLink {
  name: string;
  icon: string;
  url: string;
}

export interface QuickLink {
  icon: string;
  name: string;
  url: string;
  title: string;
  external?: boolean;
}

export interface ContentLine {
  line: string;
  type: "border" | "file" | "content";
}

export interface ProjectItem {
  name: string;
  url: string;
  external?: boolean;
  description?: string;
  role?: string;
  impact?: string;
  stack?: string;
  artifact?: string;
  tech?: string;
  year?: string;
}

export interface CvItem {
  year: string;
  company: string;
  desc: string;
}

export interface ArchiveItem {
  name: string;
  url: string;
}

export type SectionType = "about" | "projects" | "cv" | "archive" | "social" | "quickLinks";

export interface PageSection {
  type: SectionType;
  title?: string;
  data: any;
}

export interface PageContent {
  hero: {
    title: string;
    desc: string;
  };
  sections: PageSection[];
  copySuccess: string;
  copyError: string;
}

export type PortfolioContentMap = Record<Language, PageContent>;

export type TerminalRuntimeMode = "booting" | "linux" | "fallback";

export interface TerminalRuntimeDetail {
  stage?: string;
  progress?: number;
  label?: string;
  distroName?: string;
  shellPath?: string;
  transport?: string;
  reason?: string;
}

export interface RunCommandOptions {
  focus?: boolean;
}

export interface ITerminalSession {
  readonly mode: TerminalRuntimeMode;
  start(): Promise<void>;
  runCommand(command: string, options?: RunCommandOptions): boolean;
  setLang(lang: Language): void;
  resize(cols: number, rows: number): void;
  dispose(): void;
}
