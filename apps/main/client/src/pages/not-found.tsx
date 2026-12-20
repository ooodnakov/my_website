import { Link, useLocation } from "wouter";

export default function NotFound() {
  const [location] = useLocation();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#1d2021] px-6 font-mono text-[#ebdbb2] selection:bg-[#fe8019] selection:text-[#1d2021]">
      <main className="w-full max-w-xl rounded-xl border border-[#504945] bg-[#282828] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#504945] bg-[#3c3836]/90 px-4 py-2.5 text-xs text-[#d5c4a1]">
          <div className="flex gap-2">
            <span className="h-3 w-3 rounded-full bg-[#cc241d]" />
            <span className="h-3 w-3 rounded-full bg-[#d79921]" />
            <span className="h-3 w-3 rounded-full bg-[#98971a]" />
          </div>
          <span>exit 404</span>
          <span className="text-[#928374]">dnakov.ooo</span>
        </div>

        <div className="p-6 sm:p-8">
          <h1 className="text-3xl font-semibold tracking-tight text-[#fb4934]">
            404 — Not found
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#a89984]">
            No route or static file exists at{" "}
            <code className="rounded bg-[#1d2021] px-1.5 py-0.5 text-[#fabd2f]">
              {location}
            </code>
            .
          </p>

          <div className="mt-6 flex flex-wrap gap-2 text-xs">
            <Link
              href="/"
              className="rounded border border-[#fe8019] bg-[#fe8019] px-3.5 py-2 font-medium text-[#1d2021] transition-colors hover:border-[#fabd2f] hover:bg-[#fabd2f]"
            >
              ← Terminal hub
            </Link>
            <a
              href="/cv/en"
              className="rounded border border-[#504945] bg-[#1d2021] px-3.5 py-2 text-[#ebdbb2] transition-colors hover:border-[#fe8019] hover:text-[#fe8019]"
            >
              Interactive CV
            </a>
            <a
              href="/legacy/"
              className="rounded border border-[#504945] bg-[#1d2021] px-3.5 py-2 text-[#83a598] transition-colors hover:border-[#83a598] hover:text-[#ebdbb2]"
            >
              Archive index
            </a>
            <a
              href="/legacy/archive/files/"
              className="rounded border border-[#504945] bg-[#1d2021] px-3.5 py-2 text-[#a89984] transition-colors hover:border-[#ebdbb2] hover:text-[#ebdbb2]"
            >
              Public files
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
