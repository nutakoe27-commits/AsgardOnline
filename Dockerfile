FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir -p /var/lib/asgard && chown node:node /var/lib/asgard
COPY --chown=node:node RELEASE_NAME server.mjs simulation.mjs campaign.mjs empire.mjs league-store.mjs kingdom-store.mjs kingdom-persistence.mjs solo-store.mjs solo-engine.mjs hex-migrate.mjs hall-store.mjs lobby-worlds.mjs lobby-account.mjs lobby-store.mjs supplies.mjs ./
COPY --chown=node:node public/ ./public/
COPY --chown=node:node reference/MPL-2.0.txt reference/NOTICE.txt reference/emblem-credits.txt reference/three-license.txt ./reference/
COPY --chown=node:node crm/ ./crm/
USER node
ENV ASGARD_DATA=/var/lib/asgard
CMD ["node", "server.mjs"]
