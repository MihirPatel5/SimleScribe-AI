# SmileScribe AI - Project Documentation

## 1. Project Overview

**SmileScribe AI** is a comprehensive, multi-tenant web application designed to streamline clinical note-taking for dental professionals. It facilitates the management of patients, clinical notes, and templates, using AI to assist in generating accurate and detailed dental records.

### Key Features
*   **Multi-Tenancy**: Isolated environments for different dental clinics (tenants).
*   **Role-Based Access Control**: Distinct roles for Super Admins, Tenant Admins (Practice Managers), and Users (Dentists).
*   **AI-Powered Note Generation**: Automated creation of clinical notes based on templates and keywords.
*   **Template Management**: Powerful DSL (Domain Specific Language) for creating dynamic, logic-based note templates.
*   **Product Management**: Database of dental products, manufacturers, and generic terms.
*   **Patient Management**: Secure handling of patient data, separated by tenant.

---

## 2. Multi-Tenancy & Tenant Flow

The application uses `django-tenants` to implement a **Shared Database, Separate Schemas** architecture. This ensures strict data isolation while sharing the same application code.

### Architecture
*   **Public Schema (`public`)**: Hosts shared data and system-wide configurations.
    *   **Tenants**: Registry of all clinics (`Tenant` model) and their domains (`Domain` model).
    *   **Global Templates**: Standard templates managed by Super Admins, visible to all tenants.
    *   **Global Placeholders**: Standard placeholders (e.g., `{patient_name}`) available to all.
    *   **Products & Manufacturers**: Shared catalogue of dental products.
*   **Tenant Schemas (`tenant1`, `tenant2`, ...)**: Isolated data for each clinic.
    *   **Patients**: Patient records are private to the tenant.
    *   **Clinical Notes**: Notes and histories are private.
    *   **Workplaces & Users**: Specific configuration for the clinic.
    *   **Custom Templates**: Clinic-specific templates or overrides.

### Tenant Flow
1.  **Request Routing**:
    *   The application identifies the tenant based on the **subdomain** of the incoming request (e.g., `clinic1.dentalnote.ai`).
    *   If the domain matches a registered Tenant, the database connection switches to that tenant's **schema**.
    *   If the domain is the primary domain (e.g., `admin.dentalnote.ai` or `localhost`), it maps to the **public** schema.

2.  **Data Isolation**:
    *   All database queries are automatically scoped to the active schema.
    *   A generic query like `Patient.objects.all()` returns only patients for `clinic1` when accessed via `clinic1.dentalnote.ai`.

3.  **Cross-Schema Access (Special Cases)**:
    *   **Global Templates/Placeholders**: The system explicitly switches to the `public` schema context to fetch global assets to display them within a tenant's view. Unique logic (shadowing) ensures tenant-specific overrides take precedence over global defaults.

---

## 3. Admin Side Description

The administration interface is split into two distinct levels based on the user's role and the active schema.

### A. Super Admin (Public Schema)
*   **Access**: Accessed via the root domain (e.g., `admin.dentalnote.ai`).
*   **Capabilities**:
    *   **Tenant Management**: Onboard new clinics, manage domains, and subscription plans.
    *   **Global Content Management**:
        *   **Note Templates**: Create and edit standard templates used by all clinics.
        *   **Placeholders**: Define global placeholders like `{tooth_number}` or `{date}`.
        *   **Products**: Maintain the master list of dental products and categories.
        *   **Post-Op Instructions**: Manage standard instruction PDFs and scripts.
    *   **User Management**: Manage system-wide staff and superusers.

### B. Tenant Admin / Practice Manager (Tenant Schema)
*   **Access**: Accessed via the clinic's subdomain (e.g., `myclinic.dentalnote.ai`).
*   **Capabilities**:
    *   **Practice Management**: Configure workplace details, operating hours, and preferences.
    *   **Staff Management**: Add and manage Dentists (Users) and Assistants specific to the clinic.
    *   **Template Customization**:
        *   Create custom templates unique to the clinic.
        *   "Shadow" global templates to customize them for local needs.
    *   **Placeholder Management**: Define clinic-specific placeholders (e.g., `{clinic_phone}`).
    *   **Patient & Note Oversight**: View and manage patient records and note histories for the clinic.
    *   **Billing**: Manage the clinic's subscription and payment methods.

### Key Admin Interfaces (Frontend)
*   **Wizard-Based Template Editor**: A visual editor (`TemplateWizard` & `EditDependentOptionBlockModal`) allows admins to build complex logic trees for notes without writing raw code.
*   **Product Master List**: Interface (`AddProducts.jsx`) to bulk upload or manually manage dental products.
*   **User Management**: Dashboard (`UserManagement.jsx`) to invite dentists and assign roles.
