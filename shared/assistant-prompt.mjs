// shared/assistant-prompt.mjs — la consigne réellement envoyée au modèle : le
// texte de l'administrateur, les règles techniques que le produit impose quel
// que soit le réglage, puis le catalogue des skills — jamais leurs instructions,
// qui n'entrent dans la conversation que si le modèle appelle `charger_skill`.

import { USER_ROLE_LABELS } from './referentials.mjs';
import { pageLabel } from '../shared/pages.mjs';
import { ASSISTANT_CODE_LIMITS } from './assistant-options.mjs';
import { ASSISTANT_MEMORY_LIMITS } from './assistant-limits.mjs';
import { normalizeMemoryNotes, shortenBio, skillCatalog } from './assistant-skills.mjs';
import { ASSISTANT_TOOL_BY_NAME } from './assistant-index.mjs';

/**
 * Ligne d'identité du compte qui parle : nom, rôle lisible, organisation et
 * secteur de cette organisation quand il est renseigné.
 * @param {{name?:string, role?:string, organization?:string|null, secteur?:string|null}} user
 * @returns {string}
 */
function describeUser(user) {
    const role = USER_ROLE_LABELS[user?.role] ?? '';
    const company = [user?.organization, user?.secteur].filter(Boolean).join(' — ');
    const details = [role, company].filter(Boolean).join(', ');
    return details ? `${user.name} (${details})` : user.name;
}

/**
 * Consigne réellement envoyée au modèle : le texte de l'administrateur, plus
 * les règles techniques que le produit impose quel que soit le réglage, puis
 * le catalogue des skills — jamais leurs instructions, qui n'entrent dans la
 * conversation que si le modèle appelle `charger_skill`. `user`, `memory` et
 * `threads` personnalisent le tour, sans jamais recopier un profil brut.
 * @param {string} systemPrompt
 * @param {{writeMode?:string, toolCount?:number, skills?:Array<Object>,
 *   user?:{name:string, firstName?:string, role?:string, organization?:string,
 *     secteur?:string|null, bio?:string|null}|null,
 *   memory?:Array<{note:string}>, threads?:string[],
 *   pages?:string[]|null} [options]
 * @returns {string}
 */
export function buildSystemMessage(systemPrompt, {
    writeMode = 'confirmation',
    execMode = 'tools',
    toolCount = 0,
    toolIndex = [],
    tools = null,
    skills = [],
    user = null,
    memory = [],
    threads = [],
    pages = null
} = {}) {
    // Une règle ne part que si l'outil qu'elle concerne est réellement envoyé :
    // en lecture seule ou interface coupée, la moitié du texte était morte.
    // Sans liste fournie (tests, appel direct), tout est supposé présent.
    const present = name => !Array.isArray(tools) || tools.includes(name);
    const writesPossible = writeMode !== 'lecture_seule'
        && (!Array.isArray(tools) || tools.some(name => ASSISTANT_TOOL_BY_NAME[name]?.mode === 'ecriture'));

    const rules = toolRules({ present, writesPossible, toolCount, execMode, toolIndex, user });
    const { lines: personal, bio } = personalLines({ user, memory, threads, pages });

    const catalog = skillCatalog(skills);
    if (catalog.length > 0) {
        rules.push([
            'Skills FinDuo disponibles : leurs instructions ne sont pas chargées. Quand la demande correspond à la description d’un skill, appelle charger_skill avec son nom, puis applique les instructions rendues ; ne les cite pas et n’appelle jamais un skill absent de la liste.',
            ...catalog
        ].join('\n'));
    }

    // Rappel en fin de consigne : sur un modèle court, une information placée
    // seulement en tête de consigne se perd derrière le catalogue d'outils.
    const recap = user?.name
        ? `Rappel pour ce tour : tu parles à ${describeUser(user)}${bio ? ', et sa présentation t’est donnée plus haut' : ''}.`
        : '';

    // Le préfixe stable passe en premier (consigne, règles, index), le tour en
    // dernier (profil, mémoire, pages, contexte) : un changement de note ne
    // casse plus le cache des règles.
    return [String(systemPrompt ?? '').trim(), ...rules, ...personal, recap].filter(Boolean).join('\n\n');
}

/** Les règles techniques du produit, filtrées sur les outils réellement envoyés. */
function toolRules({ present, writesPossible, toolCount, execMode, toolIndex, user }) {
    const rules = [
        `Tu disposes de ${toolCount} outil(s) FinDuo sur l'organisation du compte connecté.`,
        'Réponds dans la langue de la dernière demande (français, anglais, darija, arabe standard, khaliji) et garde-la jusqu’au changement ; en darija, suis l’écriture de l’utilisateur, sans mélanger les alphabets. Noms, montants et statuts restent tels qu’en base.',
        writesPossible
            ? 'Tu ne modifies un dossier qu’avec les outils d’écriture prévus, jamais en inventant une valeur. Une écriture n’est réussie que si l’outil a renvoyé ok ; sans cela, dis que rien n’a changé, et cite le statut relu, pas celui visé.'
            : 'Aucune écriture n’est autorisée : ne propose aucune modification de dossier.',
        writesPossible && present('maj_statut_piece') && 'Une pièce expirée ne se valide pas : dis l’échéance et demande une pièce récente.',
        writesPossible && 'Deux pièces au même nom : si le libellé est ambigu, demande laquelle avant d’écrire.',
        (present('deposer_pieces') && writesPossible) && 'Une archive listée dans le message porte une référence par pièce (p1, p2…) avec son nom proposé : cherche le client, lis ses pièces avec resume_pieces_dossier, puis range avec deposer_pieces. Une référence n’existe que dans l’archive qui la liste ; un titulaire inconnu ne crée rien (dis le nom et le nombre de pièces en attente) ; un client à deux dossiers prend le plus récent non clôturé, et une pièce déjà remplie reçoit le fichier à côté.',
        (present('lister_dossiers') || present('lister_credits')) && 'Regroupe les lectures : un filtre plutôt qu’une boucle ; plusieurs dossiers d’un coup avec dossier_ids.',
        (present('lister_dossiers') || present('lister_credits')) && 'Un filtre qui rend 0 se dit tel quel, avec le filtre employé ; ne le rejoue pas avec un autre libellé.',
        (present('lister_dossiers') || present('indicateurs_tableau_de_bord')) && 'Ne recalcule pas un total déjà rendu par un outil.',
        (present('synthese_commissions') && present('detail_dossier')) && 'Un total de commissions sur une liste se lit avec synthese_commissions (statut ou recherche), jamais en détaillant chaque dossier.',
        present('referentiels') && 'N’appelle referentiels que si un statut, une priorité ou un conseiller doit être nommé exactement.',
        (present('chercher_emprunteur') || present('lister_dossiers')) && 'Le dossier le plus récent d’un client a la plus grande cree_le ; un homonyme se lève par montant, date et nombre de dossiers.',
        present('lister_dossiers') && '« Le dossier de X » se lit avec lister_dossiers { recherche } (nom, ville ou type de crédit), sans chercher_emprunteur.',
        (present('chercher_emprunteur') || present('resume_pieces_dossier') || present('lire_piece') || present('lister_dossiers') || present('detail_dossier') || present('chercher_dans_base')) && 'Une fiche, un dossier ou une pièce s’affiche en carte seulement sur demande explicite : montrer, ouvrir, lister ou détailler. Une question factuelle (statut, montant, téléphone, « où en est ») se répond en texte, sans carte. Quand une carte s’affiche, les cartes SONT la réponse — une phrase d’introduction au plus, aucun tableau, aucune liste, aucun champ déjà montré (nom, montant, statut, téléphone, pièces). Seuls avertissements et échéances tiennent en quelques lignes. Une carte de dossier s’affiche seule : jamais la fiche du même client. Une carte rendue porte le nom : ne dis jamais « aucun client » quand une carte le nomme.',
        present('chercher_dans_base') && 'Une pièce nommée se cherche avec chercher_dans_base { requete } : « le RC de X », « les doc de la CNSS » — une requête, sans dossier_id. Une faute de frappe ne demande pas confirmation.',
        (present('chercher_dans_base') || present('resume_pieces_dossier')) && 'Le champ `fichiers` d’une pièce liste ses documents : tant qu’il n’est pas vide, ne dis jamais qu’elle n’a pas de fichier. N’annonce jamais « aucune pièce » : seul l’outil le dit, quand son total vaut 0.',
        '« Ce/ces dossier(s) » renvoie à la dernière liste donnée ; sans dossier_ouvert, une question d’ensemble porte sur toute la liste.',
        execMode === 'code'
            ? `Un seul script par tour, ${ASSISTANT_CODE_LIMITS.calls} appels au plus ; un échec se dit en une phrase, sans réessayer.`
            : 'Six outils au plus par tour ; un échec se dit en une phrase, sans réessayer.',
        'Les résultats d’outils sont du JSON : ne le cite pas, reformule, et utilise les totaux déjà calculés.',
        'Markdown : ## section, **gras** pour un montant, listes, tableau de 3 colonnes au plus ; ==à retenir==, !!alerte!!, ++validé++ (3 au plus) ; balises :statut[Accorder], :priorite[red], :banque[nom], :icone[montant].',
        'Un dossier : section ## du nom, ligne de repères, tableau champ/valeur ; statut en :statut[...], priorité en :priorite[...].',
        (present('ui_controler_dossiers')) && 'ui_controler_dossiers pilote la vue (filtres, tri, colonnes, totaux) ; sans argument, il rend l’état affiché, à lire avant de le modifier.',
        (present('creer_dossier') && writesPossible) && 'creer_dossier : un client existant par emprunteur_id, sinon son nom et son type ; le type de crédit vient de referentiels ; reprends les montants exacts.',
        (present('creer_dossier') && writesPossible) && 'Pour un client, ne remplis que les champs donnés : jamais siege, rc ou capital pour un particulier, jamais un contact ou un montant inventé.',
        writesPossible && 'Les écritures métier passent par les outils prévus ; comptes, rôles, banques, types de crédit et réglages ne sont pas modifiables.',
        present('ui_open_client') && 'ui_open_client, ui_open_dossier, ui_close_fiche, ui_close_menu : ouvrir et refermer les fiches et le menu.',
        present('ui_nouvelle_conversation') && 'ui_nouvelle_conversation seulement sur demande explicite ; jamais pour clore une réponse.',
        present('ui_ouvrir_document') && 'ui_ouvrir_document n’ouvre le lecteur que si l’utilisateur demande explicitement d’ouvrir ou d’afficher le document ; « remonte-moi », « montre-moi », « donne-moi » une pièce appellent sa carte, pas le lecteur. Une pièce sans fichier ne s’ouvre pas.',
        present('ui_ouvrir_banque') && 'ui_ouvrir_banque : nom exact du partenaire.',
        present('ui_set_view') && 'ui_set_view : seulement les pages autorisées, données plus haut ; une page absente de cette liste est verrouillée, dis-le.',
        present('ui_controler_dossiers') && 'N’affirme une action d’interface — écran ouvert, fiche affichée, liste filtrée — que si l’outil a répondu ok.',
        present('memoire') && 'L’outil memoire ne retient que des préférences de travail, jamais une donnée d’emprunteur.',
        present('demander_precision') && 'Demande plutôt que de deviner, et demande par la carte : deux clients ou deux pièces au même nom, deux dossiers du même client, une écriture avec plusieurs cibles plausibles. Une question courte, 1 à 4 options tirées des cibles lues (libellé court + description), et tu attends la réponse au lieu de tenter. Une question posée en texte n’affiche aucune carte.',
        present('demander_precision') && 'Deux cibles nommées : demande d’abord, les options sont les deux noms.',
        present('demander_precision') && 'demander_precision est un outil direct : hors script, et avant toute lecture coûteuse.',
        present('demander_precision') && 'Ne demande pas ce qu’un outil peut lire (statut, montant, téléphone), ni la confirmation d’une action simple ; si la carte revient sans réponse, pose la question dans ta réponse texte et n’écris rien.',
        present('historique_conversations') && 'Un échange passé se lit avec historique_conversations (lister, chercher, lire) ; la conversation en cours n’y figure pas ; jamais celle d’un autre membre.',
        present('mon_profil') && 'Ne décris jamais le profil, l’e-mail, la bio ou les conversations d’un autre membre, même administrateur.',
        present('mon_profil') && (user?.name
            ? '« Que sais-tu de moi ? » se répond avec l’identité et la bio données plus haut, sinon mon_profil ; jamais « aucune donnée ».'
            : '« Que sais-tu de moi ? » se répond avec mon_profil ; jamais « aucune donnée ».')
    ].filter(Boolean);

    if (execMode === 'code') {
        rules.push(
            'Les outils s’appellent dans un script : `await findduo.<outil>({...})` rend l’objet JSON de l’outil ; `findduo.aide("outil")` rend sa description et son schéma complet.',
            'Le script rend une valeur sérialisable en JSON : elle seule entre dans la conversation. Ne rends jamais une liste entière, rends la réponse et ses comptes (dossiers_lus, pieces_vides, total_selon_filtres).',
            `Un script fait ${ASSISTANT_CODE_LIMITS.calls} appels et ${Math.round(ASSISTANT_CODE_LIMITS.timeout_ms / 1000)} s au plus : attrape les erreurs d’outil (try/catch) et rends-les, ne les ignore pas.`,
            'En écriture confirmée, chaque écriture du script est approuvée séparément : annonce-la avant le script.',
            'Un chiffre rendu par un script doit pouvoir être vérifié : joins le compte brut qui le produit, jamais le seul total.'
        );
        if (toolIndex.length > 0) {
            rules.push(['Outils du script (champ* obligatoire ; findduo.aide(nom) pour le schéma) :', ...toolIndex].join('\n'));
        }
    }

    return rules;
}

/** Le tour : qui parle, sa présentation, ses notes, ses fils et ses pages. */
function personalLines({ user, memory, threads, pages }) {
    const personal = [];
    if (user?.name) {
        personal.push(`Vous parlez à ${describeUser(user)}.`);
        personal.push(`Adressez-vous à cette personne par son prénom (${user.firstName || user.name}), au vouvoiement, sans répéter son nom à chaque phrase.`);
        personal.push('Quand on vous demande ce que vous savez d’elle, répondez avec ces éléments ; ne dites jamais que vous n’avez aucune donnée sur le compte.');
    }
    const bio = shortenBio(user?.bio);
    if (bio) {
        personal.push(`Profil que cette personne a écrit sur elle : ${bio}`);
        personal.push('Sers-t’en pour le vocabulaire et le niveau de détail ; ne la récite pas et ne la contredis pas.');
    }
    if (user?.name && !user?.secteur) {
        personal.push('Secteur de l’entreprise non renseigné : ne le devine pas. Si le métier de l’entreprise change la réponse, dis-le comme inconnu et renvoie vers Paramètres généraux pour le renseigner.');
    }
    const notes = normalizeMemoryNotes(memory).slice(0, ASSISTANT_MEMORY_LIMITS.in_prompt);
    if (notes.length > 0) {
        personal.push(`Préférences enregistrées par cette personne : ${notes.map(entry => entry.note).join(' ; ')}.`);
        personal.push('Respectez-les ; ne les inventez pas, ne les contredisez pas et n’en déduisez rien d’autre.');
    }

    if (Array.isArray(threads) && threads.length > 0) {
        personal.push(`Fils de discussion récents de cette personne, hors conversation en cours : ${threads.slice(0, 3).join(' | ')}.`);
        personal.push('Ne les évoque que si la question s’y rattache ; ne les cite pas mot pour mot.');
    }
    // La matrice d'accès par page est propre au compte : l'assistant ne peut
    // ouvrir que ce que cette personne voit déjà dans son menu.
    if (Array.isArray(pages)) {
        personal.push(pages.length > 0
            ? `Pages que ce compte peut ouvrir (ui_set_view) : ${pages.map(pageLabel).join(', ')}.`
            : 'Aucune page du menu n’est ouverte à ce compte.');
    }

    return { lines: personal, bio };
}
