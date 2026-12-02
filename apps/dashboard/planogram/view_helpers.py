
"""
Shared helpers for planogram views.

Responsibilities:
- Retrieve fixtures consistently.
- Detect AJAX requests.
- Standardize JSON responses.
"""

from django.http import JsonResponse
from django.shortcuts import get_object_or_404

from apps.dashboard.models import Fixture


def get_fixture_or_404(fixture_id, *, select_related=None, prefetch_related=None):
    """
    Retrieve a fixture or return HTTP 404.
    """

    queryset = Fixture.objects.all()

    if select_related:
        queryset = queryset.select_related(*select_related)

    if prefetch_related:
        queryset = queryset.prefetch_related(*prefetch_related)

    return get_object_or_404(
        queryset,
        pk=fixture_id,
    )


def is_ajax_request(request):
    """
    Determine whether the request is AJAX.
    """

    return (
        request.headers.get("X-Requested-With")
        == "XMLHttpRequest"
    )


def json_success(data=None, *, message=None, status=200):
    """
    Return a standardized successful JSON response.
    """

    response = {
        "success": True,
    }

    if data:
        response.update(data)

    if message:
        response["message"] = message

    return JsonResponse(response, status=status)


def json_error(error, *, status=400):
    """
    Return a standardized JSON error response.
    """

    return JsonResponse(
        {
            "success": False,
            "error": str(error),
        },
        status=status,
    )

