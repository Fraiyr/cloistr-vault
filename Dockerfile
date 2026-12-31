# Web build stage - build the React app (served as static files by the API)
FROM node:22.23.3-alpine AS webbuilder

# Mirror the repo layout (frontend/web next to packages/) so the lockfile's
# file:../../packages/vault-crypto link resolves to the same relative path.
WORKDIR /src/frontend/web

# The web app depends on @cloistr/vault-crypto via file:../../packages/vault-crypto.
# Vite follows the symlink to its real path, so the package needs its own
# node_modules for its imports.
COPY packages/vault-crypto/ /src/packages/vault-crypto/
COPY frontend/web/ ./

# --legacy-peer-deps: nostr-tools (via @cloistr/auth) declares peerOptional
# typescript>=5, but this CRA app pins typescript 4.9.5 (react-scripts). The
# peer is optional, so ignore the conflict rather than break the CRA toolchain.
#
# Build the production bundle. Vite emits external JS files by default, which
# is what the strict default-src 'self' CSP requires.
# Vite build. CI=false and INLINE_RUNTIME_CHUNK were Create React App
# settings (suppressing CRA's treat-warnings-as-errors and its runtime
# chunk inlining). Neither means anything to Vite, so they are dropped
# rather than left as cargo cult.
#
# One RUN on purpose: the CI builder (kaniko) stores a copy of what every RUN
# leaves behind, also in stages that are thrown away. So install, build and delete
# the packages in the same RUN.
RUN (cd /src/packages/vault-crypto && npm ci --no-audit --no-fund) && \
    npm ci --legacy-peer-deps && \
    npm run build && \
    rm -rf ~/.npm node_modules /src/packages/vault-crypto/node_modules

# Build stage
FROM golang:1.27-alpine AS builder

# Set working directory
WORKDIR /app

# Install git (needed for some Go modules)
RUN apk add --no-cache git

# Copy source code
COPY backend/ ./

# Build identity for /version.json. The shared kaniko template passes these;
# declared after the dependency download so they don't bust its layer cache.
# -require fails the build rather than ship a binary with an unknown commit.
ARG CI_COMMIT_SHA
ARG CI_COMMIT_REF_NAME
ARG CI_PIPELINE_ID

# Build the application
# The CI builder (kaniko) stores what every RUN leaves behind, also in stages
# that are thrown away. So the Go build cache and the downloaded modules are
# deleted in the same RUN.
RUN export GOCACHE=/tmp/go-build && \
    go mod download && \
    LDF=$(go run git.aegis-hq.xyz/coldforge/cloistr-common/buildinfo/ldflags -require) && \
    CGO_ENABLED=0 GOOS=linux go build -a -installsuffix cgo -ldflags "-w -s $LDF" -o main ./cmd/server && \
    rm -rf "$GOCACHE" "$(go env GOMODCACHE)"

# Final stage
FROM alpine:latest

# Install CA certificates for HTTPS and curl for healthcheck
RUN apk --no-cache add ca-certificates curl

# Create app directory and user
RUN addgroup -g 1001 -S appgroup && \
    adduser -u 1001 -S appuser -G appgroup

WORKDIR /app

# Copy the binary from builder stage
COPY --from=builder /app/main .
COPY --from=builder /app/migrations ./migrations

# Copy the built web UI (served as static files by the API at /)
# Vite outputs to dist/; Create React App output to build/.
#
# This still said /web/build after the migration, and /web/build does not exist
# under Vite. The image would have shipped with NO FRONTEND. The Docker build is
# the only place that surfaces it: tsc, vitest and `vite build` all pass
# regardless, which is why the migration looked complete.
COPY --from=webbuilder /src/frontend/web/dist ./web

# Change ownership to app user
RUN chown -R appuser:appgroup /app

# Switch to non-root user
USER appuser

# Expose port
EXPOSE 7700

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:7700/api/v1/health || exit 1

# Run the application
CMD ["./main"]