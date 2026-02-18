#!/bin/bash

# Exit immediately if a command exits with a non-zero status.
set -e

# --- Environment Detection ---
# Usage: ./deploy.sh [production|staging]
ENV=${1:-production}

if [ "$ENV" = "staging" ]; then
    BACKEND_APP="dental-note-ai-api-staging"
    FRONTEND_APP="dental-note-ai-staging"
    BACKEND_URL="https://dental-note-ai-api-staging-4dcfe9511c66.herokuapp.com"
    ENV_FILE="backend/.env.staging"
else
    BACKEND_APP="dental-note-ai-api"
    FRONTEND_APP="dental-note-ai"
    BACKEND_URL="https://dental-note-ai-api-facb03337757.herokuapp.com"
    ENV_FILE="backend/.env.production"
fi

echo "🚀 Starting $ENV deployment to Heroku..."

# --- Load Environment Variables ---
if [ ! -f "$ENV_FILE" ]; then
    echo "❌ Error: $ENV_FILE not found!"
    exit 1
fi

echo "📄 Loading environment variables from $ENV_FILE..."
set -a  # automatically export all variables
. "$ENV_FILE"
set +a

# --- Login ---
echo "🔑 Ensuring Heroku login..."
# heroku container:login

# --- Backend Deployment ---
echo "📦 Deploying Backend to $BACKEND_APP..."
cd backend

# Update the requirements.txt file (optional if using Docker, but kept from original)
echo "Updating requirements.txt..."
if [ -d "../../myenv" ]; then
    . ../../myenv/bin/activate
    pip freeze > requirements.txt
    deactivate
fi

# Build and push the Docker image
echo "🏗️  Building and pushing backend Docker image..."
heroku container:push web --app $BACKEND_APP

# Release the new container
echo "☁️  Releasing backend container..."
heroku container:release web --app $BACKEND_APP

# Run migrations
echo "🏃 Running migrations..."
heroku run python manage.py migrate --app $BACKEND_APP

# Set Environment Variables
echo "⚙️  Setting environment variables for $ENV..."
heroku config:set ENVIRONMENT=$ENV DEBUG=False --app $BACKEND_APP

# Set common environment variables from .env file
if [ "$ENV" = "production" ]; then
    echo "🔐 Setting production environment variables..."
    heroku config:set \
        DEEPGRAM_API_KEY="$DEEPGRAM_API_KEY" \
        EMAIL_HOST_USER="$EMAIL_HOST_USER" \
        DEFAULT_FROM_EMAIL="$DEFAULT_FROM_EMAIL" \
        SMTP_CHANNEL="$SMTP_CHANNEL" \
        SMTP_API_KEY="$SMTP_API_KEY" \
        RECAPTCHA_SECRET_KEY="$RECAPTCHA_SECRET_KEY" \
        RECAPTCHA_SITE_KEY="$RECAPTCHA_SITE_KEY" \
        SECRET_KEY="$SECRET_KEY" \
        ALLOWED_HOSTS="$ALLOWED_HOSTS" \
        CSRF_TRUSTED_ORIGINS="$CSRF_TRUSTED_ORIGINS" \
        TWILIO_ACCOUNT_SID="$TWILIO_ACCOUNT_SID" \
        TWILIO_AUTH_TOKEN="$TWILIO_AUTH_TOKEN" \
        TWILIO_PHONE_NUMBER="$TWILIO_PHONE_NUMBER" \
        DATABASE_URL="$DATABASE_URL" \
        GS_BUCKET_NAME="$GS_BUCKET_NAME" \
        GS_PROJECT_ID="$GS_PROJECT_ID" \
        GOOGLE_APPLICATION_CREDENTIALS_JSON="$(cat credential/gsc_key.json)" \
        STRIPE_PAYMENT_LINK_URL="$STRIPE_PAYMENT_LINK_URL" \
        --app $BACKEND_APP

elif [ "$ENV" = "staging" ]; then
    echo "🔐 Setting staging environment variables..."
    heroku config:set \
        EMAIL_HOST_USER="$EMAIL_HOST_USER" \
        DEFAULT_FROM_EMAIL="$DEFAULT_FROM_EMAIL" \
        SMTP_CHANNEL="$SMTP_CHANNEL" \
        SMTP_API_KEY="$SMTP_API_KEY" \
        SECRET_KEY="$SECRET_KEY" \
        ALLOWED_HOSTS="$ALLOWED_HOSTS" \
        CSRF_TRUSTED_ORIGINS="$CSRF_TRUSTED_ORIGINS" \
        GS_BUCKET_NAME="$GS_BUCKET_NAME" \
        GS_PROJECT_ID="$GS_PROJECT_ID" \
        GOOGLE_APPLICATION_CREDENTIALS_JSON="$(cat credential/gsc_key.json)" \
        TWILIO_ACCOUNT_SID="$TWILIO_ACCOUNT_SID" \
        TWILIO_AUTH_TOKEN="$TWILIO_AUTH_TOKEN" \
        TWILIO_PHONE_NUMBER="$TWILIO_PHONE_NUMBER" \
        --app $BACKEND_APP
fi

echo "✅ Backend deployment to $BACKEND_APP complete."
cd ..

# --- Frontend Deployment ---
echo "🚀 Starting frontend deployment to $FRONTEND_APP..."
cd frontend

# Build and push the Docker image
echo "🏗️  Building and pushing frontend Docker image..."
heroku container:push web --app $FRONTEND_APP

# Release the new container
echo "☁️  Releasing frontend container..."
heroku container:release web --app $FRONTEND_APP

# Set Frontend API Pointer
echo "⚙️  Setting VITE_API_BASE_URL to $BACKEND_URL..."
heroku config:set VITE_API_BASE_URL=$BACKEND_URL --app $FRONTEND_APP

echo "✅ Frontend deployment to $FRONTEND_APP complete."
cd ..

echo "

🎉 All deployments finished successfully!"
