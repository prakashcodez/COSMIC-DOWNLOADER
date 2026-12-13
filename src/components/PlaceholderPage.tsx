import type { ReactNode } from "react";

interface PlaceholderPageProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  cardTitle: string;
  cardDescription: string;
  plannedPhase: string;
  icon: ReactNode;
}

export function PlaceholderPage({
  eyebrow,
  title,
  subtitle,
  cardTitle,
  cardDescription,
  plannedPhase,
  icon,
}: PlaceholderPageProps) {
  return (
    <div className="page-container">
      <header className="page-header">
        <div>
          <p className="page-eyebrow">{eyebrow}</p>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
        <span className="badge">{plannedPhase}</span>
      </header>

      <section className="placeholder-card" aria-label={`${title} placeholder`}>
        <div className="placeholder-icon" aria-hidden="true">
          {icon}
        </div>
        <h3>{cardTitle}</h3>
        <p>{cardDescription}</p>
      </section>
    </div>
  );
}
