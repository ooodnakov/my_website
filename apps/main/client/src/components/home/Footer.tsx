export function Footer() {
  return (
    <footer className="pt-4 mt-8 mb-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[#928374] text-xs">
      <span>EOF</span>
      <span aria-hidden="true">·</span>
      <a
        href="/linux/THIRD-PARTY.md"
        target="_blank"
        rel="noreferrer"
        className="hover:text-[#ebdbb2] hover:underline transition-colors"
      >
        Linux kernel (GPL-2.0) &amp; licenses
      </a>
    </footer>
  );
}
