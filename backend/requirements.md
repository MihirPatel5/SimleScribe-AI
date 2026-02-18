# Project Requirements: SmileScribeAI

## Phase 1: Backend Setup & Core Services

### Project & Database Setup
- Initialize the Flask app, run the final database scripts, and configure all environment variables.

### Implement Simplified User Authentication
- Build the backend logic for a basic user registration `and login. Defer multi-step verification for this version.

### Implement Patient & Workplace API
- Build the backend endpoints to create a single workplace and to handle the “Find or Add Patient” workflow.

### Manually Seed Initial Data (or step 5 below, depending on cost to build this option for POC)
- Directly insert a few standard note templates and product-to-generic-term mappings into the database. This bypasses the need for the admin UI for this initial test.

### Preferred Option: Setup Add Text Block/Add Products
- Build admin UI’s for this functionality of adding standard note templates and product-to-generic-term mappings into the database.

---

## Phase 2: The Note Generation Engine

### Integrate Speech-to-Text Service
- Connect the backend to the chosen STT provider (e.g., Cloud API).

### Build Template & Substitution Logic
- Write the core Python code that finds the correct template based on keywords and replaces generic terms with the specific products defined for the workplace.

### Implement PDF Generation & Emailing
- Integrate a PDF library and an email service (like SendGrid) to create and send the final note to the practice’s email address.

---

## Phase 3: Frontend Implementation

### Build UI Components
- Using the provided UI mockups, build the frontend screens for login, the main dashboard, patient management, and the note-taking flow.

### Connect UI to Backend API
- Make the application interactive by linking all frontend forms and buttons to their corresponding backend API endpoints.

---

## Phase 4: Testing & Deployment

### End-to-End Testing
- Perform thorough testing of the complete note-generation flow to find and fix bugs.

### Deploy for Live Testing
- Set up a single Heroku server and deploy the application for the founder to begin testing in a live practice environment.
