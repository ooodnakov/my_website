FROM oven/bun:1-alpine AS build

WORKDIR /workspace

# Copy workspace manifests first for layer caching.
COPY package.json bun.lock* ./
COPY apps/main/package.json ./apps/main/
COPY apps/cv-site/package.json ./apps/cv-site/
COPY apps/legacy_rewored/package.json ./apps/legacy_rewored/
COPY apps/server/package.json ./apps/server/
COPY packages/terminal-engine/package.json ./packages/terminal-engine/

RUN if [ -f bun.lock ]; then bun install --frozen-lockfile; else bun install; fi

COPY . .

# Optional base URL for og:image/twitter:image absolutization (compose build arg).
ARG SITE_URL=""
ENV SITE_URL=$SITE_URL
ENV NODE_ENV=production

# Ensure gitignored Linux distro .erofs image is fetched before building static assets.
RUN if [ -f scripts/distro/fetch-distro.ts ]; then bun run distro:fetch; fi

RUN bun run build

FROM oven/bun:1-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000
ENV PUBLIC_DIR=/app/dist/public

COPY --from=build /workspace/dist/public ./dist/public
COPY --from=build /workspace/apps/server ./apps/server

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:' + (process.env.PORT || 5000) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["bun", "run", "apps/server/src/index.ts"]
