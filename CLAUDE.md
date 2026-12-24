# CLAUDE.md

Instructions permanentes pour Claude Code sur le projet **portfolio** de Taoufik OURO-BANG'NA.

Documentation du projet : `README.md` (fonctionnalités, architecture, installation, commandes, mise en production). Ce fichier fixe les règles de travail. Si une demande les contredit, signale-le au lieu de dévier.

## État du projet (23 décembre 2026)

- **Projet terminé côté code** : administration complète (phase 1), site public lu depuis la base et refait d'après la référence de Taoufik (phase 2), refonte visuelle de l'admin (étape 18). Clôture demandée par Taoufik le 14 novembre 2026.
- **Refonte du site public** (23 décembre 2026, demandée par Taoufik) : nouvelle direction visuelle autour d'un réseau de neurones 3D (choix de Taoufik, à la place d'un premier cristal), qui remplace celle de la phase 2 (E62, et les parties visuelles de E66). Admin, base et règles de contenu inchangés.
- **Contenus** : saisis et gérés uniquement depuis l'admin, images comprises.
- **Mise en production (étape 17)** : **en attente d'une demande explicite de Taoufik**, aucune action sans cette demande (procédure : README, « Mise en production »). La migration `20261119131556_page_views` (compteur de visites, 19 novembre 2026) sera appliquée en production avec les autres, par `pnpm db:deploy:prod --confirm-production`.
- **Compteur de visites interne** (19 novembre 2026) : `POST /api/visites` (`app/api/visites/route.ts`, `lib/visits/`), envoi par `components/site/VisitTracker.tsx` (layout du site public seulement), lecture dans `lib/dashboard.ts` (`summarizeVisits`), section « Visites » du tableau de bord. Détails : README, « Statistiques de visites ».
- **Deux environnements** (20 novembre 2026) : `.env` pour le local, `.env.production` pour la production (créé par Taoufik à partir de `.env.production.example`), lu par les commandes `*:prod` (`scripts/production.ts`, `lib/production-target.ts`), **et automatiquement par Next.js pendant `next build` et `next start`** : si ce fichier existe, `pnpm build` lit la base de production au lieu de la locale. Pour vérifier un build en local, charger d'abord `.env` dans le processus (`process.loadEnvFile(".env")`, puis `node_modules/next/dist/bin/next`). Détails : README, « Deux environnements ».
- **Dépôt** : jamais poussé, commits locaux. Historique Git entièrement vérifié le 14 novembre 2026 (109 commits, toutes branches) : aucune valeur réelle des secrets de `.env`, aucun mot de passe réel, aucun `.env` commité. Pousser ou déployer reste soumis à la demande explicite de Taoufik.
- **Déploiements Preview désactivés** (24 décembre 2026, demande de Taoufik) : `vercel.json` (`git.deploymentEnabled`) ne laisse Vercel déployer que `main`. Ne pas cocher « Preview » sur les variables de production : un preview écrirait dans la vraie base.
- **Documentation de suivi supprimée** (cahier des charges, plan, recettes) à la clôture. Les identifiants de décision cités dans les commentaires du code (`E11`, `E55`, `E68`…) renvoient à l'ancien plan, consultable dans l'historique : `git show 1661122:docs/plan_implementation.md` (décisions, §2), `git show 1661122:docs/cahier_des_charges.md`.
- **Ancien site supprimé** : `public/images/` et l'ancien code du site (`app/components/`, `app/lib/`, `app/types/`, `app/globals.css`, `framer-motion`, `highlight.js` en dépendance directe) ont été supprimés.

## Stack

- Next.js 16 (App Router), React 19, **TypeScript** strict
- **pnpm** (jamais npm ni yarn : un seul lockfile, `pnpm-lock.yaml`)
- Tailwind CSS 4 : pas de `tailwind.config`, thème déclaré en CSS avec `@theme` (`app/admin/admin.css` pour l'admin, `app/(site)/site.css` pour le site public)
- Police de l'admin : Outfit, chargée par `next/font` dans `app/admin/layout.tsx` ; police du site public : Geologica (axe `SHRP`), dans `app/(site)/layout.tsx`
- Prisma 7 (version stable épinglée) avec **migrations versionnées**, adaptateur `@prisma/adapter-pg`
- PostgreSQL : base **locale** `portfolio` en développement (PostgreSQL 18, service Windows), Supabase Database en production
- Supabase Storage **en ligne** pour toutes les images et icônes, dans le même projet Supabase que la production ; buckets préfixés `dev-` en développement
- E-mails : SMTP Gmail via Nodemailer (mot de passe d'application)
- Validation : Zod. Tests : Vitest.
- Protection des routes : `proxy.ts` (ancien `middleware.ts`, renommé dans Next.js 16)

## Règles impératives

1. **Aucun secret dans le code, dans la documentation ou dans `.env.example`.** Le `.env.example` ne contient que des placeholders. Ne jamais écrire ni recopier un mot de passe réel.
2. `.env` et `.env.production` ne sont jamais commités et ne doivent jamais être lus ou affichés dans une réponse (ni leurs valeurs, ni leur contenu).
3. **Ne jamais toucher à la base Supabase en développement.** Le développement se fait uniquement sur la base locale `portfolio`. Supabase Storage en ligne est autorisé (même projet que la production), mais uniquement dans les buckets `dev-*`.
4. Toute modification du schéma Prisma passe par une nouvelle migration. Ne jamais modifier une migration déjà créée.
5. `APP_ENV=development` : aucun e-mail envoyé, le lien (validation ou réinitialisation) est affiché dans la console. `APP_ENV=production` : envoi réel via SMTP.
6. Toute route d'administration est protégée côté serveur. Le contrôle côté client ne suffit jamais, et `proxy.ts` non plus : chaque layout, page et action serveur vérifie la session.
7. Les entrées sont validées côté serveur avant tout accès à la base.
8. Les contenus d'articles sont stockés en Markdown.
9. L'admin doit être responsive (mobile, tablette, desktop) et accessible au clavier.
10. **Un article n'est mis en ligne que par « Publier » suivi d'une confirmation.** Toute modification, y compris d'un article publié, est enregistrée dans un brouillon.
11. Aucune action sur Supabase Database ou sur Vercel sans demande explicite de Taoufik.
12. **Le site public ne lit que la base** (`lib/public/queries.ts`) : aucune donnée de contenu écrite dans le code, aucune lecture de `data/` ni de fichier local à l'exécution. Un article n'est visible que `PUBLISHED`, dans sa version publiée ; un brouillon répond 404. Un projet n'est visible que publié. Toute action de l'admin qui change un contenu visible appelle `revalidatePublic` (`lib/public/revalidate.ts`).
13. **Le seed ne tourne jamais sur la production sans confirmation explicite** (E68). Il refuse `APP_ENV=production` et toute `DATABASE_URL` non locale, sauf avec `--confirm-production` (`lib/target-guard.ts`) ; Claude Code n'ajoute jamais cette option de lui-même et ne lance pas `pnpm db:seed:prod`.
14. **Le compteur de visites n'enregistre aucune donnée personnelle** : seulement le chemin, le jour et le nombre de vues (`page_views`). Jamais d'adresse IP, d'identifiant de visiteur, d'agent utilisateur ni de cookie ; rien dans `localStorage` (seule la limite de 30 minutes vit dans `sessionStorage`, sans donnée personnelle). Tout chemin qui commence par `/admin` est refusé, par le navigateur comme par le serveur ; seules les pages publiques existantes sont comptées (`lib/visits/paths.ts`, `lib/visits/record.ts`).
15. **La production ne se lance que par les commandes dédiées, jamais via `.env`** : `pnpm db:deploy:prod`, `db:status:prod`, `db:seed:prod`, `storage:setup:prod`, avec `--confirm-production`. Elles lisent `.env.production`, retirent `DATABASE_URL`, `DIRECT_URL` et `APP_ENV` hérités du terminal, forcent `APP_ENV=production` et masquent toute URL ou tout secret dans leur sortie. Ne jamais mettre de valeur de production dans `.env` ni dans le terminal pour viser la production. Le garde-fou de `prisma.config.ts` (DIRECT_URL locale tant que `APP_ENV` ne vaut pas `production`) reste en place. Claude Code ne lance aucune commande `*:prod` avec `--confirm-production` sans demande explicite de Taoufik.

## Conventions

- **Anglais** : schéma Prisma (modèles, champs, énumérations), code, noms de fichiers, identifiants. Tables et colonnes en `snake_case` (`@@map`, `@map`).
- **Français** : interface, messages d'erreur, e-mails, URL de l'admin (`/admin/connexion`, `/admin/formations`…).
- Routes admin dans `app/admin/`, modules serveur dans `lib/` (marqués `import "server-only"`), composants dans `components/admin/`.
- Site public : routes dans `app/(site)/`, lectures et règles dans `lib/public/`, composants dans `components/site/`, styles dans `app/(site)/site.css` (scanné à part de l'admin).
- Fichiers référencés par leur chemin dans le bucket, URL publique calculée à l'affichage.
- Icônes : `lucide-react` en trait fin (réglé dans `admin.css`), pas d'emoji.
- Navigation de l'admin : barre horizontale en pilule, **sans logo** (elle commence par les liens et le menu du compte à partir de 1280 px, par le bouton « Menu » en dessous, qui ouvre un panneau modal), `components/admin/TopNav.tsx`.
- Styles de l'admin : composants de `components/admin/` et classes partagées de `admin.css` (`admin-card`, `admin-page-title`, `admin-section-title`, `admin-link`, `admin-thumb`) ; pas de styles en ligne par page.

## Charte visuelle de l'admin (étape 18, E60 et E61)

**La palette relevée sur la capture de référence fournie par Taoufik est la référence de l'admin** (décision E60). Elle est déclarée dans `@theme` de `app/admin/admin.css`, où les couleurs Tailwind par défaut sont désactivées (`--color-*: initial`) : `bg-red-500` et consorts ne compilent pas. Aucune autre couleur sans validation. Les ratios sont vérifiés par `components/admin/palette.test.ts`.

| Rôle                                  | Jeton Tailwind                       | Hex                   |
| ------------------------------------- | ------------------------------------ | --------------------- |
| Fond hors panneau                     | `canvas`                             | `#e7ebee`             |
| Cadre de la barre et du panneau       | `frame`                              | `#f2f3f7`             |
| Panneau, barre, champs                | `panel`                              | `#ffffff`             |
| Cartes                                | `card`                               | `#f6f6f6`             |
| Texte, boutons principaux, focus      | `ink` (survol `ink-hover`)           | `#0f0f12` (`#2c2c33`) |
| Texte secondaire                      | `muted`                              | `#5f636a`             |
| Bordures des champs et des listes     | `field-line`                         | `#8a8d93`             |
| Bordures des cartes, tableaux, séparateurs | `line`                          | `#e2e2e5`             |
| Badge positif, fond d'avertissement   | `lime`, `lime-soft`                  | `#b8f25c`, `#ecfad3`  |
| Bouton destructif, badge négatif      | `coral` (survol `coral-hover`)       | `#f2725f` (`#ee5f4a`) |
| Texte et bordure d'erreur             | `danger`                             | `#b42318`             |
| Statut « Publié »                     | `done-ink` sur `done-bg`             | `#137a3e` / `#d9f5e3` |
| Statut « Brouillon », « Non publié »  | `progress-ink` sur `progress-bg`     | `#2a4bd7` / `#dde6ff` |
| Statut « Modifications en attente »   | `waiting-ink` sur `waiting-bg`       | `#b42318` / `#fde3df` |
| Graphiques (décoratif)                | `hatch`, `chart-1`, `chart-2`        | `#d6d6da`, `#b6b6ba`, `#d3d3d6` |

Rôles :

- Texte noir sur panneau, cartes et fonds teintés (au moins 15). Texte secondaire `muted` (au moins 5,03).
- Bouton principal : pilule noire, texte blanc. Secondaire : pilule blanche à bordure noire fine. Destructif : pilule corail, **texte noir** (6,70). Hauteur minimale 44 px.
- Champs (saisie, listes déroulantes, fichiers, listes à cocher) : fond blanc, bordure `field-line` (3,33 sur blanc, 3,08 sur carte ; décision de Taoufik), rayon 14 px ; focus : anneau noir de 2 px décalé ; erreur : bordure `danger` de 2 px, message `danger` avec icône, lié par `aria-describedby`.
- Pilules de statut : une seule forme (`StatusBadge`), libellé toujours écrit.
- Alertes : fond teinté (succès `done-bg`, erreur `waiting-bg`, avertissement `lime-soft`, information `progress-bg`), icône dans une pastille blanche, libellé en gras (« Erreur : »…).
- Dialogues : panneau blanc, rayon 24 px, voile `ink/40`.
- **Interdits** : texte corail, vert anis ou gris de graphique (texte d'erreur : `danger`) ; texte blanc sur corail ou vert anis ; information portée par la couleur seule.
- **Logo** : aucun dans l'admin (E61) : ni « T », ni texte de marque, ni substitut, nulle part (barre, panneau mobile, pages sans session, 404, erreur, états vides). Le favicon n'est pas concerné.

**Motion (E61)**, dans `admin.css` (CSS et keyframes, aucune bibliothèque) :

- N'animer que `transform`, `opacity` (et `stroke-dashoffset` pour l'anneau) ; la couleur du contour et de l'anneau des champs passe en 150 ms.
- Entrées seulement, en `animation-fill-mode: backwards` : l'état final est l'état normal de la page, lisible sans JavaScript.
- 600 ms au plus, sauf le tracé de l'anneau (800 ms). Aucune boucle infinie, sauf le balayage des squelettes (1,6 s).
- Toute animation se déclare dans le bloc `@media (prefers-reduced-motion: no-preference)` d'`admin.css` ; tout déplacement ou toute échelle au survol ou au clic porte `motion-safe:`. Pas de classe `animate-*`. Vérifié par `components/admin/motion.test.ts`.
- Classes : `admin-page` (entrée de page, 250 ms), `admin-stagger` + `--admin-order` (cartes, 300 ms, 60 ms d'écart), `admin-bar` (barres, 600 ms, 50 ms), `admin-ring-draw` (anneau, 800 ms), `admin-alert` (alertes et notifications, 250 ms), `admin-dialog` et `admin-drawer` (dialogues et panneau mobile, 200 ms), `admin-menu` (menu du compte, 200 ms), `admin-rows` (lignes de tableau, 30 ms d'écart, 10 lignes), `admin-skeleton` (balayage). Boutons : soulèvement de 1 px et échelle 0,98 (150 ms). Indicateur de navigation : glissement de 250 ms. Pastilles de statut : aucune animation.
- Sous `prefers-reduced-motion: reduce` : aucun déplacement ni échelle, graphiques dans leur état final, squelettes statiques (filet global : durées ramenées à 0,01 ms).

## Site public (refonte du 23 décembre 2026)

Idée directrice : un réseau de neurones 3D, traversé par un signal de l'entrée vers la sortie, qui change d'architecture d'une section et d'une page à l'autre. Palette déclarée dans `@theme` de `app/(site)/site.css` (`--color-*: initial`), ratios vérifiés par `components/site/palette.test.ts`. Aucune autre couleur sans validation : la couleur vient des contenus.

| Rôle                                      | Jeton      | Hex       |
| ----------------------------------------- | ---------- | --------- |
| Fond                                      | `mist`     | `#eceef0` |
| Texte, boutons, section « Projets », focus | `ink`     | `#0a0b0d` |
| Panneaux sur fond noir                    | `graphite` | `#1b1e22` |
| Texte secondaire sur clair                | `steel`    | `#555b63` |
| Texte secondaire sur noir                 | `ash`      | `#a7adb5` |
| Filets décoratifs                         | `chrome`   | `#c3c8ce` |
| Tuiles, cadres, texte sur noir            | `white`    | `#ffffff` |

- **Interdits** : `ash` ou `chrome` en texte sur clair, `steel` sur noir, tout accent coloré dans l'interface.
- **Police** : Geologica (`next/font`, variable, axe `SHRP`), variable `--font-geologica` posée sur `.site-root` (d'où `@theme inline`). Classes `site-display` (grand titre) et `site-title` (titres).
- **Formes** : coins taillés (`site-cut`, `site-cut-small`), boutons en pilule (`site-button` et `-solid`, `-line`, `-light`), section noire à bord taillé (`site-obsidian`).
- **Réseau** (`components/site/network/`) : WebGL2 natif, **aucune bibliothèque 3D ni d'animation**. Un seul canvas fixe, monté par le layout (`NetworkStage`) ; une page ou une section lui donne une place et une architecture avec `<NetworkSlot formation="…">` : `brain` (accueil), `model` (contact), `convolution` (projets), `sequence` (parcours), `mesh` (orbite des technologies), `graph` (compétences), `attention` (articles), `portrait` (À propos et `/profil`, voir plus bas), `halo` (couronne autour de la photo, repli du portrait), `broken` (404). **Pas de socle** (retiré à la demande de Taoufik, 24 décembre 2026). Formations construites dans un worker (`builder.worker.ts`), à partir de modules purs et testés (`draft.ts`, `brain.ts`, `formations.ts` : 16 384 neurones, 20 000 liaisons au plus, orientées dans le sens du signal), puis envoyées une fois à la carte graphique : positions, passages, signal et pointeur sont calculés par les nuanceurs (`shaders.ts`), jamais neurone par neurone en JavaScript. En pause hors écran ou sous un bloc `data-network-cover` ; image fixe sous réduction des mouvements ; `public/defaults/network.webp` sans WebGL ou sans JavaScript (à régénérer si `brain` change).
- **Titre de l'accueil écrit en neurones** (demande de Taoufik, 24 décembre 2026 ; `titleStage.ts`, `lettering.ts`, `axons.ts`) : le texte HTML (`.hero-block`) reste la source de la mise en page, le repli et le contenu lu par les moteurs de recherche ; le canevas mesure sa place réelle (perspective CSS comprise), dessine les mêmes lettres à l'encre par-dessus, puis masque le texte (`data-network-written`) et l'encre se défait en neurones, reliés au cerveau par des fibres. À chaque passage, le signal sort du cerveau et traverse les lettres ; au défilement, elles rentrent dans le cerveau. Les tracés viennent de `glyphs.ts` (Geologica, graisse 820, `SHRP` 100, capitales latines) : à extraire à nouveau si la police, la graisse, l'approche ou l'interligne de `.hero-block` change ; un caractère sans tracé laisse le texte affiché.
- **Portrait en neurones** (demande de Taoufik, 24 décembre 2026 ; `<NetworkPortrait>` dans `NetworkSlot.tsx`, `portraitStage.ts`, `portrait.ts`, `contours.ts`) : le réseau redessine la photo du profil, il n'est plus derrière elle. La photo est lue dans le navigateur par l'optimiseur d'images du site (même origine, donc pixels lisibles) et n'est jamais envoyée ailleurs ; `buildPortrait` (module pur, testé, dans le worker) détoure la personne, cadre le buste, répartit les neurones du visage selon l'ombre, trace le costume en lignes et suit la monture des lunettes. La vraie photo reste dans la page (texte alternatif), masquée par `data-network-written` seulement quand le portrait est prêt ; sinon elle reste visible avec la couronne `halo`. Signal et pointeur y sont atténués (`PULSES`, `TOUCHES`) pour garder le visage lisible.
- **Défilement** (`SmoothScroll.tsx`, calculs dans `glide.ts`) : molette et ancres de la page lissées ; doigt, clavier et barre de défilement natifs ; inactif sous réduction des mouvements. Il partage une seule boucle avec le réseau (`frame.ts`, défilement d'abord) : ne pas ouvrir d'autre `requestAnimationFrame` permanent. Pour garder la fluidité : **pas de `filter`, de `backdrop-filter`, de `mix-blend-mode`, ni de `clip-path` sur un bloc dont le contenu bouge au défilement** (le bloc noir porte sa découpe sur un `::before`).
- **Empilement** : fond (`z -1`), grands titres, canvas (`z 1`), textes et cartes (`z-[2]`), section noire (3), barre (40). Une section ne doit pas créer de contexte d'empilement, sinon le réseau ne passe plus entre le titre et le texte.
- **Image manquante** : dessin de réseau tiré du slug (`NetworkArt.tsx`), par `SiteImage`. `public/defaults/image.svg` (`DEFAULT_IMAGE_SRC`) reste l'image par défaut des métadonnées. Exception : les pages de détail d'un article et d'un projet n'affichent aucune image quand il n'y en a pas (image absente aussi du JSON-LD de l'article).
- **Icône d'onglet** : `app/(site)/icon.svg` pour le site public ; `app/icon.svg` reste celle de l'admin.
- Pages gardées en cache (`revalidate = 3600` en repli) et invalidées par l'admin (`revalidatePublic`, E64).
- **Motion** (`site.css`, vérifié par `components/site/motion.test.ts`) : keyframes sur `transform`, `opacity`, `clip-path` et `--spin` (angle de l'orbite) seulement ; entrées en `backwards`, 1200 ms au plus ; gestes 900 ms au plus ; aucune boucle infinie en CSS (seul le réseau bouge en continu) ; tout sous `@media (prefers-reduced-motion: no-preference)` ; pas de classe `animate-*`. Les mouvements liés au défilement sont sous `@supports (animation-timeline: view())`, sans durée.
- **Apparitions** : `components/site/SiteMotion.tsx` passe les éléments `data-reveal` (`data-kind="cut"` pour un cadre, `"line"` pour un filet) encore sous l'écran à « pending », puis « shown ». Rien n'est masqué sans JavaScript ni sous réduction. `data-glint` : reflet sous le pointeur.
- **Accueil en une page (E66)** : grand titre = titre professionnel du profil (repli « Portfolio »), partagé en deux blocs par `components/site/title.ts`, puis sections À propos, Projets, Parcours, Compétences, Articles, Contact (`components/site/home/`). Toute nouvelle donnée affichée sur l'accueil doit invalider `/` (`PUBLIC_PATHS`).
- **Navigation par ancres (E67)** : la barre et le pied de page ne contiennent que les ancres des sections de l'accueil (`components/site/links.ts` : `/#a-propos`, `/#projets`, `/#parcours`, `/#competences`, `/#articles`, `/#contact`), depuis toute page ; **aucun lien de navigation direct vers une page complète**. Chaque section montre un aperçu (`PREVIEW` dans `components/site/home/Sections.tsx` : 3 projets, 2 formations, 6 technologies, 3 articles ; la liste des compétences n'est que sur `/competences`) et se termine par « Voir plus », accès à `/profil`, `/projets`, `/formations`, `/competences`, `/articles` ; une page de détail a son lien de retour vers sa liste et un lien vers le contenu suivant. Toutes les sections sont toujours rendues (état vide sinon). Vérifié par `components/site/links.test.ts`.

## Commandes

Tous les scripts de `package.json` sont opérationnels. `pnpm db:reset` détruit la base locale : seulement avec l'accord explicite de Taoufik (E32). `pnpm mail:test` envoie de vrais e-mails à `ADMIN_EMAIL` : seulement sur demande de Taoufik.

- Base locale : service Windows `postgresql-x64-18`, démarré automatiquement (sinon `Start-Service postgresql-x64-18` dans un terminal administrateur)
- Installer les dépendances : `pnpm install`
- Lancer le projet : `pnpm dev`
- Lint : `pnpm lint`
- Types : `pnpm typecheck`
- Tests : `pnpm test`
- Build : `pnpm build`
- Migrations (développement) : `pnpm db:migrate` (`prisma migrate dev`)
- Rejouer les migrations sur base vide : `pnpm db:reset`
- Seed (compte admin) : `pnpm db:seed`
- Buckets de stockage : `pnpm storage:setup`
- E-mails de test (SMTP réel, jeton factice) : `pnpm mail:test`
- Production (étape 17 seulement, par Taoufik, `.env.production` requis) : `pnpm db:deploy:prod --confirm-production` (migrations), `pnpm db:status:prod --confirm-production` (état), `pnpm db:seed:prod --confirm-production` (seed), `pnpm storage:setup:prod --confirm-production` (buckets)

## Méthode de travail

- À chaque reprise : lire `README.md` et ce fichier, puis `git log` et `git status` (du travail non commité peut venir d'une autre session : ne jamais l'écraser).
- Avant une modification qui n'est pas une correction évidente : proposer ce qui va être fait et attendre la validation de Taoufik.
- Vérifier chaque changement : `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, tous au vert.
- Tenir `README.md` et ce fichier à jour quand une fonctionnalité, une commande ou une règle change. Pas de nouveau document de suivi sans demande de Taoufik.
- Une nouvelle décision qui contredit une règle de ce fichier est signalée à Taoufik avant d'être appliquée.
