# Stage 1: build the static pages
FROM node:26-alpine AS builder

# The version pnpm-lock.yaml was written with.
RUN npm install --global pnpm@12.8.1

WORKDIR /app

# Dependencies first, so they stay cached until the lockfile changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

# Stage 2: serve them
FROM caddy:2-alpine

COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=builder /app/dist /srv

# Nothing here needs root. Dokploy's proxy in front takes care of HTTPS.
USER nobody

EXPOSE 8080

# A new version only gets visitors once it answers.
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s \
  CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
