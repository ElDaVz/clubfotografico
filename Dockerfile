# One image runs the site, the photo worker and the maintenance scripts.
FROM node:26.13.1-trixie-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS build
COPY . .
# Public address written into static page metadata; it is not a secret.
ARG NEXTAUTH_URL=https://clubfotoxela.com.gt
ENV NEXTAUTH_URL=$NEXTAUTH_URL NEXT_TELEMETRY_DISABLED=1
RUN npm run build && rm -rf .next/cache

FROM node:26.13.1-trixie-slim
WORKDIR /app
# Fewer allocator arenas keep photo processing within a small server's memory.
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 MALLOC_ARENA_MAX=2
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build --chown=node:node /app/.next ./.next
COPY next.config.ts tsconfig.json ./
COPY public ./public
COPY drizzle ./drizzle
COPY scripts ./scripts
COPY src ./src
USER node
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
