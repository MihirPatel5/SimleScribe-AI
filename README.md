# SmileScribe AI

SmileScribe AI is a full-stack web application for modern dental practice management. It helps clinics manage patients, generate structured treatment notes, and streamline email communication, with a separate admin area for configuring templates and products.

## Live Application

- **Production URL**: `https://dental-note-ai-0918c3f8881d.herokuapp.com/` (Branch: `main` / `stage`)
- **Production API**: `https://dental-note-ai-api-facb03337757.herokuapp.com/health/`
- **Staging URL**: `https://dental-note-ai-staging.herokuapp.com/` (Branch: `dev`)
- **Staging API**: `https://dental-note-ai-api-staging.herokuapp.com/health/`

> **Health Check**: Endpoint `/health/` returns `{"status": "ok", "environment": "staging|production"}`

## Main Features

### Patient Management (Clinic Users)

- **Login**
  - Secure authentication for clinic staff to access the dashboard and patient tools.

- **Register**
  - Patient-facing and internal registration flows are integrated into the product onboarding.

- **Workplace Creation**
  - Create and manage workplaces/locations for your clinic.
  - Each workplace can have its own patients and notes.

- **Patient Creation**
  - Add new patients with demographic and contact details.
  - View and manage patient lists from the dashboard.

- **Generate Note**
  - Create structured treatment notes using voice input, templates, or keywords.
  - Notes can be generated from predefined templates to keep documentation consistent.

- **Send Email to Patient**
  - Send generated notes to patients via email directly from the application.
  - Supports sending post-treatment information and summaries.

### Admin Management (Admin Area)

- **Admin Login**
  - Dedicated admin login to access the admin dashboard and configuration tools.

- **Template Creation**
  - Create and manage note templates used for generating treatment notes.
  - Templates define the structure and content blocks for clinicians to use.

- **Post-Op Template Creation**
  - Configure post-operative instruction templates for different treatments.
  - These templates can be included in patient emails and documentation.

- **Care Call Template Creation**
  - Define care call templates for follow-up communication with patients.
  - Helps standardize aftercare and follow-up processes.

- **Placeholder Creation**
  - Create and manage placeholders for dynamic content (for example, patient name, date, procedure details) inside templates.
  - Placeholders are replaced at runtime when generating notes or emails.

- **Product Creation**
  - Manage products or services related to dental treatments.
  - Products can be linked to notes or templates for consistent naming and billing.

---

## Tech Stack

*   **Backend**: Django, Django REST Framework
*   **Frontend**: React, Vite, Tailwind CSS
*   **Database**: SQLite (for development)
*   **Containerization**: Docker, Docker Compose
*   **Reverse Proxy**: Nginx

## Project Setup

1.  **Clone the repository:**
    ```sh
    git clone <repository-url>
    cd SmileScribeAI
    ```

2.  **Environment Variables:**
    This project uses `.env` files for environment variables. You will need to create one for the backend.

    *   **Backend**: Create a `.env` file in the `backend` directory. You can copy the example file if it exists, or create a new one.
        ```
        # backend/.env
        SECRET_KEY='your-secret-key'
        DEBUG=True
        ALLOWED_HOSTS=127.0.0.1,localhost

        # Make the MYSQL_DB=True and POSTGRES_DB=False if you want to use MySQL Database
        MYSQL_DB=False

        # Make the POSTGRES_DB=True and MYSQL_DB=False if you want to use MySQL Database
        POSTGRES_DB=False

        # MySQL Setup
        MYSQL_DB_NAME=database_name
        MYSQL_DB_USER=database_username
        MYSQL_DB_PASSWORD=database_password
        MYSQL_DB_HOST=localhost
        MYSQL_DB_PORT=3306

        # PostgreSQL Setup
        POSTGRES_DB_NAME=database_name
        POSTGRES_DB_USER=database_username
        POSTGRES_DB_PASSWORD=database_password
        POSTGRES_DB_HOST=localhost
        POSTGRES_DB_PORT=5433

        # Email Credentials ( Warning: Please fill up the email credentials before using this application )
        EMAIL_HOST=smtp.gmail.com
        EMAIL_PORT=587
        EMAIL_USE_TLS=True
        EMAIL_HOST_USER=example@gmail.com
        EMAIL_HOST_PASSWORD=host_password

        # Twilio Credentials
        TWILIO_ACCOUNT_SID=twilio_account_sid
        TWILIO_AUTH_TOKEN=twilio_auth_token
        TWILIO_PHONE_NUMBER=twilio_phone_number

        # Stripe Credentials
        STRIPE_PUBLIC_KEY=stripe_public_key
        STRIPE_SECRET_KEY=stripe_secret_key
        STRIPE_WEBHOOK_SECRET=stripe_webhook_secret

        # Google Cloud Storage Credentials
        GS_BUCKET_NAME=google_cloud_storage_bucket_name
        GS_PROJECT_ID=google_cloud_project_id

        # ReCaptcha Credentials
        RECAPTCHA_SITE_KEY=recaptcha_site_key
        RECAPTCHA_SECRET_KEY=recaptcha_secret_key
        ```

---

## Running with Docker (Recommended)

This is the easiest way to get the application up and running.

### Prerequisites

*   [Docker](https://docs.docker.com/get-docker/)
*   [Docker Compose](https://docs.docker.com/compose/install/)

### Instructions

1.  **Build and run the application:**
    From the root directory of the project, run the following command:
    ```sh
    docker-compose up --build -d
    ```
    This command will build the Docker images and start all the services in detached mode.

2.  **Access the application:**
    Once the containers are running, you can access the application in your web browser at:
    [http://localhost:8000](http://localhost:8000)

3.  **Stopping the Application:**
    To stop the application and remove the containers, run the following command:
    ```sh
    docker-compose down
    ```

---

## Running Manually

If you prefer to run the services without Docker, follow these steps.

### Prerequisites

*   [Python](https://www.python.org/downloads/) (3.10 or newer)
*   [Node.js](https://nodejs.org/en/download/) (20.x or newer) and npm

### Backend Setup

1.  **Navigate to the backend directory:**
    ```sh
    cd backend
    ```

2.  **Create and activate a virtual environment:**
    ```sh
    python -m venv venv
    source venv/bin/activate  # On Windows, use `venv\Scripts\activate`
    ```

3.  **Install dependencies:**
    ```sh
    pip install -r requirements.txt
    ```

4.  **Run database migrations:**
    ```sh
    python manage.py migrate
    ```

5.  **Start the backend server:**
    ```sh
    python manage.py runserver
    ```
    The backend will be running on `http://127.0.0.1:8000`.

### Frontend Setup

1.  **Open a new terminal** and navigate to the frontend directory:
    ```sh
    cd frontend
    ```

2.  **Install dependencies:**
    ```sh
    npm install
    ```

3.  **Start the frontend development server:**
    ```sh
    npm run dev
    ```
    The frontend will be running on `http://localhost:5173` (or another port if 5173 is busy). API requests to `/api` will be automatically proxied to the backend running on port 8000, thanks to the configuration in `vite.config.js`.


# Use this command to check your code quality and score
```sh
# install pre-commit
pre-commit install

# run pre-commit
pre-commit run --all-files
```
