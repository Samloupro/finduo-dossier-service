# finduo-dossier-service

Service Coolify du dossier complet FinDuo : **compression** des pièces scannées,
**fusion** du PDF complet (sommaire, pagination, rangé dans la pièce « Dossier fusionné »
de la rubrique « Documents Mandat ») et **enchaînement** des deux.

Code dérivé du dépôt privé `Samloupro/finduo-crm` (dossier `service-dossier/`), publié ici
pour être déployé sans clé GitHub. Les règles métier restent celles du dépôt principal.

## Routes

| Route | Corps | Effet |
| --- | --- | --- |
| `POST /compress` | `{ dossierId, dryRun?, force?, dpi?, quality? }` | Recompresse les PDF scans du dossier ; simulation par défaut (`dryRun: true`). |
| `POST /merge` | `{ dossierId, linkOnly? }` | Assemble le PDF et le range dans « Dossier fusionné » ; renvoie un lien signé. |
| `POST /process` | `{ dossierId, dryRun?, force?, dpi?, quality? }` | Compression puis fusion dans le même appel. |
| `GET /health` | — | Contrôle de vie. |

En-têtes obligatoires sur les routes métier : `X-Service-Token: <SERVICE_TOKEN>` et
`Authorization: Bearer <jeton Supabase de l'utilisateur>`.

## Variables d'environnement

- `SERVICE_TOKEN` : chaîne aléatoire longue (`openssl rand -hex 32`), à saisir dans Coolify.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY` : mêmes valeurs que le Worker FinDuo.
- `PORT` : facultatif, `8787` par défaut.

## Déploiement (Coolify)

- Source : **Public Repository** → `https://github.com/Samloupro/finduo-dossier-service`, branche `main`.
- Build pack : **Dockerfile**, chemin `/service-dossier/Dockerfile`, base `./`, port `8787`.
- Domaine : `https://finduo-dossier.169.58.34.116.sslip.io` (ou le tien).

## Développement local

```bash
npm ci
npm start
```

Voir `service-dossier/README.md` pour le détail de la compression
(200 dpi JPEG 0,8, PDF natifs intacts, original conservé sous `_originaux/`,
purge de l'extraction indexée).
