# Rakit dari folder remolife:  docker build -f relay/Dockerfile -t remolife-relay .
FROM python:3.13-slim
WORKDIR /app
RUN pip install --no-cache-dir "aiohttp>=3.9"
COPY relay/relay.py ./
COPY web ./web
USER nobody
CMD ["python", "relay.py", "--host", "0.0.0.0", "--port", "8080"]
