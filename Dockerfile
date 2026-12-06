FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_AGENT_PROVIDER=remote
ARG NEXT_PUBLIC_IMAGE_PROVIDER=remote
ENV NEXT_PUBLIC_AGENT_PROVIDER=$NEXT_PUBLIC_AGENT_PROVIDER
ENV NEXT_PUBLIC_IMAGE_PROVIDER=$NEXT_PUBLIC_IMAGE_PROVIDER
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next

EXPOSE 3000
CMD ["npm", "run", "start"]
