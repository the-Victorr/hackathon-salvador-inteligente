FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN useradd --create-home --uid 10001 guarda
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
# Sem admin nem arquivos estáticos do Django: o frontend é servido pelo Caddy.
RUN mkdir -p staticfiles && chown guarda staticfiles
USER guarda
EXPOSE 8000
CMD ["sh", "-c", "python manage.py migrate --noinput && daphne -b 0.0.0.0 -p 8000 config.asgi:application"]
