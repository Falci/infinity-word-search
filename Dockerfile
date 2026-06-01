# syntax=docker/dockerfile:1
#
# Single-image build of Infinity Word Search. The server runs the shared determinism
# core and its own source straight from TypeScript via tsx (ADR-0005 — `@iws/shared` is
# consumed as raw TS, there is no server build step), and additionally serves the built
# client as static files so the whole game is one origin (one container).

FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    CI=true
# corepack pins pnpm to the `packageManager` field in package.json.
RUN corepack enable
WORKDIR /app

# ---- deps: install the whole workspace (cached on manifests + lockfile) ----
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/
# `tsx` is a devDependency but is the server's runtime, so install dev deps too.
RUN pnpm install --frozen-lockfile

# ---- build: copy sources and build the client bundle ----
FROM deps AS build
COPY . .
RUN pnpm --filter @iws/client build

# ---- runtime: the source tree + node_modules + built client, run by tsx ----
FROM base AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    CLIENT_DIR=/app/packages/client/dist
# Everything lives under /app, so pnpm's symlinks into node_modules/.pnpm stay valid.
COPY --from=build /app /app
WORKDIR /app/packages/server
EXPOSE 8787
# `pnpm start` -> `tsx src/server.ts`
CMD ["pnpm", "start"]
