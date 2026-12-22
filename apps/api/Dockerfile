# Estágio 1: Builder
FROM node:22-alpine AS builder

WORKDIR /app

# Copia arquivos de dependência
COPY package*.json ./
COPY tsconfig*.json ./
COPY prisma.config.ts ./
COPY src/infra/prisma ./src/infra/prisma

# Instala todas as dependências
RUN npm ci

# Gera o Prisma Client para Linux Alpine
RUN npx prisma generate

# Copia o código fonte
COPY . .

# Compila a aplicação
RUN npm run build

# Remove dependências de desenvolvimento
RUN npm prune --production

# Estágio 2: Produção
FROM node:22-alpine
WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/src/infra/prisma ./src/infra/prisma

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:3000/health || exit 1

CMD ["node", "dist/main"]
