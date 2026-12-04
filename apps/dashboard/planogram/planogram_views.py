
"""
AlwaysSmile - Planogram Views.

Handles dashboard, fixture planograms, product catalogue,
product assignments, component management and JSON endpoints.
Business logic belongs in the service layer.
"""

import json

from django.contrib import messages
from django.core.exceptions import ValidationError
from django.db import transaction
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_GET, require_POST

from apps.dashboard.models import (
    Building,
    Fixture,
    FixtureShelf,
    PlanogramItem,
)

from apps.dashboard.planogram.planogram_service import (
    add_product_to_fixture as add_planogram_product,
    get_fixture_planogram,
    get_or_create_planogram,
    remove_planogram_item,
    reorder_planogram_items,
    serialize_planogram_item,
    update_planogram_item,
)

from apps.dashboard.planogram.product_service import (
    get_product_by_external_id,
    get_products,
    synchronize_products,
)

from apps.dashboard.planogram.fixture_service import (
    serialize_fixture_components,
    update_fixture_components,
)

from apps.dashboard.planogram.view_helpers import (
    get_fixture_or_404,
    is_ajax_request,
)


# ============================================================
# DASHBOARD
# ============================================================

def planogram_dashboard(request):
    buildings = Building.objects.prefetch_related(
        "floors__rooms",
        "floors__fixtures",
    ).order_by("id")

    fixture_id = request.GET.get("fixture")
    selected_fixture = (
        get_fixture_or_404(
            fixture_id,
            select_related=("floor", "floor__building"),
        )
        if fixture_id else None
    )

    return render(request, "dashboard/planogram/dashboard.html", {
        "buildings": buildings,
        "selected_fixture": selected_fixture,
    })


# ============================================================
# FIXTURE PLANOGRAM PAGE
# ============================================================


def fixture_planogram(request, fixture_id):
    fixture = get_fixture_or_404(
        fixture_id,
        select_related=("floor", "floor__building"),
    )

    # Initialize an empty planogram if one does not exist.
    planogram = get_or_create_planogram(fixture)

    items = planogram.items.select_related("product").order_by(
        "position", "id"
    )

    return render(request, "dashboard/planogram/fixture_planogram.html", {
        "fixture": fixture,
        "planogram": planogram,
        "planogram_items": items,
        "total_products": items.count(),
    })



# ============================================================
# PRODUCT CATALOGUE
# ============================================================

def product_catalog(request):
    search = request.GET.get("search", "").strip()

    return render(request, "dashboard/planogram/product_catalog.html", {
        "products": get_products(search),
        "search": search,
    })


# ============================================================
# PRODUCT SYNCHRONIZATION
# ============================================================

@require_POST
def synchronize_product_catalog(request):
    try:
        synchronize_products()
        messages.success(request, "Merchandise catalogue synchronized successfully.")
    except Exception:
        messages.error(
            request,
            "Product synchronization failed. Please check the product service and try again.",
        )

    return redirect("product_catalog")


# ============================================================
# ADD PRODUCT TO FIXTURE
# ============================================================

@require_POST
def add_fixture_product(request, fixture_id):
    fixture = get_fixture_or_404(fixture_id)
    ajax = is_ajax_request(request)

    try:
        external_id = request.POST.get("external_id", "")

        if not external_id.isdigit() or int(external_id) < 1:
            raise ValidationError("A valid product ID is required.")

        # product = get_product_by_external_id(external_id)

        add_kwargs = {
            "fixture": fixture,
            "product": external_id,
            "quantity": request.POST.get("quantity", "1"),
            "facings": request.POST.get("facings", "1"),
        }

        if "component_id" in request.POST:
            add_kwargs["component_id"] = request.POST.get("component_id")

        item = add_planogram_product(**add_kwargs)

        message = f"{item.product.title} added to {fixture.name}."

        if ajax:
            return JsonResponse({
                "success": True,
                "item": serialize_planogram_item(item),
                "message": message,
            }, status=201)

        messages.success(request, message)

    except ValidationError as exc:
        if ajax:
            return JsonResponse({
                "success": False,
                "error": str(exc),
            }, status=400)

        messages.error(request, str(exc))

    return redirect(
        "fixture_planogram",
        fixture_id=fixture.id,
    )

# ============================================================
# REMOVE PRODUCT FROM FIXTURE
# ============================================================


@require_POST
def remove_fixture_product(request, fixture_id, item_id):

    fixture = get_fixture_or_404(fixture_id)
    ajax = is_ajax_request(request)

    item = get_object_or_404(
        PlanogramItem.objects.select_related(
            "product", "planogram"
        ),
        pk=item_id,
        planogram__fixture=fixture,
    )

    product_name = item.product.title

    try:

        if remove_planogram_item(item):

            message = (
                f"{product_name} removed from {fixture.name}."
            )

            if ajax:
                return JsonResponse({
                    "success": True,
                    "item_id": item_id,
                    "message": message,
                })

            messages.success(request, message)

        else:

            message = "The product was already removed."

            if ajax:
                return JsonResponse({
                    "success": True,
                    "message": message,
                })

            messages.warning(request, message)

    except ValidationError as exc:

        if ajax:
            return JsonResponse({
                "success": False,
                "error": str(exc),
            }, status=400)

        messages.error(request, str(exc))

    return redirect(
        "fixture_planogram",
        fixture_id=fixture.id
    )

# ============================================================
# UPDATE PRODUCT QUANTITY, FACINGS AND SHELF
# ============================================================

@require_POST
def update_fixture_product(request, fixture_id, item_id):
    fixture = get_fixture_or_404(fixture_id)
    ajax = is_ajax_request(request)

    try:
        with transaction.atomic():
            item = get_object_or_404(
                PlanogramItem.objects.select_related(
                    "product", "planogram"
                ).select_for_update(),
                pk=item_id,
                planogram__fixture=fixture,
            )

            update_data = {
                "quantity": request.POST.get("quantity", item.quantity),
                "facings": request.POST.get("facings", item.facings),
            }

            if "component_id" in request.POST:
                update_data["component_id"] = request.POST.get("component_id")

            updated = update_planogram_item(item, update_data)

            if "shelf_id" in request.POST:
                shelf_id = request.POST["shelf_id"]

                updated.shelf = (
                    None
                    if shelf_id in ("", "null", "None")
                    else get_object_or_404(
                        FixtureShelf,
                        pk=shelf_id,
                        fixture=fixture,
                    )
                )
                updated.save(update_fields=["shelf"])

        message = f"{updated.product.title} updated successfully."

        if ajax:
            return JsonResponse({
                "success": True,
                "item_id": updated.id,
                "shelf_id": updated.shelf_id,
                "message": message,
            })

        messages.success(request, message)

    except ValidationError as exc:
        if ajax:
            return JsonResponse({
                "success": False,
                "error": str(exc),
            }, status=400)

        messages.error(request, str(exc))

    return redirect("fixture_planogram", fixture_id=fixture.id)


# ============================================================
# FIXTURE PLANOGRAM JSON DATA
# ============================================================

def fixture_planogram_data(request, fixture_id):
    fixture = get_fixture_or_404(
        fixture_id,
        select_related=("floor", "floor__building"),
        prefetch_related=("components", "shelves"),
    )

    planogram = get_fixture_planogram(fixture)

    items = [
        {
            **serialize_planogram_item(item),
            "shelf_id": item.shelf_id,
        }
        for item in planogram.items.select_related(
            "product", "shelf"
        ).order_by("position", "id")
    ] if planogram else []

    assigned = {}

    for item in items:
        if item["shelf_id"] is not None:
            assigned.setdefault(item["shelf_id"], []).append(item)

    components = serialize_fixture_components(fixture)

    shelves = [
        {
            "id": shelf.id,
            "name": shelf.name,
            "width": str(shelf.width),
            "depth": str(shelf.depth),
            "height": str(shelf.height),
            "position": shelf.position,
            "items": assigned.get(shelf.id, []),
        }
        for shelf in fixture.shelves.all()
    ]

    unassigned = [
        item for item in items
        if item["shelf_id"] is None
    ]

    return JsonResponse({
        "success": True,
        "fixture": {
            "id": fixture.id,
            "name": fixture.name,
            "type": fixture.fixture_type,
            "fixture_type": fixture.fixture_type,
            "floor_id": fixture.floor_id,
            "floor_name": fixture.floor.name,
            "room_id": fixture.room_id,
            "x": str(fixture.x),
            "y": str(fixture.y),
            "width": str(fixture.width),
            "depth": str(fixture.depth),
            "color": fixture.color,
        },
        "planogram_id": planogram.id if planogram else None,
        "components": components,
        "total_components": len(components),
        "shelves": shelves,
        "total_shelves": len(shelves),
        "items": items,
        "unassigned_items": unassigned,
        "total_items": len(items),
    })


# ============================================================
# COMPONENT MANAGEMENT HELPERS
# ============================================================

def get_component_configuration(fixture):
    return [
        {
            "id": c.id,
            "name": c.name,
            "type": c.component_type,
            "width": str(c.width),
            "depth": str(c.depth),
            "height": str(c.height),
            "position": c.position,
            "offset_x": str(c.offset_x),
            "offset_y": str(c.offset_y),
            "elevation": str(c.elevation),
            "settings": c.settings,
        }
        for c in fixture.components.all().order_by("position", "id")
    ]


def save_component_configuration(fixture, components):
    update_fixture_components(fixture, components)
    return serialize_fixture_components(fixture)


def parse_component_request(request):
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise ValidationError("Request body must contain valid JSON.")

    if not isinstance(data, dict):
        raise ValidationError("Component data must be a JSON object.")

    return data


def component_error_response(exc):
    return JsonResponse({
        "success": False,
        "errors": getattr(exc, "messages", [str(exc)]),
    }, status=400)


# ============================================================
# FIXTURE COMPONENT API
# ============================================================

@require_GET
def fixture_components(request, fixture_id):
    fixture = get_fixture_or_404(fixture_id)

    return JsonResponse({
        "success": True,
        "fixture_id": fixture.id,
        "components": serialize_fixture_components(fixture),
    })


@require_POST
def add_fixture_component(request, fixture_id):
    fixture = get_fixture_or_404(fixture_id)

    try:
        data = parse_component_request(request)

        if "id" in data:
            raise ValidationError("Component IDs are assigned automatically.")

        components = get_component_configuration(fixture)
        components.append(data)

        return JsonResponse({
            "success": True,
            "message": "Component created successfully.",
            "components": save_component_configuration(fixture, components),
        }, status=201)

    except ValidationError as exc:
        return component_error_response(exc)


@require_POST
def update_fixture_component(request, fixture_id, component_id):
    fixture = get_fixture_or_404(fixture_id)

    try:
        data = parse_component_request(request)

        if "id" in data:
            raise ValidationError("Component ID cannot be changed.")

        components = get_component_configuration(fixture)

        target = next(
            (c for c in components if c["id"] == component_id),
            None,
        )

        if target is None:
            raise ValidationError("Component does not belong to this fixture.")

        target.update(data)

        return JsonResponse({
            "success": True,
            "message": "Component updated successfully.",
            "components": save_component_configuration(fixture, components),
        })

    except ValidationError as exc:
        return component_error_response(exc)


@require_POST
def delete_fixture_component(request, fixture_id, component_id):
    fixture = get_fixture_or_404(fixture_id)

    try:
        components = get_component_configuration(fixture)
        remaining = [c for c in components if c["id"] != component_id]

        if len(remaining) == len(components):
            raise ValidationError("Component does not belong to this fixture.")

        return JsonResponse({
            "success": True,
            "message": "Component deleted successfully.",
            "components": save_component_configuration(fixture, remaining),
        })

    except ValidationError as exc:
        return component_error_response(exc)


# ============================================================
# REORDER FIXTURE PRODUCTS
# ============================================================

@require_POST
def reorder_fixture_products(request, fixture_id):
    """Reorder all products within a fixture planogram."""

    fixture = get_fixture_or_404(fixture_id)

    try:
        payload = json.loads(request.body)

        if not isinstance(payload, dict):
            raise ValidationError("Invalid request data.")

        entries = payload.get("items")

        if not isinstance(entries, list):
            raise ValidationError("Items must be supplied as a list.")

        submitted = []
        item_ids = set()
        positions = set()

        for entry in entries:
            if not isinstance(entry, dict):
                raise ValidationError("Invalid item data.")

            item_id = entry.get("id")
            position = entry.get("position")

            if "id" not in entry or "position" not in entry:
                raise ValidationError(
                    "Each item requires an ID and position."
                )

            if (
                isinstance(item_id, bool)
                or not isinstance(item_id, int)
                or item_id < 1
            ):
                raise ValidationError("Invalid planogram item ID.")

            if (
                isinstance(position, bool)
                or not isinstance(position, int)
                or position < 0
            ):
                raise ValidationError("Invalid item position.")

            if item_id in item_ids:
                raise ValidationError("Duplicate item IDs are not allowed.")

            if position in positions:
                raise ValidationError("Duplicate positions are not allowed.")

            item_ids.add(item_id)
            positions.add(position)
            submitted.append((item_id, position))

        if positions != set(range(len(submitted))):
            raise ValidationError(
                "Positions must be consecutive, starting at zero."
            )

        ordered_ids = [
            item_id
            for item_id, _ in sorted(submitted, key=lambda item: item[1])
        ]

        planogram = get_or_create_planogram(fixture)
        reordered_items = reorder_planogram_items(
            planogram,
            ordered_ids,
        )

        return JsonResponse({
            "success": True,
            "message": "Planogram positions updated.",
            "items": [
                {"id": item.id, "position": item.position}
                for item in reordered_items
            ],
        })

    except (json.JSONDecodeError, UnicodeDecodeError):
        return json_error("Request body must contain valid JSON.", status=400)

    except ValidationError as exc:
        return json_error(str(exc), status=400)


