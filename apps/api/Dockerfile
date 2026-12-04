FROM node:22-alpine AS base
WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/

RUN npm install --workspace=@navjivan/shared --workspace=@navjivan/api --include-workspace-root --no-audit --no-fund --legacy-peer-deps

COPY packages/shared packages/shared
COPY apps/api apps/api

RUN npm run build --workspace=@navjivan/shared \
 && npx prisma generate --schema=apps/api/prisma/schema.postgresql.prisma \
 && npm run build --workspace=@navjivan/api

ENV NODE_ENV=production
EXPOSE 4000

CMD ["sh", "-c", "npx prisma db push --schema=apps/api/prisma/schema.postgresql.prisma && node apps/api/dist/index.js"]
