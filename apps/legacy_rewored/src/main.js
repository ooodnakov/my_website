import "./style.css";

const projects = [
  {
    kind: "Video · 2020",
    title: "Cover recording documentary",
    description:
      "Making a dorm-born rap cover and documenting the strange beauty of student chaos.",
    href: "https://youtu.be/ILp3FTKG9Zg",
    image: "/legacy/archive/projects/files/cover-recording.png",
  },
  {
    kind: "Artifact · 2019",
    title: "MySpace experiment",
    description:
      "An intentionally chaotic Windows93 social profile built for CSS tinkering and nostalgic browsers.",
    href: "https://myspace.windows93.net/index.php?id=216",
    image: "/legacy/archive/projects/files/project-myspace.png",
  },
  {
    kind: "Geometry · 2019",
    title: "Odnakov's Lemma",
    description:
      "An interactive GeoGebra construction turning a trigonometric fact into a manipulable object.",
    href: "https://www.geogebra.org/geometry/srsyvgca",
    image: "/legacy/archive/projects/files/project-lemma.svg",
  },
  {
    kind: "Writing · 2016",
    title: "Intellectual articles",
    description:
      "Early public writing from the feed — notes and essays preserved before and after the irony.",
    href: "https://vk.com/wall-168427103_141",
    image: "/legacy/archive/projects/img/O-between.svg",
  },
  {
    kind: "Music · 2021",
    title: "2021 music era",
    description:
      "A snapshot of the 2021 sound phase preserved as a public post and cover artwork.",
    href: "https://vk.com/wall-168427103_259",
    image: "/legacy/archive/projects/files/%D0%BE%D0%B1%D0%BB%D0%BE%D0%B6%D0%BA%D0%B0.png",
  },
];

const archivePages = [
  {
    path: "/legacy/archive/projects/",
    title: "Historical Projects Page",
    note: "Original preserved HTML/CSS showcase (kept verbatim)",
    tag: "preserved",
  },
  {
    path: "/legacy/archive/events/",
    title: "Events Archive",
    note: "Event schedule archive with Google Calendar export & local drafts",
    tag: "events",
  },
  {
    path: "/legacy/archive/gallery/",
    title: "Pixel Texture Gallery",
    note: "Minecraft block texture viewer with tile-repeat wall preview",
    tag: "gallery",
  },
  {
    path: "/legacy/archive/counter/",
    title: "Live Clicker Counter",
    note: "Multi-tab synced clicker for Леня / Саша / Люба with Web Audio ticks",
    tag: "interactive",
  },
  {
    path: "/legacy/archive/video/",
    title: "Self-Presentation Video",
    note: "Embedded YouTube self-presentation artifact",
    tag: "video",
  },
  {
    path: "/legacy/archive/link/",
    title: "Presentation Deck",
    note: "Direct link and reference page for the archived slides",
    tag: "slides",
  },
  {
    path: "/legacy/archive/files/",
    title: "Public Files Index",
    note: "CV PDFs, vCard, datasets, JSON packs, and logos",
    tag: "files",
  },
];

const socials = [
  { label: "GitHub", handle: "@ooodnakov", href: "https://github.com/ooodnakov" },
  { label: "Telegram", handle: "@ooodnakov", href: "https://t.me/ooodnakov" },
  { label: "LinkedIn", handle: "/in/ooodnakov", href: "https://www.linkedin.com/in/ooodnakov/" },
  { label: "X / Twitter", handle: "@ooodnakov", href: "https://x.com/ooodnakov" },
  { label: "Instagram", handle: "@ooodnakov", href: "https://www.instagram.com/ooodnakov" },
  { label: "YouTube", handle: "TheCoolkaOS1", href: "https://youtube.com/TheCoolkaOS1" },
  { label: "Mastodon", handle: "@ooodnakov@mastodon.social", href: "https://mastodon.social/@ooodnakov" },
  { label: "E-mail", handle: "ooodnakov@yandex.ru", href: "mailto:ooodnakov@yandex.ru" },
];

const app = document.querySelector("#app");

app.innerHTML = `
  <header class="topbar">
    <div class="container topbar__inner">
      <nav aria-label="Primary navigation" class="crumbs">
        <a href="/" class="crumb-back">← dnakov.ooo</a>
        <span class="crumb-sep" aria-hidden="true">/</span>
        <span class="crumb-current">legacy</span>
      </nav>
      <div class="topbar__links">
        <a href="/cv/en">CV</a>
        <a href="/cv-pdf/en">PDF</a>
        <a href="/vcard/828869858">vCard</a>
      </div>
    </div>
  </header>

  <main class="container page-main">
    <section class="hero">
      <div class="hero__copy">
        <h1>Aleksandr Odnakov</h1>
        <p class="hero__lede">
          Archive index for earlier web experiments, geometry notes, media artifacts, and standalone subpages — kept reachable alongside the terminal hub and CV.
        </p>
        <div class="hero__actions">
          <a class="btn btn--primary" href="/cv/en">Open CV</a>
          <a class="btn btn--secondary" href="/legacy/archive/projects/">Open old archive</a>
          <a class="btn btn--ghost" href="/">Terminal hub</a>
        </div>
      </div>
      <figure class="hero__portrait">
        <img src="/avatar.png" alt="Aleksandr Odnakov" width="160" height="160" />
        <figcaption>@ooodnakov · archive</figcaption>
      </figure>
    </section>

    <section class="section" aria-labelledby="archive-heading">
      <div class="section__head">
        <h2 id="archive-heading">Archive directory</h2>
        <span class="section__count">${archivePages.length} subpages</span>
      </div>
      <ul class="ledger">
        ${archivePages
          .map(
            (page) => `
              <li>
                <a class="ledger__row" href="${page.path}">
                  <span class="ledger__tag">${page.tag}</span>
                  <span class="ledger__body">
                    <strong>${page.title}</strong>
                    <span class="ledger__note">${page.note}</span>
                  </span>
                  <span class="ledger__path">${page.path}</span>
                  <span class="ledger__arrow" aria-hidden="true">→</span>
                </a>
              </li>
            `,
          )
          .join("")}
      </ul>
    </section>

    <section class="section" aria-labelledby="artifacts-heading">
      <div class="section__head">
        <h2 id="artifacts-heading">Selected artifacts</h2>
        <span class="section__count">${projects.length} items</span>
      </div>
      <div class="artifact-grid">
        ${projects
          .map(
            (item, idx) => `
              <a
                class="artifact ${idx === 0 ? "artifact--lead" : ""}"
                href="${item.href}"
                target="_blank"
                rel="noopener noreferrer"
              >
                <div class="artifact__media">
                  <img src="${item.image}" alt="${item.title}" loading="lazy" />
                </div>
                <div class="artifact__body">
                  <div class="artifact__meta">${item.kind}</div>
                  <h3>${item.title}</h3>
                  <p>${item.description}</p>
                </div>
              </a>
            `,
          )
          .join("")}
      </div>
    </section>

    <section class="section" aria-labelledby="links-heading">
      <div class="section__head">
        <h2 id="links-heading">Elsewhere</h2>
        <span class="section__count">${socials.length} profiles</span>
      </div>
      <ul class="social-grid">
        ${socials
          .map(
            (item) => `
              <li>
                <a class="social-row" href="${item.href}" target="_blank" rel="noopener noreferrer">
                  <span class="social-row__label">${item.label}</span>
                  <span class="social-row__handle">${item.handle} ↗</span>
                </a>
              </li>
            `,
          )
          .join("")}
      </ul>
    </section>
  </main>

  <footer class="container footer">
    <span>dnakov.ooo/legacy/</span>
    <span><a href="/legacy/archive/projects/">Original projects page preserved intact</a></span>
  </footer>
`;
