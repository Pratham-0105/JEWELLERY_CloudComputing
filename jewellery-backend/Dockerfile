# ── Stage 1: Dependencies ──────────────────────────────────────────────────────
FROM node:22-alpine AS deps
WORKDIR /app

# OpenSSL is required by Prisma's query engine
RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ── Stage 2: Production ────────────────────────────────────────────────────────
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# Install OpenSSL for Prisma query engine
RUN apk add --no-cache openssl

# Copy installed deps
COPY --from=deps /app/node_modules ./node_modules

# Copy Prisma schema first (needed for client generation)
COPY prisma ./prisma

# Generate Prisma client targeting linux-musl-openssl-3.0.x (Alpine)
RUN npx prisma generate

# Copy application source
COPY src ./src
COPY package.json ./

EXPOSE 4000

# Run migrations then start the server
CMD ["sh", "-c", "npx prisma migrate deploy && node src/index.js"]
