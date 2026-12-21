// shared/referentials.mjs — vocabulaire métier unique du CRM.
//
// Ces valeurs sont écrites telles quelles dans Postgres et lues par l'app
// navigateur (app/) comme par le serveur MCP (mcp/). C'est la seule source :
// une valeur ajoutée ici doit être ajoutée à la contrainte SQL correspondante
// (supabase/migrations), jamais recopiée dans un fichier d'affichage.
//
// Le vocabulaire vit dans trois modules voisins, sans dépendance : ils sont
// chargés par le navigateur et par Node, donc pas d'import de `app/` ni de
// `mcp/`.
// Le vocabulaire est réparti par domaine dans les modules voisins ; ce fichier
// reste le seul point d'import du reste du code.

export * from './referentials-dossiers.mjs';
export * from './referentials-team.mjs';
export * from './referentials-documents.mjs';
