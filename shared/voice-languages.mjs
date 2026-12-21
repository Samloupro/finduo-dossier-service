// shared/voice-languages.mjs — les langues de réponse de la voix.
//
// Le micro reçoit tout : la voix comprend n'importe quelle langue. Ce que ce
// fichier borne, c'est ce qu'elle dit. Les langues sont fixées par le code
// plutôt que réglées en base : une réponse qui glisse en anglais vient d'une
// langue laissée au modèle, pas d'un réglage oublié.
//
// Aucun accès au DOM ni au réseau.

/**
 * Langues de réponse, dans l'ordre canonique. `speech` est la forme employée
 * dans la phrase envoyée au modèle ; l'ordre décide aussi de la langue de repli.
 */
export const VOICE_LANGUAGES = Object.freeze([
    Object.freeze({ id: 'fr', label: 'Français', speech: 'français' }),
    Object.freeze({ id: 'en', label: 'Anglais', speech: 'anglais' }),
    Object.freeze({ id: 'darija', label: 'Darija marocaine', speech: 'darija marocaine' })
]);

/** Langue de réponse quand l'écoute est ambiguë. */
export const VOICE_LANGUAGE_DEFAULT = 'fr';

/**
 * Liste retenue : ordre canonique, doublons et identifiants inconnus écartés,
 * jamais vide. Une liste vide ou illisible retombe sur toutes les langues.
 * @param {string[]|null|undefined} ids
 * @returns {string[]}
 */
export function resolveVoiceLanguages(ids) {
    const wanted = Array.isArray(ids) ? ids.map(id => String(id ?? '').trim()) : [];
    const kept = VOICE_LANGUAGES.map(language => language.id).filter(id => wanted.includes(id));
    return kept.length ? kept : VOICE_LANGUAGES.map(language => language.id);
}

/** « a », « a ou b », « a, b ou c » : une énumération qui se dit à l'oral. */
function spokenList(items) {
    if (items.length < 2) return items.join('');
    return `${items.slice(0, -1).join(', ')} ou ${items[items.length - 1]}`;
}

/**
 * Règle de langue envoyée avec l'instruction vocale. Elle vient après la
 * consigne réglée en page, donc elle la surclasse : c'est ce qui empêche une
 * consigne ancienne d'annoncer l'arabe standard ou de laisser le modèle
 * deviner la langue.
 * @param {string[]} [ids] langues autorisées ; absent, toutes
 * @returns {string}
 */
export function voiceLanguageRule(ids) {
    const kept = resolveVoiceLanguages(ids);
    const languages = kept.map(id => VOICE_LANGUAGES.find(language => language.id === id));
    const allowed = spokenList(languages.map(language => `en ${language.speech}`));
    const fallback = VOICE_LANGUAGES.find(language => language.id === VOICE_LANGUAGE_DEFAULT);
    const mixing = kept.includes('fr') && kept.includes('darija')
        ? ' La darija et le français peuvent se mêler dans une même phrase.'
        : '';
    return [
        'Langue de réponse, prioritaire sur la consigne ci-dessus : tu comprends toutes les langues,',
        `y compris l’arabe standard et le khaliji, mais tu réponds uniquement ${allowed}.${mixing}`,
        `En cas de doute sur la langue, tu réponds en ${fallback.speech}.`,
        'Si le résultat de demander_a_finduo arrive dans une autre langue, tu le redis',
        'dans la langue de réponse sans rien changer aux faits.'
    ].join(' ');
}

/** Règle par défaut : les trois langues, le français en repli. */
export const VOICE_LANGUAGE_RULE = voiceLanguageRule();
