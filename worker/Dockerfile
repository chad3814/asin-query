# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS build

ARG PNPM_VERSION=12.18.0

RUN npm install --global pnpm@${PNPM_VERSION}

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig.json ./
COPY src ./src
COPY worker ./worker
RUN pnpm worker:build

FROM node:24-alpine AS runtime

ENV NODE_ENV=production
ENV ACQUISITION_WORKER_HOST=0.0.0.0
ENV ACQUISITION_WORKER_PORT=8787

WORKDIR /app

COPY --from=build --chown=node:node /app/worker/dist/worker.cjs ./worker.cjs

USER node
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.ACQUISITION_WORKER_PORT || '8787') + '/health').then((response) => { if (!response.ok) process.exit(1); }).catch(() => process.exit(1));"]

CMD ["node", "worker.cjs"]
