FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir -p /var/lib/asgard && chown node:node /var/lib/asgard
COPY --chown=node:node server.mjs simulation.mjs campaign.mjs empire.mjs league-store.mjs ./
COPY --chown=node:node public/ ./public/
COPY --chown=node:node reference/Unciv-MPL-2.0.txt ./reference/Unciv-MPL-2.0.txt
USER node
ENV ASGARD_DATA=/var/lib/asgard
CMD ["node", "server.mjs"]
