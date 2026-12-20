import { ArrowUpRight } from "lucide-react";
import type { ActionEntry, ContactEntry } from "@/content";

interface ContactSectionProps {
  title: string;
  contacts: ContactEntry[];
  actions: ActionEntry[];
  footer: string;
}

const ContactSection = ({ title, contacts, actions, footer }: ContactSectionProps) => {
  return (
    <footer className="mx-auto max-w-5xl px-6 pt-16 pb-20 sm:px-8 sm:pt-20">
      <div className="border-t border-border pt-10">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-[190px_1fr] md:gap-8">
          <h2 className="font-display text-3xl font-medium tracking-[-0.02em] text-foreground">
            {title}
          </h2>

          <div>
            <dl className="divide-y divide-border border-y border-border">
              {contacts.map((contact) => (
                <div
                  key={contact.label}
                  className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row sm:items-center"
                >
                  <dt className="font-mono text-xs text-muted-foreground">{contact.label}</dt>
                  <dd>
                    <a
                      href={contact.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-sm text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-primary hover:decoration-primary"
                    >
                      <span>{contact.text}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                    </a>
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-6 flex flex-wrap gap-2">
              {actions.map((action) => (
                <a
                  key={action.label}
                  href={action.href}
                  target={action.external ? "_blank" : undefined}
                  rel={action.external ? "noopener noreferrer" : undefined}
                  className="inline-flex items-center gap-1.5 rounded border border-border bg-card px-3 py-1.5 font-mono text-xs text-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  <span>{action.label}</span>
                  {action.external && <ArrowUpRight className="h-3 w-3 text-muted-foreground" />}
                </a>
              ))}
            </div>

            <p className="mt-10 font-mono text-xs text-muted-foreground">{footer}</p>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default ContactSection;
