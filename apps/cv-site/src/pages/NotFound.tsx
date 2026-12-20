import { Link, useLocation } from "react-router-dom";

const NotFound = () => {
  const location = useLocation();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <main className="w-full max-w-lg border-y border-border py-10">
        <h1 className="font-display text-5xl font-medium tracking-[-0.025em] text-foreground">
          404
        </h1>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">
          No CV route matches <code className="font-mono text-primary">{location.pathname}</code>.
        </p>
        <div className="mt-8 flex flex-wrap gap-2 font-mono text-xs">
          <Link
            to="/en"
            className="rounded border border-primary bg-primary px-3.5 py-2 text-primary-foreground transition-opacity hover:opacity-90"
          >
            Open CV (EN)
          </Link>
          <Link
            to="/ru"
            className="rounded border border-border bg-card px-3.5 py-2 text-foreground transition-colors hover:border-primary hover:text-primary"
          >
            Открыть CV (RU)
          </Link>
          <a
            href="/"
            className="rounded border border-border bg-card px-3.5 py-2 text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
          >
            ← dnakov.ooo
          </a>
        </div>
      </main>
    </div>
  );
};

export default NotFound;
