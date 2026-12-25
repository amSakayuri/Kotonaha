FROM node:24-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --global pnpm@12.11.2

WORKDIR /app
RUN chown node:node /app
USER node
ENV NEXT_TELEMETRY_DISABLED=1
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY --chown=node:node tsconfig.json tsconfig.server.json prisma.config.ts next.config.ts ./
COPY --chown=node:node prisma/ ./prisma/
COPY --chown=node:node server/ ./server/
COPY --chown=node:node scripts/admin-create.mts scripts/giscus.ts ./scripts/
RUN pnpm api:build

COPY --chown=node:node app/ ./app/
COPY --chown=node:node components/ ./components/
COPY --chown=node:node lib/ ./lib/
COPY --chown=node:node public/ ./public/
RUN test -f app/layout.tsx && test -f 'app/(site)/page.tsx' && test -f app/admin/page.tsx

ARG GISCUS_REPO
ARG GISCUS_CATEGORY
ENV API_ORIGIN=http://api:3001
RUN KOTONAHA_DEPLOY=1 CI=true pnpm build
ENV NODE_ENV=production
