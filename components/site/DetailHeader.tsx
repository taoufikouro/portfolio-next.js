import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { BuiltName } from "./network/formations";
import { NetworkSlot } from "./network/NetworkSlot";
import { Heading } from "./Heading";

/** En-tête d'un projet ou d'un article : retour à la liste, titre, informations, réseau en retrait. */
export function DetailHeader({
  title,
  back,
  formation,
  children,
}: {
  title: string;
  back: { href: string; label: string };
  formation: BuiltName;
  children?: ReactNode;
}) {
  return (
    <header className="site-shell relative pb-12 pt-6 sm:pb-16 sm:pt-10">
      <NetworkSlot formation={formation} className="absolute right-3 top-0 size-32 sm:right-[2%] sm:size-64 lg:size-[21rem]" />
      <Link href={back.href} className="site-nav-link relative z-[2] inline-flex min-h-11 items-center gap-2">
        <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.75} />
        {back.label}
      </Link>
      <Heading
        as="h1"
        onLoad
        text={title}
        className="relative z-[2] mt-20 max-w-[17ch] text-[clamp(2.3rem,6.4vw,6rem)] sm:mt-32 [overflow-wrap:anywhere]"
      />
      <div className="site-enter relative z-[2] mt-8 flex flex-wrap gap-x-6 gap-y-1 text-steel">{children}</div>
    </header>
  );
}
