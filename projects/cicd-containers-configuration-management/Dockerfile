FROM node:20-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY app/package.json ./package.json
RUN npm install --omit=dev && npm cache clean --force

COPY app/server.js ./server.js

USER node
EXPOSE 3000
CMD ["node", "server.js"]
