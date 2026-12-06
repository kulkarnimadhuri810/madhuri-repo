# TaskOrbit v2 — Future Edition
LABEL org.opencontainers.image.title="TaskOrbit"
LABEL org.opencontainers.image.description="Futuristic todo app — Node.js 20, ready for Amazon ECR + ECS Fargate"
LABEL org.opencontainers.image.version="2.0.0"

# ---- build / deps stage ----
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

# ---- runtime stage ----
FROM node:20-alpine
ENV NODE_ENV=production PORT=8000
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package*.json app.js ./
COPY views ./views
COPY public ./public
RUN mkdir -p data && chown -R node:node /app
USER node
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8000/health || exit 1
CMD ["node", "app.js"]
