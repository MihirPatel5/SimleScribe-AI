# Heroku Deployment Commands for DentalNoteAI

This file contains all the essential commands for deploying and managing the frontend and backend applications on Heroku.

---

## Frontend Application (`dental-note-ai`)




## 1. Logging In

You'll need to do this once per session or if your credentials expire.

- **Log in to your Heroku account:**
  ```bash
  heroku login
  ```
- **Log in to the Heroku container registry:**
  ```bash
  heroku container:login
  ```

## 2. Deploying Your Application

This is a two-step process. **Remember to run these commands from your `frontend` directory.**

- **Build and push your Docker image:** This command builds the `Dockerfile` in your current directory and pushes it to Heroku's container registry.
  ```bash
  heroku container:push web --app dental-note-ai
  ```
- **Release the new container:** This makes the newly pushed container the live version of your application.
  ```bash
  heroku container:release web --app dental-note-ai
  ```

## 3. Viewing Logs

This is crucial for debugging and monitoring your application.

- **View live logs:** This command streams your application's logs to your terminal in real-time.
  ```bash
  heroku logs --tail --app dental-note-ai
  ```

## 4. Managing Your Application

- **Open your application in a browser:**
  ```bash
  heroku open --app dental-note-ai
  ```
- **Restart your application:** If your application becomes unresponsive, you can force a restart.
  ```bash
  heroku restart --app dental-note-ai
  ```
- **Run a one-off command:** You can run a command inside a new container, which is useful for debugging. For example, to start a bash session:
  ```bash
  heroku run bash --app dental-note-ai
  ```

## 5. Managing Frontend Environment Variables

If you need to add secrets or configuration variables (like API keys) to your application.

- **View current environment variables:**
  ```bash
  heroku config --app dental-note-ai
  ```
- **Set a new environment variable:**
  ```bash
  heroku config:set VARIABLE_NAME=your_value --app dental-note-ai
  ```
- **Unset an environment variable:**
  ```bash
  heroku config:unset VARIABLE_NAME --app dental-note-ai
  ```

---

## Backend Application (`dental-note-ai-api`)

These commands are for managing the Django backend application.

**Remember to run these commands from your `backend` directory.**

### 1. Deploying the Backend

- **Build and push the Docker image:**
  ```bash
  heroku container:push web --app dental-note-ai-api
  ```
- **Release the new container:**
  ```bash
  heroku container:release web --app dental-note-ai-api
  ```

### 2. Post-Deployment Setup

These commands should be run after every deployment to ensure the database and static files are up-to-date.

- **Run database migrations:**
  ```bash
  heroku run python manage.py migrate --app dental-note-ai-api
  ```
- **Collect static files:**
  ```bash
  heroku run "python manage.py collectstatic --noinput" --app dental-note-ai-api
  ```

### 3. Creating a Superuser

Run this command to create the `admin` user if it doesn't exist.

- **Create the superuser:**
  ```bash
  heroku run python manage.py createsu --app dental-note-ai-api
  ```

### 4. Viewing Backend Logs

- **View live logs:**
  ```bash
  heroku logs --tail --app dental-note-ai-api
  ```

### 5. Managing Backend Environment Variables

- **Set the trusted origins for CSRF protection:**
  ```bash
  heroku config:set CSRF_TRUSTED_ORIGINS="https://dental-note-ai-api-facb03337757.herokuapp.com" --app dental-note-ai-api
  ```
