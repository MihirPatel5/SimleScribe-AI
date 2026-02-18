# Use an official Python runtime as a parent image
FROM python:3.11-slim

# Set environment variables
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# Set the working directory in the container
WORKDIR /app

# Install system dependencies for mysqlclient
RUN apt-get update && apt-get install -y pkg-config default-libmysqlclient-dev build-essential libpango-1.0-0 libpangocairo-1.0-0 libcairo2 libgdk-pixbuf-xlib-2.0-0 libffi-dev shared-mime-info

# Install dependencies
COPY requirements.txt /app/
RUN pip install --no-cache-dir -r requirements.txt

# Copy the rest of the backend application code
COPY . /app/

# Collect static files
# Set minimal required env vars for collectstatic (SECRET_KEY is required by Django)
# Using a dummy key is safe here - it's only used during build for file collection
# DEBUG=True ensures ALLOWED_HOSTS gets a default value during build
RUN SECRET_KEY="dummy-key-for-build-only" \
    ENVIRONMENT="development" \
    DEBUG="True" \
    python manage.py collectstatic --noinput

# Run the application using Gunicorn
CMD gunicorn --bind 0.0.0.0:$PORT dentalnote.wsgi
