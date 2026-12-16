FROM node:26-alpine
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

ENV DATABASE_URL=postgresql://build-only@localhost:5432/build-only

COPY package.json package-lock.json ./
COPY prisma.config.ts ./
COPY src/prisma ./src/prisma
RUN npm ci

COPY . .
RUN npm run build

ENTRYPOINT ["./docker/app-entrypoint.sh"]
