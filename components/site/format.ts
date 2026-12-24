import { formatGrade, formatMonth, type PublicEducation, type PublicProfile } from "@/lib/public/content";

// Petits textes partagés par l'accueil et les pages complètes (module pur).

/** « 3 projets », « 1 projet » */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

/** Paragraphes d'un texte saisi dans l'admin (séparés par une ligne vide). */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

/** « Mention Très Bien, moyenne 16,28/20 », ou `null`. */
export function gradeLine(education: Pick<PublicEducation, "honors" | "grade">): string | null {
  const parts = [education.honors ? `Mention ${education.honors}` : null, education.grade ? `moyenne ${formatGrade(education.grade)}/20` : null].filter(Boolean);
  if (parts.length === 0) return null;
  const text = parts.join(", ");
  return text[0].toUpperCase() + text.slice(1);
}

/** « octobre 2025 à aujourd'hui », « novembre 2022 à août 2025 » */
export function periodLine(education: Pick<PublicEducation, "startDate" | "endDate">): string {
  const start = formatMonth(education.startDate);
  const text = `${start} à ${education.endDate ? formatMonth(education.endDate) : "aujourd'hui"}`;
  return text[0].toUpperCase() + text.slice(1);
}

export type ExternalLink = { href: string; label: string };

/** Liens du profil présents : LinkedIn, GitHub, CV. */
export function profileLinks(profile: Pick<PublicProfile, "githubUrl" | "linkedinUrl" | "resumeHref">): ExternalLink[] {
  return [
    profile.linkedinUrl ? { href: profile.linkedinUrl, label: "LinkedIn" } : null,
    profile.githubUrl ? { href: profile.githubUrl, label: "GitHub" } : null,
    profile.resumeHref ? { href: profile.resumeHref, label: "Voir le CV" } : null,
  ].filter((link): link is ExternalLink => link !== null);
}
