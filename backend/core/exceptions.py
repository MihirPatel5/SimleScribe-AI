from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler


def custom_exception_handler(exc, context):
    """
    Custom exception handler that adds retry_after and error_code
    to 429 Too Many Requests responses.
    """
    # Call standard exception handler first
    response = exception_handler(exc, context)

    # If this is a 429 Too Many Requests error
    if response is not None and response.status_code == 429:
        # Get wait time from the exception if available
        wait_time = getattr(exc, "wait", 60)

        # Build custom response data
        custom_data = {
            "error": "Rate limit exceeded.",
            "detail": f"Too many requests. Please wait {wait_time} seconds before trying again.",
            "retry_after": wait_time,
            "error_code": "RATE_LIMIT_EXCEEDED",
        }

        return Response(custom_data, status=status.HTTP_429_TOO_MANY_REQUESTS)

    return response
