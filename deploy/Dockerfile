FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV ENTERPRISERS_DATA=/data

COPY --chown=node:node package.json server.mjs database.mjs images.mjs backup.mjs index.html admin.html guide.json ./
COPY --chown=node:node assets ./assets
COPY --chown=node:node css ./css
COPY --chown=node:node js ./js

RUN mkdir -p /data/backups && chown -R node:node /data
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.mjs"]
