import type { PortfolioContentMap, SocialLink } from "../types";

const socials: SocialLink[] = [
  { name: "Discord", icon: "", url: "https://discord.com/users/ooodnakov" },
  { name: "TG", icon: "", url: "https://t.me/ooodnakov" },
  { name: "LI", icon: "", url: "https://www.linkedin.com/in/ooodnakov/" },
  { name: "GH", icon: "", url: "https://github.com/ooodnakov" },
];

export const testPortfolioContent: PortfolioContentMap = {
  en: {
    hero: {
      title: "❯ bat index.txt",
      desc: "Terminal-ready hub. Links first, context second.",
    },
    sections: [
      { type: "social", data: socials },
      {
        type: "quickLinks",
        data: [
          { icon: "", name: "CV", url: "/cv/en", title: "Interactive CV" },
          { icon: "", name: "PDF EN", url: "/cv-pdf/en", title: "CV PDF English" },
          { icon: "", name: "Archive", url: "/legacy/", title: "Legacy archive" },
          { icon: "", name: "vCard", url: "/vcard/828869858", title: "vCard" },
          { icon: "", name: "Mail", url: "mailto:ooodnakov@yandex.ru", external: true, title: "Email" },
        ],
      },
      {
        type: "about",
        title: "❯ bat README.md",
        data: {
          lines: [
            { line: "───────┬────────────────────────────────────────────────────────────────────────", type: "border" },
            { line: "       │ File: README.md", type: "file" },
            { line: "───────┼────────────────────────────────────────────────────────────────────────", type: "border" },
            { line: "   1   │ Analytics, risk, experiments, archives.", type: "content" },
            { line: "   2   │ current: risk  analytics @ T-Bank", type: "content" },
            { line: "───────┴────────────────────────────────────────────────────────────────────────", type: "border" },
          ],
        },
      },
      {
        type: "projects",
        title: "❯ eza -la projects/",
        data: {
          items: [
            {
              name: "-rwxr-xr-x     1  user    1 Jan 2019  lemma",
              url: "https://www.geogebra.org/geometry/srsyvgca",
              external: true,
              year: "2019",
              tech: "GeoGebra, geometry",
              stack: "GeoGebra, interactive geometry",
              role: "Author",
              impact: "Made an abstract geometry result inspectable through direct manipulation.",
              artifact: "Interactive construction",
              description: "An executable geometry construction.",
            },
          ],
        },
      },
      {
        type: "cv",
        title: "❯ head -n3 cv.txt",
        data: {
          items: [
            "2025--   T-Bank           risk analyst, LTV + acquisition",
            "2021-25  Yandex           bonuses, audits, dashboards, forecasting",
          ],
          ctaUrl: "/cv/en",
        },
      },
      {
        type: "archive",
        title: "❯ fd -d 1 -t d . archive/",
        data: {
          items: [
            { name: "archive/projects/", url: "/legacy/archive/projects/" },
          ],
        },
      },
    ],
    copySuccess: "Link copied.",
    copyError: "Copy failed.",
  },
  ru: {
    hero: {
      title: "❯ bat index.txt",
      desc: "Terminal-ready хаб. Ссылки сначала, контекст потом.",
    },
    sections: [
      { type: "social", data: socials },
      {
        type: "quickLinks",
        data: [
          { icon: "", name: "CV", url: "/cv/ru", title: "Интерактивное CV" },
          { icon: "", name: "Архив", url: "/legacy/", title: "Легаси архив" },
          { icon: "", name: "vCard", url: "/vcard/828869858", title: "vCard" },
          { icon: "", name: "Почта", url: "mailto:ooodnakov@yandex.ru", external: true, title: "Почта" },
        ],
      },
      {
        type: "about",
        title: "❯ bat README.md",
        data: {
          lines: [
            { line: "───────┬────────────────────────────────────────────────────────────────────────", type: "border" },
            { line: "   1   │ Аналитика, риски, эксперименты, архивы.", type: "content" },
            { line: "   2   │ сейчас: риск аналитика @ Т-Банк", type: "content" },
            { line: "───────┴────────────────────────────────────────────────────────────────────────", type: "border" },
          ],
        },
      },
      {
        type: "projects",
        title: "❯ eza -la projects/",
        data: {
          items: [
            {
              name: "-rwxr-xr-x     1  user    1 Янв  2019  lemma",
              url: "https://www.geogebra.org/geometry/srsyvgca",
              external: true,
              year: "2019",
              role: "Автор",
              impact: "Делает геометрический результат интерактивным.",
              artifact: "Интерактивная конструкция",
              description: "Исполняемая геометрическая конструкция.",
            },
          ],
        },
      },
      {
        type: "cv",
        title: "❯ head -n3 cv.txt",
        data: {
          items: [
            "2025--   Т-Банк          risk analyst, LTV + acquisition",
          ],
          ctaUrl: "/cv/ru",
        },
      },
      {
        type: "archive",
        title: "❯ fd -d 1 -t d . archive/",
        data: {
          items: [
            { name: "archive/projects/", url: "/legacy/archive/projects/" },
          ],
        },
      },
    ],
    copySuccess: "Ссылка скопирована.",
    copyError: "Не удалось скопировать.",
  },
};
