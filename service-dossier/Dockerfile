# finduo-dossier-service — image Docker pour Coolify
#
# Un seul processus Node : compression des pièces (/compress), fusion du PDF
# complet (/merge) et enchaînement (/process). Le canevas natif requis par
# pdf.js vient de @napi-rs/canvas, installé par npm ci.
#
# Contexte de build : la racine de ce dépôt. Le Dockerfile vit dans
# service-dossier/ ; l'instruction COPY part donc du dossier parent.

FROM node:24-bookworm-slim AS deps

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-bookworm-slim

ENV NODE_ENV=production \
    PORT=8787

WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY service-dossier ./service-dossier
COPY documents ./documents
COPY server ./server
COPY app ./app
COPY shared ./shared

# Variables à saisir dans Coolify (jamais dans l'image) :
#   SERVICE_TOKEN        jeton partagé X-Service-Token (générer : openssl rand -hex 32)
#   SUPABASE_URL         même valeur que le Worker (clé publique de l'app)
#   SUPABASE_ANON_KEY    même clé publique que le Worker
#   PORT                 facultatif, 8787 par défaut
USER node

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8787) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "service-dossier/server.mjs"]
