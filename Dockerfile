# syntax=docker/dockerfile:1.7

FROM node:22-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS builder
COPY . .
RUN npx prisma generate
# NEXT_PUBLIC values are inlined by Next.js during this step. A dedicated build
# environment keeps unrelated runtime credentials out of the build process.
# QNAP overlay2 can return mkdir errno -10 under Next's parallel output writes.
# Compile in bounded tmpfs; persist only the two runtime artifacts as serial archives.
# Next copies dotenv files into standalone output; exclude them from the archive.
# Build credentials remain a BuildKit secret and never enter a copied layer.
RUN --mount=type=secret,id=env_build,target=/app/.env.production,required=true \
    --mount=type=tmpfs,target=/app/.next,size=2147483648 \
    npm run build \
    && tar --owner=1001 --group=1001 --exclude='./.env' --exclude='./.env.*' -C /app/.next/standalone -cf /tmp/next-standalone.tar . \
    && tar --owner=1001 --group=1001 -C /app/.next/static -cf /tmp/next-static.tar .

# CPU/model dependencies are installed at build time, never on an image request.
# The builder and operational image stay independent of Python.
FROM base AS rembg-deps
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv libgomp1 \
    && rm -rf /var/lib/apt/lists/*
COPY ops/rembg/requirements.txt /tmp/rembg-requirements.txt
RUN python3 -m venv /opt/rembg \
    && /opt/rembg/bin/pip install --no-cache-dir -r /tmp/rembg-requirements.txt \
    && U2NET_HOME=/opt/rembg/models /opt/rembg/bin/python -c "from rembg import new_session; new_session('u2net', providers=['CPUExecutionProvider'])" \
    && sha256sum /opt/rembg/models/u2net.onnx | cut -d ' ' -f 1 > /opt/rembg/models/u2net.sha256 \
    && chmod -R a+rX /opt/rembg/models

FROM rembg-deps AS runtime
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    WATCH_REMBG_ENABLED=1

RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs nextjs

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder /tmp/next-standalone.tar /tmp/next-static.tar /tmp/
RUN tar -xf /tmp/next-standalone.tar -C /app \
    && mkdir -p /app/.next/static \
    && tar -xf /tmp/next-static.tar -C /app/.next/static \
    && chown nextjs:nodejs /app/.next/static \
    && rm /tmp/next-standalone.tar /tmp/next-static.tar

COPY --from=builder --chown=nextjs:nodejs /app/ops/notifications ./ops/notifications
COPY --chown=nextjs:nodejs ops/rembg/segment.py ./ops/rembg/segment.py

USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node", "server.js"]

# Compatibility target for deployments that previously selected rembg-trial.
FROM runtime AS rembg-trial

# Independent recovery controller. Never start this with the application profile;
# private config, writer inventory, ingress fencing and off-site credentials must
# be commissioned first. The web app receives no Docker socket or backup key.
FROM deps AS recovery-deps
COPY tsconfig.json tailwind.config.* postcss.config.* ./
COPY src ./src
COPY ops/database ./ops/database
RUN npx esbuild ops/database/operator-ui.tsx --bundle --platform=browser --jsx=automatic --minify --define:process.env.NODE_ENV='"production"' --outfile=/recovery-ui/app.js \
    && npx tailwindcss -c ops/database/tailwind.config.cjs -i src/app/globals.css -o /recovery-ui/global.css --minify \
    && cat /recovery-ui/app.css >> /recovery-ui/global.css
FROM postgres:17-bookworm AS database-recovery
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 libatomic1 ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=base /usr/local/bin/node /usr/local/bin/node
WORKDIR /control
COPY --from=recovery-deps /app/node_modules ./node_modules
COPY --from=recovery-deps /recovery-ui /recovery-ui
COPY ops/database ./ops/database
CMD ["node", "ops/database/recovery-agent.mjs"]

# One-shot operational image; no rembg/Python dependency is added here.
FROM deps AS ops
ENV NODE_ENV=production
COPY . .
RUN npx prisma generate
CMD ["npx", "prisma", "migrate", "deploy"]

