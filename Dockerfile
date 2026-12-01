# syntax=docker/dockerfile:1

# ---------- 依赖 ----------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---------- 构建 ----------
FROM node:22-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_STANDALONE=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# NEXT_PUBLIC_* 会在构建期内联进客户端 bundle，必须通过 build args 传入；
# 修改这两个值后需要重新 build。
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY

RUN npm run build

# ---------- 运行 ----------
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# 可选：镜像内安装 Python + edge-tts，启用免费的 edge-tts 语音档（镜像约 +70MB）。
# 默认 0 不安装，语音链路自动跳过本机 edge-tts，仍会尝试 Azure → 百度 → 浏览器语音。
# 另：src/lib/tts.ts 以 `python` / `py` 探测解释器，而 Alpine 只提供 python3，故补一个软链。
ARG WITH_EDGE_TTS=0
RUN if [ "$WITH_EDGE_TTS" = "1" ]; then \
      apk add --no-cache python3 py3-pip \
      && python3 -m pip install --no-cache-dir --break-system-packages edge-tts \
      && ln -sf /usr/bin/python3 /usr/local/bin/python; \
    fi

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
