# check=skip=SecretsUsedInArgOrEnv

# MAISON ÉCLAT — production image.
#
# Three stages so the shipped image carries neither the toolchain nor the dev
# dependencies: a ~1 GB build environment collapses to a runtime holding only
# Node, four production packages, and the compiled output.
#
# The check skipped above fires on `VITE_SUPABASE_ANON_KEY` purely because the
# name ends in KEY. That key is public by design — it identifies the project to
# the browser and every table behind it is guarded by Row Level Security, so it
# ships inside the JS bundle whatever we do. The keys that ARE secret
# (RAZORPAY_KEY_SECRET, SUPABASE_SERVICE_ROLE_KEY) never appear in this file:
# they are injected at run time via --env-file. Suppressed here so a real
# instance of this warning would stand out instead of being background noise.

# ── 1. Build ──────────────────────────────────────────────────────────────
FROM node:24-alpine AS build
WORKDIR /app

# Copied before the source so this layer — the slow one — is reused on every
# build where dependencies haven't changed.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Vite inlines VITE_* variables at build time, so the Supabase browser
# credentials have to be present *here*, not at runtime. Both are safe to
# publish: the anon key is protected by Row Level Security. The service-role
# key is NOT one of these and must never be passed as a build argument.
ARG VITE_SUPABASE_URL=""
ARG VITE_SUPABASE_ANON_KEY=""
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL
ENV VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY

RUN npm run build

# ── 2. Production dependencies ────────────────────────────────────────────
# A separate `npm ci --omit=dev` rather than pruning the build stage, so the
# runtime never inherits a layer that once held TypeScript, Vite and friends.
#
# Note how few packages this installs: express, compression, razorpay and
# @supabase/supabase-js. React, Three.js and the r3f stack are declared as
# devDependencies because Vite compiles them INTO dist/ — they are build inputs,
# not runtime imports. Shipping them here added 212 MB of libraries the server
# never loads, which also blew past ECR's 500 MB free tier in a single image.
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ── 3. Runtime ────────────────────────────────────────────────────────────
FROM node:24-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# `dumb-init` gives us a real PID 1, so SIGTERM reaches Node and `docker stop`
# is a graceful shutdown instead of a ten-second wait and a kill.
RUN apk add --no-cache dumb-init

COPY --from=deps  --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist         ./dist
COPY --from=build --chown=node:node /app/dist-server  ./dist-server
COPY --chown=node:node package.json ./

# Never run the app as root.
USER node

EXPOSE 3000

# Uses Node's global fetch — no curl in the image, nothing extra to install.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist-server/server/index.js"]
