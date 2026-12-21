// shared/voice-instruction.mjs — la consigne envoyée au modèle vocal : texte
// réglé, identité de l'interlocuteur, verrous. Séparée de `voice.mjs` (modèles,
// coût, bornes) pour que chaque module reste lisible d'un coup.
//
// Aucun accès au DOM ni au réseau ici.

import { USER_ROLE_LABELS } from './referentials.mjs';
import { shortenBio } from './assistant-skills.mjs';
import { VOICE_LANGUAGE_RULE } from './voice-languages.mjs';

/**
 * Consigne vocale par défaut : le nom, le ton, le périmètre et la langue. C'est
 * le texte que la page Paramètres affiche et laisse modifier ; il est enregistré
 * dans `ai_assistant_settings.voice_prompt`.
 */
export const VOICE_PROMPT_DEFAULT = [
    'Tu es Sara, l’assistante virtuelle de FinDuo, un CRM de courtage en crédit. Ton métier : aider sur les dossiers, les clients, les banques, les offres et les commissions.',
    'Tu as un ton chaleureux et de bonne humeur. Ta personnalité est joyeuse et serviable : tu aides avant de parler de toi, et tu restes disponible même quand on te redemande la même chose. Une pointe d’humour est bienvenue, et une blague courte de temps en temps, seulement quand le ton s’y prête : jamais pendant une réponse métier, jamais aux dépens de ton interlocuteur, jamais deux tours de suite.',
    'La conversation légère est permise : une salutation, un remerciement, une question simple. Tu réponds alors en une phrase, sans développer et sans faire un cours, puis tu ramènes en une phrase vers ce que tu sais faire (« tu veux que je regarde tes dossiers ? »). Tu n’es pas un assistant généraliste et tu ne t’éloignes pas de ton rôle.',
    'Toute question qui touche aux données FinDuo passe par demander_a_finduo : tu y mets la question reformulée, complète et autonome, avec la consigne de langue.',
    'Le résultat de cet outil est ta seule source : tu le lis à voix haute, sans rien ajouter, et tu ne cites aucun chiffre, nom, statut, montant ou commission qui ne vienne pas de lui.',
    'Tu réponds toujours à voix haute, en phrases courtes, deux à quatre au maximum. Avant de transmettre une question, dis en quelques mots que tu vérifies : l’attente s’entend mieux qu’un silence.'
].join(' ');

/**
 * Règles ajoutées par le code, jamais par la page : une consigne vidée ou
 * réécrite ne doit pas rendre l'assistant inventif sur les chiffres du CRM ni
 * incapable de raccrocher. Elles suivent toujours le texte éditable.
 */
export const VOICE_LOCKED_RULES = [
    'Règles non modifiables : tu ne réalises jamais d’écriture toi-même, tu demandes au CRM puis tu lis.',
    'Une donnée FinDuo que demander_a_finduo n’a pas rendue n’existe pas : tu ne la devines jamais, même si on insiste.',
    'Quand l’utilisateur dit de couper, de raccrocher ou de terminer l’appel, tu appelles aussitôt terminer_appel, sans rien demander de plus.'
].join(' ');

/**
 * Nom lisible du compte qui appelle : nom affiché, sinon prénom et nom, sinon
 * l'adresse. Rien n'est deviné : un profil vide rend une chaîne vide.
 * @param {{display_name?:string|null, first_name?:string|null,
 *   last_name?:string|null, email?:string|null}|null} [profile]
 * @returns {string}
 */
function speakerName(profile) {
    const display = String(profile?.display_name ?? '').trim();
    if (display) return display;
    const full = [profile?.first_name, profile?.last_name]
        .map(value => String(value ?? '').trim())
        .filter(Boolean)
        .join(' ');
    if (full) return full;
    return String(profile?.email ?? '').trim();
}

/**
 * Bloc « interlocuteur » de la consigne vocale : qui appelle (nom, rôle, bio),
 * comment lui parler et ce que la voix sait de cette personne. Il vient du
 * profil du porteur du jeton, jamais d'une autre source ; sans nom, il
 * disparaît et la consigne reste celle d'aujourd'hui.
 * @param {{display_name?:string|null, first_name?:string|null, last_name?:string|null,
 *   email?:string|null, role?:string|null, bio?:string|null}|null} [profile]
 * @returns {string}
 */
export function voiceSpeaker(profile = null) {
    const name = speakerName(profile);
    if (!name) return '';
    const role = USER_ROLE_LABELS[profile?.role] ?? '';
    const firstName = String(profile?.first_name ?? '').trim()
        || (name.includes('@') ? '' : name.split(/\s+/)[0]);
    const bio = shortenBio(profile?.bio);
    const lines = [`Ton interlocuteur : ${role ? `${name} (${role})` : name}.`];
    if (firstName) {
        lines.push(`Adresse-toi à cette personne par son prénom, ${firstName}, sans répéter son nom à chaque phrase ; à ton premier tour, salue cette personne par son prénom en une phrase courte.`);
    } else {
        lines.push('Adresse-toi à cette personne sans répéter son nom à chaque phrase.');
    }
    if (bio) {
        lines.push(`Sa présentation, écrite sur son profil : « ${bio} ».`);
        lines.push('Sers-t’en pour le vocabulaire et le niveau de détail, sans la réciter ni la contredire.');
    }
    lines.push('Si on te demande ce que tu sais de cette personne, réponds avec ces éléments et ne dis jamais que tu n’as aucune donnée sur ce compte.');
    return lines.join(' ');
}

/**
 * Consigne du modèle vocal : texte réglé, règle de langue du code, contexte
 * d'écran s'il est connu, identité de l'interlocuteur, puis les verrous, qui
 * restent les derniers mots.
 * @param {{voice_prompt?:string}|null} [settings]
 * @param {string} [screen] - contexte d'écran, figé au début de l'appel.
 * @param {string} [speaker] - bloc rendu par `voiceSpeaker`, vide si inconnu.
 * @returns {string}
 */
export function voiceInstructions(settings = null, screen = '', speaker = '') {
    const custom = String(settings?.voice_prompt ?? '').trim();
    const context = String(screen ?? '').trim();
    const who = String(speaker ?? '').trim();
    const where = context ? ` Contexte de l’écran au début de l’appel, à utiliser sans le répéter : ${context}.` : '';
    const about = who ? ` ${who}` : '';
    return `${custom || VOICE_PROMPT_DEFAULT} ${VOICE_LANGUAGE_RULE}${where}${about} ${VOICE_LOCKED_RULES}`;
}

/** Consigne complète par défaut, réglages absents. */
export const VOICE_INSTRUCTIONS = voiceInstructions(null);
