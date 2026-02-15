FROM python:3.12-slim
WORKDIR /app
COPY services/inventory/ ./inventory/
RUN pip install --no-cache-dir nats-py
CMD ["python", "-m", "inventory.main"]
