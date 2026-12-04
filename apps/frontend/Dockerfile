# syntax=docker/dockerfile:1
FROM node:22-alpine AS build

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY . .

ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

FROM nginx:stable-alpine

RUN apk add --no-cache ca-certificates

ENV API_TARGET=http://backend:8080 \
    NGINX_ENVSUBST_FILTER="^API_TARGET$"

COPY --from=build /app/dist /usr/share/nginx/html

COPY --chmod=755 <<'ENVSH' /docker-entrypoint.d/19-api-target.envsh
#!/bin/sh
export API_TARGET="${API_TARGET%/}"
ENVSH

COPY <<'NGINX' /etc/nginx/templates/default.conf.template
server {
    listen 5173;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;
    client_max_body_size 55m;

    location ^~ /api/ {
        proxy_pass ${API_TARGET}/;
        proxy_http_version 1.1;
        proxy_set_header Host $proxy_host;
        proxy_read_timeout 95s;
        proxy_ssl_server_name on;
        proxy_ssl_verify on;
        proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;
    }

    location ~ \.mjs$ {
        types { application/javascript mjs; }
        try_files $uri =404;
    }

    location /assets/ {
        try_files $uri =404;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
NGINX

EXPOSE 5173

CMD ["nginx", "-g", "daemon off;"]
