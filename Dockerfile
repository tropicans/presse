# ---- Base ----
FROM node:22-alpine AS base
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

# ---- Stage 1: Dependencies ----
FROM base AS deps

COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund

# ---- Stage 2: Build ----
FROM deps AS builder

COPY . .

# Generate Prisma client for build-time types
RUN npx prisma generate

# Next.js evaluates route modules while collecting page data during image builds.
# Runtime containers still receive real values from compose env; these placeholders
# only let build-time module evaluation complete without embedding real secrets.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build?schema=public"
ENV NEXTAUTH_URL="http://localhost:3456"
ENV NEXTAUTH_SECRET="build-time-placeholder-secret"
ENV GOOGLE_CLIENT_ID="build-time-placeholder.apps.googleusercontent.com"
ENV GOOGLE_CLIENT_SECRET="build-time-placeholder-secret"
ENV ADMIN_EMAILS="admin@example.com"
ENV INTERNAL_WORKER_TOKEN="build-time-placeholder-token"
ENV MINIO_ENDPOINT="build-time-placeholder"
ENV MINIO_PORT="9000"
ENV MINIO_USE_SSL="false"
ENV MINIO_ACCESS_KEY="build-time-placeholder"
ENV MINIO_SECRET_KEY="build-time-placeholder"
ENV MINIO_BUCKET="form-uploads"

# Build Next.js standalone output
RUN npm run build

# ---- Stage 3: Production dependencies ----
FROM deps AS prod-deps

COPY prisma ./prisma
COPY prisma.config.ts ./prisma.config.ts

RUN npx prisma generate \
  && npm prune --omit=dev \
  && npm cache clean --force

# ---- Stage 4: Production runtime ----
FROM base AS runner

ENV NODE_ENV=production
ENV PORT=3456
ENV HOSTNAME="0.0.0.0"

# Create non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Copy standalone build (includes auto-traced node_modules)
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Copy Prisma files for migrations
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/scripts ./scripts

# Copy only production node_modules with generated Prisma client
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/start.sh ./start.sh

# Keep /app owned by root:root (read-only for runtime user); only .next/cache is writable.
# Prisma CLI writes temp files to /tmp (if Prisma cache ever needs a writable home, use /home/nextjs).
RUN sed -i 's/\r$//' /app/start.sh && \
    chmod 755 /app/start.sh && \
    mkdir -p /app/.next/cache && \
    chown -R nextjs:nodejs /app/.next/cache

USER nextjs

EXPOSE 3456

CMD ["./start.sh"]
