"""PDF utility functions for the core application."""

from pypdf import PdfReader


def extract_text_from_pdf(pdf_file):
    """Extract text content from a PDF file."""
    try:
        # Reset file pointer to beginning
        pdf_file.seek(0)

        # Create PDF reader object
        pdf_reader = PdfReader(pdf_file)

        # Extract text from all pages
        text_content = ""
        for page in pdf_reader.pages:
            text_content += page.extract_text() + "\n"

        # Clean up the extracted text
        text_content = text_content.strip()

        # Reset file pointer back to beginning for potential future use
        pdf_file.seek(0)

        return text_content

    except Exception:  # pylint: disable=broad-exception-caught
        # Return empty string if PDF extraction fails
        return ""
