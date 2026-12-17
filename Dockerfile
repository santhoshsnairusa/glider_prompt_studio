# ==============================================================================
# GliderPromptStudio — Production Multi-Stage Dockerfile (Nexawaretech LLC)
# Builds @glider/shared, @glider/server, and @glider/client and packages a
# minimal non-root Node.js 22 runtime image for GitHub Container Registry (GHCR).
# ==============================================================================

# --- Stage 1: Build shared, server, and React client ---
FROM node:22-alpine AS builder
WORKDIR /app

# Copy manifests first for optimal Docker layer caching
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci

# Copy source code and build all workspaces
COPY shared ./shared
COPY server ./server
COPY client ./client

RUN npm run build

# --- Stage 2: Minimal production runtime ---
FROM node:22-alpine AS runtime
WORKDIR /app

ARG BUILD_DATE=""
ARG VCS_REF=""
ARG VERSION="1.0.0"

LABEL org.opencontainers.image.title="GliderPromptStudio" \
      org.opencontainers.image.description="Dual-tab Project Workspace with Interactive Workflow, Workflow View, Token Optimizer, and Data Safety" \
      org.opencontainers.image.vendor="Nexawaretech LLC" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${VCS_REF}" \
      org.opencontainers.image.created="${BUILD_DATE}"

ENV NODE_ENV=production
ENV PORT=4010

# Copy workspace manifests and install ONLY server/shared runtime dependencies
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci --omit=dev --workspace=shared --workspace=server \
    && npm cache clean --force

# Copy compiled outputs from builder stage
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/client/dist ./client/dist

# Prepare writable data/logs directories for non-root user
RUN mkdir -p /app/server/data /app/server/logs \
    && chown -R node:node /app

USER node

EXPOSE 4010

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4010) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/dist/index.js"]
