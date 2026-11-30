# Imagen SOLO para demostrar la linea base vulnerable en un entorno aislado.
# No debe desplegarse en produccion ni publicarse en redes abiertas.
FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

COPY server.js ./

ENV NODE_ENV=production
EXPOSE 3001

USER node

CMD ["node", "server.js"]
