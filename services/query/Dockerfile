FROM node:22-slim
WORKDIR /app
COPY shared/ ./shared/
COPY services/query/package*.json ./
RUN npm ci
COPY services/query/ .
CMD ["npx", "tsx", "src/main.ts"]
