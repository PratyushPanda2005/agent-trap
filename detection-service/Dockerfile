FROM python:3.12-slim

WORKDIR /service
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# The model is pinned by revision and baked in, so startup needs no network.
COPY scripts ./scripts
RUN python scripts/download_model.py

COPY app ./app

RUN useradd --system service
USER service

ENV DETECTION_HOST=0.0.0.0 DETECTION_PORT=8000
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=6 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)"]

CMD ["python", "-m", "app.main"]
