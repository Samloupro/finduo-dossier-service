# finduo-dossier-service — Coolify

Conteneur Node qui réunit la compression des pièces et la fusion du dossier complet.
Le code vient du dépôt privé `Samloupro/finduo-crm` (dossier `service-dossier/`), copié ici
pour être cloné sans clé GitHub par Coolify.

## Routes (POST, JSON)

| Route | Corps | Effet |
| --- | --- | --- |
| `/compress` | `{ dossierId, dryRun?, force?, dpi?, quality? }` | Recompresse les PDF scans des pièces du dossier (200 dpi, JPEG 0,8). `dryRun: false` pour agir ; par défaut simulation. |
| `/merge` | `{ dossierId, linkOnly? }` | Assemble le dossier et le range dans la pièce « Dossier fusionné » de la rubrique « Documents Mandat ». `linkOnly: true` rend le lien existant. |
| `/process` | `{ dossierId, dryRun?, force?, dpi?, quality? }` | Compression puis fusion dans le même appel. |
| `GET /health` | — | Contrôle de vie. |

Toutes les routes métier exigent deux en-têtes :

```
X-Service-Token: <SERVICE_TOKEN>
Authorization: Bearer <jeton Supabase de l'utilisateur>
```

## Variables d'environnement

- `SUPABASE_URL`, `SUPABASE_ANON_KEY` : les mêmes que le Worker.
- `SERVICE_TOKEN` : chaîne aléatoire longue (`openssl rand -hex 32`), partagée avec le client appelant.

## Déploiement sur Coolify

1. Nouvelle ressource → **Public Repository** → URL `https://github.com/Samloupro/finduo-dossier-service`.
2. Build pack **Dockerfile**, chemin `/service-dossier/Dockerfile`, base `./`, port 8787, branche `main`.
3. Variables ci-dessus ; domaine HTTPS (par exemple `finduo-dossier.169.58.34.116.sslip.io`).
4. Test : `curl -s https://<domaine>/health`.

## Comportement de la compression

- Un PDF natif (texte par page) n'est jamais rasterisé, même avec `force: true`.
- Sans `force`, la règle `documents/shared/pdf-weight.mjs` décide : scan sans texte au-delà de 600 Ko/page seulement.
- Avec `force: true`, un scan est recompressé quel que soit son poids par page, si le gain dépasse 25 %.
- L'original est sauvegardé dans le bucket sous `_originaux/<chemin>` avant remplacement au même chemin ; pour une pièce de bibliothèque client, l'ancienne version devient inactive et une nouvelle version active est créée.
- L'extraction indexée (`document_extractions`) du fichier est purgée pour forcer sa relecture.
- La pièce « Dossier fusionné » elle-même n'est jamais recompressée.
