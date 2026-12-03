FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN apk add --no-cache --virtual .build-deps python3 make g++ \
    && npm ci --omit=dev \
    && apk del .build-deps
COPY . .
RUN mkdir -p /app/data /app/data/images
EXPOSE 3001
CMD ["node", "server.js"]