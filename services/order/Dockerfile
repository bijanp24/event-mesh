FROM node:22-slim
WORKDIR /app
COPY shared/ ./shared/
COPY services/order/package*.json ./
RUN npm ci
COPY services/order/ .
CMD ["npx", "tsx", "src/main.ts"]
