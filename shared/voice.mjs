// shared/voice.mjs — règles de l'appel vocal de l'assistant.
//
// La voix ne décide rien : Gemini Live écoute et parle, puis délègue chaque
// question métier au tour de conversation existant (DeepSeek + outils du CRM).
// Ce fichier ne porte que ce qui doit rester identique entre le panneau, le
// serveur et les tests : modèle, coût, bornes et résumé parlé. La consigne
// envoyée au modèle vocal vit dans `voice-instruction.mjs`, réexportée ici.
// Aucun accès au DOM ni au réseau ici.

import { speechAmounts } from './voice-amounts.mjs';

/**
 * Modèles vocaux réellement branchables sur le WebSocket realtime d'OpenRouter.
 * Changer de modèle ne demande aucune autre modification : l'instruction, les
 * outils et le schéma des événements restent les mêmes (OpenAI Realtime).
 *
 * `minutesUsd` sert à afficher un ordre de grandeur, jamais à facturer : la
 * facture réelle vient du fournisseur.
 */
export const VOICE_MODELS = Object.freeze([
    Object.freeze({
        id: 'google/gemini-3.8-live',
        label: 'Gemini Live 3.8 (Google)',
        note: 'Le moins cher mesuré (0,021 $/min). Transcripts de sortie absents pendant l’alpha, traduction OpenRouter.',
        minutesUsd: 0.021
    }),
    Object.freeze({
        id: 'openai/gpt-realtime-2.1',
        label: 'GPT Realtime 2.1 (OpenAI)',
        note: 'Relayé sans traduction, transcripts complets, appel d’outil recommandé par OpenRouter. Plus cher à la minute.',
        minutesUsd: 0.06
    })
]);

/** Modèle par défaut quand le compte n'a rien choisi. */
export const VOICE_MODEL = VOICE_MODELS[0].id;

/**
 * Modèle retenu pour un identifiant donné. Un identifiant inconnu retombe sur
 * le défaut : une valeur périmée en base ne casse pas l'appel.
 * @param {string|null|undefined} id
 * @returns {string}
 */
export function resolveVoiceModel(id) {
    const wanted = String(id ?? '').trim();
    return VOICE_MODELS.some(model => model.id === wanted) ? wanted : VOICE_MODEL;
}

/**
 * Fiche d'un modèle : libellé, note, prix indicatif à la minute.
 * @param {string|null|undefined} id
 * @returns {{id:string,label:string,note:string,minutesUsd:number}}
 */
export function voiceModelInfo(id) {
    const resolved = resolveVoiceModel(id);
    return VOICE_MODELS.find(model => model.id === resolved);
}

/** Prix à la minute du modèle retenu, pour l'estimation affichée. */
export function voiceMinutePrice(id) {
    return voiceModelInfo(id).minutesUsd;
}

/**
 * Prix constaté de Gemini Live : 0,005 $/min entrant, 0,018 $/min sortant.
 * Gardé pour les appelants sans modèle ; `voiceMinutePrice(modèle)` fait mieux.
 */
export const VOICE_MINUTE_PRICE_USD = 0.023;

export const VOICE_LIMITS = Object.freeze({
    /** Un appel au-delà de dix minutes n'a plus rien d'une question rapide. */
    minutes: 10,
    /** Question transmise au tour texte, en caractères. */
    question: 600,
    /** Résumé parlé : au-delà, la voix récite au lieu de répondre. */
    spoken: 900,
    /** Attente maximale d'un tour texte avant de rendre la parole. */
    delegationMs: 90_000
});

/** Nom de la seule fonction exposée au modèle vocal. */
export const VOICE_TOOL_NAME = 'demander_a_finduo';

/**
 * Réglages du tour de parole : quand la voix considère que l'utilisateur a
 * fini, et à partir de quand elle répond. Ce sont les seuls réglages qui
 * changent le comportement perçu de l'appel (couper la parole, répondre trop
 * vite), donc les seuls que la page laisse modifier.
 *
 * Les valeurs par défaut sortent du constat : 650 ms de silence coupaient une
 * phrase à la première hésitation, et le filet de 5 s tranchait une parole
 * continue. Le défaut actuel attend 1,2 s et laisse 10 s avant de trancher.
 */
export const VOICE_TUNING_DEFAULT = Object.freeze({
    /** Silence après la dernière syllabe avant de clore le tour. */
    silenceMs: 1200,
    /** Parole continue minimale : en dessous, un bruit n'ouvre pas de tour. */
    minSpeechMs: 300,
    /** Filet : un tour qui ne se clôt jamais est tranché à cette durée. */
    commitFiletMs: 10_000,
    /** Plafond dur d'un tour, même si l'utilisateur parle sans discontinuer. */
    maxTurnMs: 30_000,
    /** Écoute des premières trames pour apprendre le bruit ambiant. */
    warmupMs: 600,
    /** Plafond du seuil de voix : plus haut = micro plus dur à déclencher. */
    ceiling: 0.05,
    /** Attente après un commit avant de forcer `response.create` ; 0 = jamais. */
    replyDelayMs: 900
});

/**
 * Bornes de chaque réglage, en un seul endroit : la page, la validation et le
 * détecteur s'y tiennent. Une valeur hors bornes est ramenée dans l'intervalle,
 * jamais refusée — un réglage trop prudent vaut mieux qu'un appel muet.
 */
export const VOICE_TUNING_LIMITS = Object.freeze({
    silenceMs: Object.freeze({ min: 300, max: 3000, step: 50 }),
    minSpeechMs: Object.freeze({ min: 100, max: 1000, step: 20 }),
    commitFiletMs: Object.freeze({ min: 2000, max: 15_000, step: 500 }),
    maxTurnMs: Object.freeze({ min: 5000, max: 60_000, step: 1000 }),
    warmupMs: Object.freeze({ min: 0, max: 2000, step: 100 }),
    ceiling: Object.freeze({ min: 0.02, max: 0.2, step: 0.005 }),
    replyDelayMs: Object.freeze({ min: 0, max: 3000, step: 100 })
});

/** Presets proposés par la page, pour régler sans comprendre le détecteur. */
export const VOICE_TUNING_PRESETS = Object.freeze([
    {
        id: 'patiente',
        label: 'Patiente',
        hint: 'Ne coupe jamais : attend 1,5 s de silence et laisse 12 s de parole continue.',
        values: Object.freeze({ silenceMs: 1500, minSpeechMs: 300, commitFiletMs: 12_000, replyDelayMs: 1200 })
    },
    {
        id: 'equilibree',
        label: 'Équilibrée',
        hint: 'Le réglage par défaut : 1,2 s de silence, 10 s de parole continue.',
        values: Object.freeze({ silenceMs: 1200, minSpeechMs: 300, commitFiletMs: 10_000, replyDelayMs: 900 })
    },
    {
        id: 'reactive',
        label: 'Réactive',
        hint: 'Répond vite : 0,7 s de silence. À éviter dans une pièce bruyante.',
        values: Object.freeze({ silenceMs: 700, minSpeechMs: 200, commitFiletMs: 6000, replyDelayMs: 600 })
    }
]);

/**
 * Ramène un réglage dans ses bornes. Une valeur absente ou illisible prend le
 * défaut du code : le détecteur ne reçoit jamais `NaN`.
 * @param {string} key
 * @param {unknown} value
 * @returns {number}
 */
export function clampVoiceTuning(key, value) {
    const limits = VOICE_TUNING_LIMITS[key];
    if (!limits) return Number(VOICE_TUNING_DEFAULT[key]) || 0;
    const number = Number(value);
    if (!Number.isFinite(number)) return Number(VOICE_TUNING_DEFAULT[key]);
    return Math.min(limits.max, Math.max(limits.min, number));
}

/**
 * Réglages complets, bornés, prêts pour le détecteur. Accepte un objet partiel,
 * une chaîne JSON, ou rien du tout.
 * @param {unknown} input
 * @returns {{silenceMs:number, minSpeechMs:number, commitFiletMs:number,
 *   maxTurnMs:number, warmupMs:number, ceiling:number, replyDelayMs:number}}
 */
export function normalizeVoiceTuning(input) {
    let source = input;
    if (typeof source === 'string') {
        try {
            source = JSON.parse(source);
        } catch {
            source = null;
        }
    }
    const record = source && typeof source === 'object' && !Array.isArray(source) ? source : {};
    const tuning = {};
    for (const key of Object.keys(VOICE_TUNING_DEFAULT)) {
        tuning[key] = clampVoiceTuning(key, record[key]);
    }
    return tuning;
}

/**
 * Réglages d'un compte, ou les défauts du code quand la colonne manque.
 * @param {{voice_tuning?:object|null}|null} [settings]
 * @returns {ReturnType<typeof normalizeVoiceTuning>}
 */
export function voiceTuning(settings = null) {
    return normalizeVoiceTuning(settings?.voice_tuning);
}

/** Fonction de raccrochage : l'appel se coupe à la voix, sans cliquer. */
export const VOICE_HANGUP_TOOL_NAME = 'terminer_appel';

/** Consigne vocale : texte, identité de l’interlocuteur et verrous. */
export {
    VOICE_INSTRUCTIONS,
    VOICE_LOCKED_RULES,
    VOICE_PROMPT_DEFAULT,
    voiceInstructions,
    voiceSpeaker
} from './voice-instruction.mjs';

/**
 * Tour de parole du modèle vocal, au format OpenAI Realtime (traduit par
 * OpenRouter). Un seul outil : moins de surface, moins de dérive.
 * @returns {Object}
 */
export function voiceToolDeclaration() {
    return {
        type: 'function',
        name: VOICE_TOOL_NAME,
        description: 'Interroge l’assistant FinDuo (outils du CRM) et rend sa réponse. À appeler pour toute question métier, en joignant la langue demandée par l’utilisateur.',
        parameters: {
            type: 'object',
            properties: {
                question: {
                    type: 'string',
                    description: 'La question reformulée, complète, dans la langue de l’utilisateur (français, anglais ou darija marocaine), sans référence à la conversation vocale.'
                }
            },
            required: ['question']
        }
    };
}

/**
 * Raccrochage à la voix. Aucun paramètre : le geste est la demande elle-même,
 * et un argument facultatif donnerait au modèle une raison d’hésiter.
 * @returns {Object}
 */
export function voiceHangupDeclaration() {
    return {
        type: 'function',
        name: VOICE_HANGUP_TOOL_NAME,
        description: 'Raccroche l’appel vocal. À appeler dès que l’utilisateur dit de couper, de raccrocher ou de terminer l’appel.',
        parameters: { type: 'object', properties: {} }
    };
}

/* --------------------------------------------------------------- coût */

/**
 * Coût indicatif d'un appel.
 * @param {number} ms - Durée en millisecondes.
 * @param {string} [model] - Modèle retenu ; absent, le prix constaté de
 *   `VOICE_MINUTE_PRICE_USD`. Fourni, le prix de ce modèle (`voiceMinutePrice`).
 * @returns {number} dollars, arrondis au centime.
 */
export function voiceCostUsd(ms, model) {
    const minutes = Math.max(0, Number(ms) || 0) / 60_000;
    const price = model ? voiceMinutePrice(model) : VOICE_MINUTE_PRICE_USD;
    return Math.round(minutes * price * 100) / 100;
}

/* ------------------------------------------------------ résumé parlé */

/**
 * Texte débarrassé de ce qui s'entend mal : titres, puces, gras, tableaux,
 * liens. Une réponse de chat devient une phrase.
 * @param {string} value
 * @returns {string}
 */
export function stripForSpeech(value) {
    const text = String(value ?? '')
        .replace(/```[\s\S]*?```/g, ' ')
        // Tableaux Markdown : la voix ne lit pas les barres verticales.
        .replace(/^\s*\|.*\|\s*$/gm, ' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/^#{1,6}\s*/gm, '')
        .replace(/^\s*[-*•]\s+/gm, '')
        .replace(/^\s*\d+[.)]\s+/gm, '')
        .replace(/[*_`~]/g, '')
        .replace(/\s*\n+\s*/g, ' · ')
        .replace(/\s{2,}/g, ' ')
        .trim();
    return speechAmounts(text);
}

/**
 * Nom court d'une carte : le nom, et son statut quand il éclaire la réponse.
 * @param {{nom?:string, emprunteur?:string, statut?:string}} card
 * @returns {string}
 */
function cardLabel(card) {
    const nom = String(card?.nom ?? card?.emprunteur ?? '').trim();
    const statut = String(card?.statut ?? '').trim();
    if (!nom) return '';
    return statut ? `${nom} (${statut})` : nom;
}

/**
 * Ce que la voix lit : la réponse du modèle, dépouillée du Markdown. Les
 * cartes voyagent à part, pour que le modèle vocal les annonce lui-même dans
 * la langue de l'utilisateur — un libellé français au milieu d'une réponse
 * anglaise ou darija s'entendrait.
 * @param {{text?:string}} turn
 * @returns {string}
 */
export function voiceSummary({ text = '' } = {}) {
    return stripForSpeech(text).slice(0, VOICE_LIMITS.spoken);
}

/**
 * Cartes affichées au tour, en trois listes courtes. Aucune phrase : le modèle
 * vocal choisit comment les nommer.
 * @param {{dossiers?:Array<Object>, clients?:Array<Object>, documents?:Array<Object>}} turn
 * @returns {{dossiers:string[], clients:string[], documents:string[]}}
 */
export function voiceCards({ dossiers = [], clients = [], documents = [] } = {}) {
    const labels = list => (Array.isArray(list) ? list : [])
        .map(cardLabel)
        .filter(Boolean)
        .slice(0, 4);
    return {
        dossiers: labels(dossiers),
        clients: labels(clients),
        documents: labels(documents)
    };
}

/**
 * Charge utile rendue au modèle vocal. Le texte parlé est ce qu'il lira ; le
 * détail reste dans le fil du panneau, pas dans sa bouche.
 * @param {{spoken:string, ok?:boolean, cartes?:Object}} summary
 * @returns {string}
 */
export function voiceToolPayload({ spoken = '', ok = true, cartes = null } = {}) {
    return JSON.stringify({
        ok,
        spoken,
        cartes: cartes ?? { dossiers: [], clients: [], documents: [] },
        consigne: 'Lis `spoken` à voix haute, dans la langue de l’utilisateur. Si `cartes` contient des éléments, tu peux les annoncer en une phrase, dans la même langue. Si `spoken` est vide, dis qu’il n’y a rien à ajouter. N’ajoute rien d’autre.'
    });
}

/**
 * Message lisible d'un échec d'appel. Les codes viennent d'OpenRouter : accès
 * non ouvert, solde, région, session refusée.
 *
 * Le texte du fournisseur n'est jamais recollé ici : il arrive en anglais et
 * finissait dans le fil (« insufficient credits »). Il reste disponible pour le
 * journal, dans le champ `detail` de l'événement.
 * @param {number|string|null} code
 * @returns {string}
 */
export function voiceFailure(code) {
    switch (Number(code)) {
        case 400:
            return 'Appel refusé : le modèle vocal est mal configuré.';
        case 401:
        case 403:
            return 'Appel vocal non autorisé : active l’accès realtime sur le compte OpenRouter.';
        case 402:
            return 'Appel vocal impossible : solde OpenRouter insuffisant.';
        case 404:
            return 'Appel vocal indisponible : ce modèle realtime n’existe plus.';
        case 429:
            return 'Appel vocal saturé : réessaie dans un instant.';
        default:
            return 'L’appel vocal s’est interrompu.';
    }
}

/**
 * Version du texte fournisseur utilisable au journal : bornée, sans coupure au
 * milieu d'un mot utile. Vide quand le fournisseur n'a rien dit.
 * @param {unknown} detail
 * @returns {string}
 */
export function voiceFailureDetail(detail) {
    return String(detail ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
}
