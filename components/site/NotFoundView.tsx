import Link from "next/link";

import { PageHero } from "./PageHero";

/** Page 404 du site public : le réseau est débranché. */
export function NotFoundView({ message, backHref = "/", backLabel = "Revenir à l'accueil" }: { message: string; backHref?: string; backLabel?: string }) {
  return (
    <main id="contenu">
      <PageHero title="Page introuvable" intro={message} formation="broken">
        <Link href={backHref} className="site-button site-button-solid">
          {backLabel}
        </Link>
      </PageHero>
    </main>
  );
}
