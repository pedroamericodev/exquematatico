# Três estágios: dependências, build e runtime. O runtime leva só o standalone do Next, as
# migrations e os scripts de conta empacotados (ferramentas/usuario.mjs, ferramentas/convite.mjs).
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# Lidas do disco no boot (instrumentation.ts); o trace do Next não as enxerga.
COPY --from=build --chown=node:node /app/drizzle ./drizzle
COPY --from=build --chown=node:node /app/.next/ferramentas ./ferramentas
USER node
EXPOSE 3000
CMD ["node", "server.js"]
