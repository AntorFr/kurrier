# Status — kurrier (fork local)

> MàJ : 2026-12-29

**État :** **`v4.0.0-antor.3` EN PROD** (tantive/tools, déployée le 16/09 ; antor.2 depuis le 04/09). Fork remis à
niveau sur upstream v4 (113 commits absorbés), migrations 001→009 appliquées, webmail OK
(`/` → 302 vers `/en/auth/login`, login 200), les 4 boucles IMAP temps réel tournent.

**Le correctif principal est vérifié en prod :** `mailbox_sync.synced_at` est passé du
**14/08** (figé depuis des semaines) à l'heure du déploiement. Avant, un redémarrage
relançait bien l'IDLE mais ne rattrapait rien — la boîte restait aveugle jusqu'au message
suivant. C'était la cause de la panne : mails du 21 et 22/08 devenus visibles seulement le
02/09, quand un nouveau mail a enfin déclenché un delta-fetch.

**Ce que le rebase a changé :**
- Nos 3 PR (#501 OIDC générique, #502 provisioning, #503 clé admin) sont **dans upstream**.
- Abandonnés au profit d'upstream : `resolveWorkspaceRedirectUrl` (→ `getDefaultWorkspacePath`,
  lecture seule et résout l'identité par défaut), la recherche du dossier Sent dans
  `email-renderer` (plus consommée, et elle redéclarait `params`), le composant mobile de
  liste et la page racine non localisée (supprimés en amont).
- Reconduits sur la base upstream : bouton **Archiver** (barre + ligne, adapté à l'i18n et à
  la sélection d'upstream), masquage optimiste scopé au dossier source, `ThreadSlotGuard`,
  gate de la liste sur `usePathname`, suite e2e, workflow fork-images.

**☠️ Piège de bascule — migrations renumérotées (fait, à connaître pour un DR) :**
notre ancienne `005` (regroupement de conversations) est devenue **`009`**, upstream ayant sa
propre `005` (`provider_kind 'inbound'`) + `006`/`007` (JMAP)/`008`. Le bootstrap
(`db/init/db-bootstrap.sh`) suit le **nom de fichier** : il a fallu
`DELETE FROM public.migrations WHERE version='005_migration';` **avant** le déploiement, sinon
`005`→`008` étaient sautées. Fait le 04/09, les 9 migrations sont appliquées. Backup préalable :
`~/Dev/tmp/kurrier-pre-v4-20260904.dump` (pg_dump -Fc, 943 Ko, 627 entrées, vérifié).

**☠️ Piège d'image — nodemailer 9 casse le worker (corrigé dans `apps/worker/Dockerfile`) :**
depuis le passage upstream de nodemailer `^7` à `^9`, le tracing des externals de Nitro copie
le paquet **sans son point d'entrée** (`lib/nodemailer.js` absent de
`.output/server/node_modules/.nitro/nodemailer@9.0.6/`), et le symlink laissé à côté **masque**
la copie complète que `pnpm install --prod` pose dans `/app/node_modules`. Le worker meurt au
démarrage en `ERR_MODULE_NOT_FOUND`. `antor.1` était donc inutilisable ; `antor.2` supprime la
copie tronquée à la construction. **Même Dockerfile qu'upstream → leurs images worker v4 ont
le même défaut.** Contrôle utile sur une image : comparer le `main` de chaque paquet de
`.output/server/node_modules/.nitro/*/` avec les fichiers réellement présents. `form-data` est
tronqué pareil mais **inerte** (il l'était déjà en v3.2.1, qui a tourné des semaines) ;
`entities` est tronqué sans copie de secours — à surveiller.

**☠️ Piège v4 — le retour du login SSO figé à la construction de l'image (antor.3, 16/09) :**
tout login SSO repartait vers `http://localhost:3000/auth/login`. La route
`/api/auth/oidc/generic/callback` n'était **pas exécutée** : upstream a activé
`cacheComponents` (#599), et Next prérend une route GET qui répond **avant** de toucher à une
donnée de requête. À la construction il n'y a pas de config OIDC, donc notre sortie « pas
configuré » gagnait — et `request.url` n'était pas lu non plus, `WEB_URL` étant défini
(`process.env.WEB_URL || request.url` court-circuite). Next a gravé la redirection vers le
`WEB_URL` par défaut du Dockerfile. La route Google y échappe : elle lit les cookies dès sa
première ligne. Correctif : `await connection()` en tête (préféré au simple réordonnancement,
qui laisse le comportement dépendre de l'ordre des lignes). Upstream : issue #652, PR #653
(branche `fix/oidc-callback-prerender`, rebasée sur `main`).

Contrôle sur une image : `Object.keys(prerender-manifest.json.routes)` ne doit contenir
**aucune** route `/api`, et `.next/server/app/api/auth/oidc/generic/callback.meta` ne doit pas
exister. En prod, la bonne réponse est un 307 vers `$WEB_URL/auth/login` **sans**
`x-nextjs-cache: HIT`. ⚠️ **Invisible en `pnpm run dev`** (le serveur de dev ne prérend pas) :
la suite e2e passe des deux côtés, elle ne peut pas attraper cette classe de bug — il faudrait
la faire tourner contre une build de production.

**`v4.0.0-antor.4` (29/12) — deux correctifs :**
- **« No workspace selected » sur toutes les pages** : le cookie `session` vivait 30 jours, les
  cookies `workspace*` n'avaient pas d'expiration et disparaissaient à la fermeture du navigateur ;
  la page de login renvoyait alors vers la page en erreur. Même durée désormais, et `proxy.ts`
  passe par `/api/workspace/restore` s'ils manquent. Upstream : issue #549, toujours ouverte.
- **Worker muet, un cœur à 100 %** : `client.idle()` rend la main aussitôt si imapflow est déjà en
  IDLE (auto-idle à 15 s pendant un rattrapage lent) ; la boucle affamait Node et figeait les
  4 boîtes. Pause de 1 s, reprise d'upstream (0066f13) : à abandonner au prochain rebase.

**Prochaines étapes :**
- [ ] PR upstream : cookies d'espace de travail (issue #549)
- [ ] PR upstream : rattrapage IMAP au démarrage du temps réel (le bug est intact dans `main`)
- [ ] PR upstream : `Dockerfile` worker / nodemailer 9 — leur image v4 ne démarre pas non plus
- [ ] PR upstream : liste masquée par `useParams` dans `webmail-list.tsx` (slot parallèle retenu)
- [ ] Suite e2e **non rejouée** sur cette v4 (le gate CI typecheck, lui, est vert) — à monter
      avant le prochain saut de version, **et à faire tourner contre une build de prod**
      (le bug SSO d'antor.3 était invisible en dev)
- [x] Login SSO re-testé par l'utilisateur le 16/09 (après antor.3) — OK
- [ ] L'utilisateur re-teste : bouton Archiver, arrivée d'un nouveau mail
- [ ] La landing page racine d'upstream rend la règle Traefik `kurrier-root-to-login`
      optionnelle — à retirer si on préfère la landing
- [ ] PR upstream restante du backlog : fixes création de dossier (branche `feat/archive-button`)
