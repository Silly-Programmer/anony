# Build from the repository root: docker build -f backend/Dockerfile .
FROM node:22-slim
WORKDIR /app/backend
# package-lock.json must be committed: npm ci requires it. Regenerate with `npm install --package-lock-only`.
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev
COPY backend/src src
COPY backend/migrations migrations
COPY config /app/config
COPY backend/scripts scripts
# Unpacks the image model here, where the builder has plenty of memory, and checks the copy.
RUN node --max-old-space-size=2048 scripts/export-model.ts MobileNetV2
# Stops the memory allocator from holding on to freed memory.
ENV MALLOC_ARENA_MAX=2
USER node
ENV APP_ENV=production
EXPOSE 8080
CMD ["node", "src/main.ts"]
