// server/session.mjs
//
// Qui parle : le porteur du jeton Supabase d'une requête. L'app Worker et le
// service d'assemblage valident la session de la même façon — une seule
// définition, sinon les deux divergent au premier changement d'authentification.

export function bearerToken(request) {
    const header = request.headers.get('Authorization') ?? '';
    return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

/**
 * Jeton et utilisateur d'une requête signée, ou null.
 * @param {Request} request
 * @param {{ SUPABASE_URL: string, SUPABASE_ANON_KEY: string }} env
 * @returns {Promise<{ token: string, user: Object }|null>}
 */
export async function signedUser(request, env) {
    const token = bearerToken(request);
    if (!token) return null;
    try {
        const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
            headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
        });
        if (!response.ok) return null;
        const user = await response.json().catch(() => null);
        return user?.id ? { token, user } : null;
    } catch {
        return null;
    }
}
