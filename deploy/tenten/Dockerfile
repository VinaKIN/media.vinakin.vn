FROM node:24-bookworm-slim
WORKDIR /srv
ENV NODE_ENV=production VINAKIN_MODE=preview VINAKIN_CONTAINER=1 PORT=8080
COPY server.mjs check.mjs release.json ./
COPY site/ ./site/
USER node
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=5s --start-period=8s --retries=3 CMD ["node","check.mjs","--health"]
CMD ["node","server.mjs"]
