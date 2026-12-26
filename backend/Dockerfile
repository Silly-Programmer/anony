# Build from the repository root: docker build -f backend/Dockerfile .
FROM node:22-slim
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev
COPY backend/src src
COPY backend/migrations migrations
COPY config /app/config
USER node
ENV APP_ENV=production
EXPOSE 8080
CMD ["node", "src/main.ts"]
