# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS builder
RUN corepack enable
WORKDIR /app

COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY server/package.json server/package.json
COPY web/package.json web/package.json

RUN pnpm install --frozen-lockfile

COPY packages packages
COPY server server
COPY web web

RUN pnpm build

FROM node:22-bookworm-slim AS prod-deps
RUN corepack enable
WORKDIR /app

COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY server/package.json server/package.json
COPY web/package.json web/package.json

RUN pnpm install --prod --frozen-lockfile

FROM node:22-bookworm-slim AS runner
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production \
    PORT=18765 \
    HOST=0.0.0.0 \
    DATA_DIR=/app/data

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/server/node_modules ./server/node_modules

COPY package.json pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY server/package.json ./server/package.json
COPY --from=builder /app/server/dist ./server/dist
COPY server/src/db/schema.sql ./server/dist/db/schema.sql
COPY --from=builder /app/server/assets ./server/assets
COPY --from=builder /app/web/dist ./web/dist

RUN mkdir -p /app/data

EXPOSE 18765

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:18765/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/dist/index.js"]
