FROM node:22-bookworm-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update -y \
    && apt-get install -y openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Copy monorepo
COPY . .

# Install dependencies
RUN npm ci

# Generate Prisma client (the schema lives at the monorepo root)
RUN npm exec -- prisma generate --schema prisma/schema.prisma

# Build backend
RUN npm run build --workspace=@herbal/api

ENV NODE_ENV=production
ENV PORT=4000

EXPOSE 4000

# Start NestJS backend
CMD ["npm", "run", "start:prod", "--workspace=@herbal/api"]