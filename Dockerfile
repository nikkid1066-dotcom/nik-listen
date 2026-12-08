# Stage 1: Build Vite React frontend
FROM node:22-slim AS web-builder
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# Stage 2: Run Python Flask + Gunicorn serving API + built frontend
FROM python:3.12-slim
WORKDIR /app
COPY api/requirements.txt ./api/
RUN pip install --no-cache-dir -r api/requirements.txt
COPY api/ ./api/
COPY --from=web-builder /app/web/dist ./web/dist

ENV PORT=10000
EXPOSE 10000
CMD ["sh", "-c", "gunicorn --chdir api --bind 0.0.0.0:${PORT:-10000} --workers 2 --threads 8 --timeout 120 app:app"]
