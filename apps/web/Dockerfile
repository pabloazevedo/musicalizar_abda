FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY apps/web/package.json apps/web/package-lock.json* ./
RUN npm install
COPY apps/web/ .
COPY VERSION /VERSION
ARG VITE_APP_VERSION=
RUN VERSION_VAL="${VITE_APP_VERSION}"; \
    if [ -z "$VERSION_VAL" ]; then VERSION_VAL="$(tr -d '[:space:]' < /VERSION)"; fi; \
    echo "VITE_APP_VERSION=$VERSION_VAL" && \
    VITE_APP_VERSION="$VERSION_VAL" npm run build

FROM nginx:1.27-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
