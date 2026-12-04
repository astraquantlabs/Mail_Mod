FROM oven/bun:1.4.5

WORKDIR /app

COPY --chown=bun:bun package.json ./
RUN bun install --production

COPY --chown=bun:bun . .

RUN mkdir -p /app/data && chown -R bun:bun /app/data

ENV NODE_ENV=production
ENV DATABASE_PATH=/app/data/programming-bot.sqlite

USER bun

CMD ["bun", "run", "src/index.ts"]
