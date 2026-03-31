# ─────────────────────────────────────────
# Stage 1: Build the React / Vite app
# ─────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Accept API key as build argument (used as fallback for local dev)
ARG GEMINI_API_KEY

# Install ALL dependencies (including devDependencies for Vite build)
COPY package*.json ./
RUN npm ci

# Copy source and build
COPY . .
# Write the API key into .env.local so Vite's loadEnv picks it up at build time
RUN echo "GEMINI_API_KEY=${GEMINI_API_KEY}" > .env.local
RUN npm run build

# ─────────────────────────────────────────
# Stage 2: Run Express proxy server
# ─────────────────────────────────────────
FROM node:20-alpine

WORKDIR /app

# Install only production dependencies (express)
COPY package*.json ./
RUN npm ci --omit=dev

# Copy the Express proxy server
COPY server.js .

# Copy the built React app from Stage 1
COPY --from=builder /app/dist ./dist

# Cloud Run requires port 8080
EXPOSE 8080

# GEMINI_API_KEY must be set as a Cloud Run environment variable
CMD ["node", "server.js"]
