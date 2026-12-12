FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY src ./src
COPY scripts ./scripts

RUN addgroup -S routesphere && adduser -S routesphere -G routesphere \
    && chown -R routesphere:routesphere /app

USER routesphere

EXPOSE 4000

CMD ["node", "src/server.js"]
