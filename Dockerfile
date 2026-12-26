# The game server and the finished browser build, for hosts that run containers (Northflank and others).
# The Unity build in public/unity is made beforehand and committed: hosts cannot build Unity projects.
FROM node:22-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY shared ./shared
COPY server ./server
COPY public ./public

# Defaults for a small free plan; set the same names on the host to change them. See .env.example.
# DATABASE_URL has to come from the host. Without it the server refuses to start.
ENV NODE_ENV=production \
    PORT=3000 \
    MAX_MATCHES=1 \
    MAX_DUELS=2 \
    TRUST_PROXY=loopback,linklocal,uniquelocal

EXPOSE 3000
USER node
# Not "npm start": the server itself has to receive SIGTERM, so that it can save results before it stops.
CMD ["node", "server/index.js"]
