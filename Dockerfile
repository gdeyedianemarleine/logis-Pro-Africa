# LOGIS PRO AFRICA V3.0 - Production Dockerfile
FROM node:24-alpine

WORKDIR /app

# Create non-root user and group 'logis' and persistent /data directory
RUN addgroup -S logis \
 && adduser -S -G logis -h /home/logis logis \
 && mkdir -p /data /app \
 && chown -R logis:logis /data /app

# Install production dependencies first for optimal layer caching
COPY --chown=logis:logis package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
 && npm cache clean --force

# Copy application runtime files
# Tous les modules : une liste écrite à la main oubliait les nouveaux.
COPY --chown=logis:logis *.mjs ./
COPY --chown=logis:logis public ./public

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=5173 \
    DB_PATH=/data/agency.sqlite

VOLUME ["/data"]

EXPOSE 5173

USER logis

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 5173) + '/api/health').then(r => r.ok ? r.json() : Promise.reject(r.status)).then(j => process.exit(j && j.ok === true ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.mjs"]
