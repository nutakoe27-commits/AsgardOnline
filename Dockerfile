FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir -p /var/lib/asgard && chown node:node /var/lib/asgard
COPY --chown=node:node server.mjs simulation.mjs campaign.mjs empire.mjs ./
COPY --chown=node:node public/ ./public/
USER node
ENV ASGARD_DATA=/var/lib/asgard
CMD ["node", "server.mjs"]
