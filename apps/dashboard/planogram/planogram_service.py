
"""
AlwaysSmile Merchandise Planogram Service.

Responsibilities:
- Create and retrieve fixture planograms.
- Assign merchandise products to fixtures.
- Update product quantities and facings.
- Remove individual products.
- Clear planograms.
- Reorder planogram items.
- Serialize fixtures and planogram contents.
- Generate fixture summaries.
"""

from decimal import Decimal, InvalidOperation
from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Count, Sum

from apps.dashboard.models import (
    Fixture,
    FixtureComponent,
    MerchandiseProduct,
    Planogram,
    PlanogramItem,
)


# ============================================================
# CONFIGURATION
# ============================================================

MAX_QUANTITY = 10000
MAX_FACINGS = 10000

ALLOWED_ITEM_FIELDS = {
    "quantity",
    "facings",
    "position",
    "component_id",
}

_UNSET = object()

# ============================================================
# VALIDATION HELPERS
# ============================================================

def validate_saved_instance(instance, model, message):
    """Validate that an object is a saved model instance."""

    if not isinstance(instance, model):
        raise ValidationError(message)

    if instance.pk is None:
        raise ValidationError("The object must be saved first.")

    return instance


def validate_fixture(fixture):
    return validate_saved_instance(
        fixture,
        Fixture,
        "A valid fixture is required.",
    )


def validate_planogram(planogram):
    return validate_saved_instance(
        planogram,
        Planogram,
        "A valid planogram is required.",
    )


def validate_planogram_item(item):
    return validate_saved_instance(
        item,
        PlanogramItem,
        "A valid planogram item is required.",
    )


def validate_product(product):
    return validate_saved_instance(
        product,
        MerchandiseProduct,
        "A valid merchandise product is required.",
    )


def validate_item_data(data):
    """Validate supported planogram item update fields."""

    if not isinstance(data, dict):
        raise ValidationError(
            "Planogram item data must be an object."
        )

    if not all(isinstance(field, str) for field in data):
        raise ValidationError(
            "Planogram field names must be strings."
        )

    unexpected = set(data) - ALLOWED_ITEM_FIELDS

    if unexpected:
        raise ValidationError(
            f"Unsupported planogram fields: "
            f"{', '.join(sorted(unexpected))}."
        )

    return data


# ============================================================
# INTEGER VALIDATION
# ============================================================

def validate_integer(value, field_name, minimum, maximum=None):
    """Validate a finite whole number within specified limits."""

    if isinstance(value, bool) or value is None:
        raise ValidationError(
            f"{field_name} must be a valid integer."
        )

    try:
        number = Decimal(str(value).strip())

        if not number.is_finite():
            raise InvalidOperation

        if number != number.to_integral_value():
            raise ValueError

        converted = int(number)

    except (
        InvalidOperation,
        TypeError,
        ValueError,
        OverflowError,
    ):
        raise ValidationError(
            f"{field_name} must be a valid integer."
        )

    if converted < minimum:
        if minimum == 0:
            raise ValidationError(
                f"{field_name} cannot be negative."
            )

        raise ValidationError(
            f"{field_name} must be greater than zero."
        )

    if maximum is not None and converted > maximum:
        raise ValidationError(
            f"{field_name} cannot exceed {maximum}."
        )

    return converted


def validate_positive_integer(value, field_name, maximum=None):
    return validate_integer(
        value,
        field_name,
        minimum=1,
        maximum=maximum,
    )


def validate_position(value):
    return validate_integer(
        value,
        "Position",
        minimum=0,
    )


def validate_facings_quantity(facings, quantity):
    if facings > quantity:
        raise ValidationError(
            "Facings cannot exceed the allocated quantity."
        )


# ============================================================
# DATABASE RETRIEVAL HELPERS
# ============================================================

def get_locked_fixture(fixture):
    validate_fixture(fixture)

    try:
        return Fixture.objects.select_for_update().get(
            pk=fixture.pk
        )
    except Fixture.DoesNotExist:
        raise ValidationError("Fixture no longer exists.")


def get_locked_planogram(planogram):
    validate_planogram(planogram)

    try:
        return Planogram.objects.select_for_update().get(
            pk=planogram.pk
        )
    except Planogram.DoesNotExist:
        raise ValidationError("Planogram no longer exists.")


def get_locked_planogram_item(item):
    validate_planogram_item(item)

    try:
        return PlanogramItem.objects.select_for_update().get(
            pk=item.pk
        )
    except PlanogramItem.DoesNotExist:
        raise ValidationError("Planogram item no longer exists.")


# ============================================================
# PLANOGRAM CREATION AND RETRIEVAL
# ============================================================

@transaction.atomic
def get_or_create_planogram(fixture):
    """Retrieve or create the fixture's unique planogram."""

    locked_fixture = get_locked_fixture(fixture)

    planogram, _ = Planogram.objects.get_or_create(
        fixture=locked_fixture,
        defaults={
            "name": f"Planogram - {locked_fixture.name}"
        },
    )

    return planogram

def get_fixture_planogram(fixture):
    """Retrieve an existing fixture planogram without creating one."""

    validate_fixture(fixture)

    if not Fixture.objects.filter(pk=fixture.pk).exists():
        raise ValidationError("Fixture no longer exists.")

    return Planogram.objects.filter(
        fixture_id=fixture.pk
    ).first()

# ============================================================
# ADD PRODUCT TO FIXTURE
# ============================================================


@transaction.atomic
def add_product_to_fixture(
    fixture,
    product,
    quantity=1,
    facings=1,
    shelf_id=None,
    component_id=_UNSET,
):
    """Add a product or increase its existing fixture allocation."""

    validate_fixture(fixture)

    quantity = validate_positive_integer(
        quantity, "Quantity", MAX_QUANTITY
    )
    facings = validate_positive_integer(
        facings, "Facings", MAX_FACINGS
    )
    validate_facings_quantity(facings, quantity)

    locked_fixture = get_locked_fixture(fixture)

    # Resolve optional shelf.
    shelf = None

    if shelf_id not in (None, "", "null"):
        try:
            shelf = FixtureShelf.objects.get(
                pk=validate_positive_integer(
                    shelf_id, "Shelf ID"
                ),
                fixture=locked_fixture,
            )
        except FixtureShelf.DoesNotExist:
            raise ValidationError(
                "The selected shelf does not belong to this fixture."
            )

    # Resolve optional physical component.
    component = None

    if component_id is not _UNSET and component_id is not None:
        component_pk = validate_positive_integer(
            component_id,
            "Component ID",
        )

        try:
            component = FixtureComponent.objects.get(
                pk=component_pk,
                fixture=locked_fixture,
            )
        except FixtureComponent.DoesNotExist:
            raise ValidationError(
                "The selected component does not belong to this fixture."
            )

    # Resolve product.
    if isinstance(product, MerchandiseProduct):
        if product.pk is None:
            raise ValidationError(
                "The product must be saved first."
            )
        product_lookup = {"pk": product.pk}
    else:
        external_id = validate_positive_integer(
            product, "Product ID"
        )
        product_lookup = {"external_id": external_id}

    try:
        locked_product = (
            MerchandiseProduct.objects
            .select_for_update()
            .prefetch_related("sales_channels")
            .get(**product_lookup)
        )
    except MerchandiseProduct.DoesNotExist:
        raise ValidationError(
            "Merchandise product not found."
        )

    if not locked_product.is_available_in_store:
        raise ValidationError(
            "This product is not available for in-store sales."
        )

    planogram = get_or_create_planogram(locked_fixture)

    existing_items = list(
        PlanogramItem.objects
        .select_for_update()
        .filter(
            planogram=planogram,
            product=locked_product,
        )
        .order_by("id")
    )

    if existing_items:
        item = existing_items[0]

        # Add the newly requested quantity to the existing quantity.
        new_quantity = item.quantity + quantity

        new_quantity = validate_positive_integer(
            new_quantity, "Quantity", MAX_QUANTITY
        )

        item.quantity = new_quantity
        item.facings = facings

        # Preserve existing shelf unless a shelf was explicitly supplied.
        if shelf_id is not None:
            item.shelf = shelf

        # Preserve existing component unless explicitly supplied.
        if component_id is not _UNSET:
            item.component = component

        item.save(
            update_fields=[
                "quantity",
                "facings",
                "shelf",
                "component",
            ]
        )

        return item

    last_position = (
        PlanogramItem.objects
        .filter(planogram=planogram)
        .order_by("-position")
        .values_list("position", flat=True)
        .first()
    )

    return PlanogramItem.objects.create(
        planogram=planogram,
        product=locked_product,
        quantity=quantity,
        facings=facings,
        shelf=shelf,
        component=component,
        position=(
            last_position + 1
            if last_position is not None
            else 0
        ),
    )
@transaction.atomic
def update_planogram_item(item, data):
    """
    Update an item's quantity, facings or position.

    Only explicitly supplied fields are modified.
    Existing shelf assignments are preserved.
    """

    validate_planogram_item(item)
    validate_item_data(data)

    if not data:
        return item

    try:
        current_item = (
            PlanogramItem.objects
            .only("planogram_id")
            .get(pk=item.pk)
        )
    except PlanogramItem.DoesNotExist:
        raise ValidationError(
            "Planogram item no longer exists."
        )

    locked_planogram = (
        Planogram.objects
        .select_for_update()
        .filter(pk=current_item.planogram_id)
        .first()
    )

    if locked_planogram is None:
        raise ValidationError(
            "Planogram no longer exists."
        )

    try:
        locked_item = (
            PlanogramItem.objects
            .select_for_update()
            .get(
                pk=item.pk,
                planogram=locked_planogram,
            )
        )
    except PlanogramItem.DoesNotExist:
        raise ValidationError(
            "Planogram item no longer exists."
        )

    quantity = locked_item.quantity
    facings = locked_item.facings

    validated = {}

    if "quantity" in data:
        quantity = validate_positive_integer(
            data["quantity"],
            "Quantity",
            MAX_QUANTITY,
        )
        validated["quantity"] = quantity

    if "facings" in data:
        facings = validate_positive_integer(
            data["facings"],
            "Facings",
            MAX_FACINGS,
        )
        validated["facings"] = facings

    if "position" in data:
        validated["position"] = validate_position(
            data["position"]
        )

        # Resolve optional fixture component.
    if "component_id" in data:
        component_id = data["component_id"]

        if component_id in (None, "", "null", "None"):
            validated["component"] = None
        else:
            component_pk = validate_positive_integer(
                component_id,
                "Component ID",
            )

            try:
                validated["component"] = FixtureComponent.objects.get(
                    pk=component_pk,
                    fixture=locked_planogram.fixture,
                )
            except FixtureComponent.DoesNotExist:
                raise ValidationError(
                    "The selected component does not belong to this fixture."
                )

    validate_facings_quantity(
        facings,
        quantity,
    )

    for field, value in validated.items():
        setattr(locked_item, field, value)

    if validated:
        locked_item.save(
            update_fields=list(validated.keys())
        )

    return locked_item

# ============================================================
# REMOVE PLANOGRAM ITEM
# ============================================================

@transaction.atomic
def remove_planogram_item(item):
    """Remove one product from its planogram."""

    validate_planogram_item(item)

    try:
        current_item = (
            PlanogramItem.objects
            .only("planogram_id")
            .get(pk=item.pk)
        )
    except PlanogramItem.DoesNotExist:
        return False

    locked_planogram = (
        Planogram.objects
        .select_for_update()
        .filter(pk=current_item.planogram_id)
        .first()
    )

    if locked_planogram is None:
        return False

    try:
        locked_item = (
            PlanogramItem.objects
            .select_for_update()
            .get(
                pk=item.pk,
                planogram=locked_planogram,
            )
        )
    except PlanogramItem.DoesNotExist:
        return False

    locked_item.delete()

    return True


# ============================================================
# CLEAR PLANOGRAM
# ============================================================

@transaction.atomic
def clear_planogram(planogram):
    """Remove all products without deleting the planogram."""

    locked_planogram = get_locked_planogram(planogram)

    items = PlanogramItem.objects.filter(
        planogram=locked_planogram
    )

    deleted_count = items.count()

    items.delete()

    return deleted_count


# ============================================================
# REORDER PLANOGRAM ITEMS
# ============================================================

@transaction.atomic
def reorder_planogram_items(planogram, item_ids):
    """
    Reorder all products within a planogram.

    Requirements:
    - Every existing item must be supplied.
    - Duplicate IDs are prohibited.
    - IDs must be valid positive integers.
    - Every item must belong to this planogram.
    - Positions start at zero and remain consecutive.
    """

    validate_planogram(planogram)

    if not isinstance(item_ids, (list, tuple)):
        raise ValidationError(
            "Item IDs must be supplied as a list."
        )

    try:
        requested_ids = [
            validate_positive_integer(
                item_id,
                "Item ID",
            )
            for item_id in item_ids
        ]
    except ValidationError:
        raise ValidationError(
            "All item IDs must be valid positive integers."
        )

    if len(requested_ids) != len(set(requested_ids)):
        raise ValidationError(
            "Duplicate item IDs are not allowed."
        )

    locked_planogram = get_locked_planogram(planogram)

    items = list(
        PlanogramItem.objects
        .select_for_update()
        .filter(planogram=locked_planogram)
        .order_by("position", "id")
    )

    existing_ids = {
        item.pk for item in items
    }

    if set(requested_ids) != existing_ids:
        raise ValidationError(
            "The supplied IDs must contain every item "
            "in this planogram exactly once."
        )

    items_by_id = {
        item.pk: item for item in items
    }

    for position, item_id in enumerate(requested_ids):
        item = items_by_id[item_id]

        if item.position != position:
            item.position = position

            item.save(
                update_fields=["position"]
            )

    return list(
        PlanogramItem.objects
        .filter(planogram=locked_planogram)
        .select_related("product")
        .prefetch_related("product__sales_channels")
        .order_by("position", "id")
    )

# ============================================================
# SERIALIZE PLANOGRAM ITEM
# ============================================================

def serialize_planogram_item(item):
    """Convert a planogram item into a JSON-compatible dictionary."""

    validate_planogram_item(item)

    product = item.product

    sales_channels = list(
        product.sales_channels.values_list(
            "code",
            flat=True,
        )
    )

    return {
        "id": item.pk,
        "planogram_id": item.planogram_id,

        # Product identification
        "product_id": product.pk,
        "external_id": product.external_id,
        "title": product.title,
        "sku": product.sku or "",
        "barcode": product.barcode or "",

        # Product information
        "category": product.category,
        "brand": product.brand,

        # Pricing
        "price": str(product.price),
        "total_price": str(
            product.price * item.quantity
        ),

        # Physical specifications
        "weight": float(product.weight),
        "width": float(product.width),
        "height": float(product.height),
        "depth": float(product.depth),

        # Inventory and images
        "thumbnail": product.thumbnail or None,
        "stock": product.stock,

        # Planogram allocation
        "quantity": item.quantity,
        "facings": item.facings,
        "position": item.position,
        "shelf_id": item.shelf_id,
        "component_id": item.component_id,
        "component": (
            {
                "id": item.component_id,
                "name": item.component.name,
                "type": item.component.component_type,
                "position": item.component.position,
            }
            if item.component_id
            else None
        ),

        # Sales channels
        "sales_channels": sales_channels,

        "is_available_online": (
            "online" in sales_channels
            or "mobile" in sales_channels
        ),

        "is_available_in_store": (
            "in_person" in sales_channels
        ),
    }

# ============================================================
# SERIALIZE FIXTURE
# ============================================================

def serialize_fixture(fixture):
    """Serialize fixture geometry, components and planogram contents."""

    validate_fixture(fixture)

    try:
        persisted_fixture = (
            Fixture.objects
            .select_related("floor")
            .prefetch_related(
                "components",
                "shelves",
                "planogram__items__product",
                "planogram__items__component",
            )
            .get(pk=fixture.pk)
        )

    except Fixture.DoesNotExist:
        raise ValidationError(
            "Fixture no longer exists."
        )

    planogram = getattr(
        persisted_fixture,
        "planogram",
        None,
    )

    serialized_items = []

    if planogram is not None:
        serialized_items = [
            serialize_planogram_item(item)
            for item in planogram.items.all()
        ]

    from apps.dashboard.planogram.fixture_service import (
        serialize_fixture_geometry,
    )

    result = serialize_fixture_geometry(persisted_fixture)

    result["planogram"] = serialized_items

    return result


# ============================================================
# FIXTURE SUMMARY
# ============================================================

def get_fixture_summary(fixture):
    """Generate aggregate product statistics for a fixture."""

    validate_fixture(fixture)

    try:
        persisted_fixture = Fixture.objects.get(
            pk=fixture.pk
        )
    except Fixture.DoesNotExist:
        raise ValidationError(
            "Fixture no longer exists."
        )

    planogram = (
        Planogram.objects
        .filter(fixture_id=persisted_fixture.pk)
        .first()
    )

    if planogram is None:
        return {
            "fixture_id": persisted_fixture.pk,
            "fixture_name": persisted_fixture.name,
            "product_count": 0,
            "total_quantity": 0,
            "total_facings": 0,
        }

    summary = planogram.items.aggregate(
        product_count=Count("id"),
        total_quantity=Sum("quantity"),
        total_facings=Sum("facings"),
    )

    return {
        "fixture_id": persisted_fixture.pk,
        "fixture_name": persisted_fixture.name,

        "product_count": summary["product_count"] or 0,
        "total_quantity": summary["total_quantity"] or 0,
        "total_facings": summary["total_facings"] or 0,
    }
