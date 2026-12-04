"""
AlwaysSmile Fixture Service.

Responsibilities:
- Create fixtures.
- Retrieve individual fixtures.
- Retrieve fixtures belonging to a floor.
- Update fixture properties.
- Move fixtures.
- Resize fixtures.
- Delete fixtures.
- Clear all fixtures from a floor.
- Validate floor boundaries.
- Validate merchandise sales-room containment.
- Prevent fixture overlaps.
- Serialize fixture geometry.

Business validation belongs in validators.py.
Planogram product management belongs in planogram_service.py.
"""

from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError
from django.db import transaction

from apps.dashboard.models import (
    Fixture,
    Floor,
    FixtureComponent,
    FixtureShelf,
    PlanogramItem,
)

from apps.dashboard.planogram.validators import (
    validate_fixture_data,
    validate_fixture_placement,
)

# ============================================================
# CONFIGURATION
# ============================================================

ALLOWED_FIXTURE_FIELDS = {
    "name",
    "fixture_type",
    "x",
    "y",
    "width",
    "depth",
    "color",
}

ALLOWED_COMPONENT_FIELDS = {
    "name",
    "type",
    "width",
    "depth",
    "height",
    "position",
    "offset_x",
    "offset_y",
    "elevation",
    "settings",
}

ALLOWED_COMPONENT_TYPES = {
    "shelf",
    "rail",
    "surface",
    "compartment",
}

FIXTURE_DEFAULTS = {
    "shelf": {
        "width": "1.20",
        "depth": "0.80",
        "components": [
            {
                "name": "Shelf 1",
                "type": "shelf",
                "height": "0.30",
            },
            {
                "name": "Shelf 2",
                "type": "shelf",
                "height": "0.30",
            },
            {
                "name": "Shelf 3",
                "type": "shelf",
                "height": "0.30",
            },
        ],
    },
    "rack": {
        "width": "1.20",
        "depth": "0.80",
        "components": [
            {
                "name": "Hanging Rail 1",
                "type": "rail",
                "height": "0.05",
                "elevation": "1.50",
            },
        ],
    },
    "table": {
        "width": "1.20",
        "depth": "0.80",
        "components": [
            {
                "name": "Display Surface",
                "type": "surface",
                "height": "0.10",
            },
        ],
    },
    "cabinet": {
        "width": "1.20",
        "depth": "0.80",
        "components": [
            {
                "name": "Shelf 1",
                "type": "shelf",
                "height": "0.30",
            },
        ],
    },
    "island": {
        "width": "1.50",
        "depth": "1.20",
        "components": [
            {
                "name": "Display Surface",
                "type": "surface",
                "height": "0.10",
            },
        ],
    },
}

# ============================================================
# GENERAL VALIDATION
# ============================================================


def validate_floor(floor):
    """Ensure a valid Floor instance is supplied."""

    if not isinstance(floor, Floor):
        raise ValidationError("A valid floor is required.")

    if floor.pk is None:
        raise ValidationError("The floor must be saved.")

    return floor


def validate_fixture(fixture):
    """Ensure a valid Fixture instance is supplied."""

    if not isinstance(fixture, Fixture):
        raise ValidationError("A valid fixture is required.")

    if fixture.pk is None:
        raise ValidationError("The fixture must be saved.")

    return fixture


def validate_service_data(data, allow_components=False):
    """
    Validate fixture request fields.

    Components are accepted only when explicitly enabled.
    """

    if not isinstance(data, dict):
        raise ValidationError(
            "Fixture data must be an object."
        )

    if not all(isinstance(field, str) for field in data):
        raise ValidationError(
            "Fixture field names must be strings."
        )

    allowed_fields = set(ALLOWED_FIXTURE_FIELDS)

    if allow_components:
        allowed_fields.add("components")

    unexpected = set(data) - allowed_fields

    if unexpected:
        raise ValidationError(
            "Unsupported fixture fields: "
            + ", ".join(sorted(unexpected))
        )

    return data


def validate_component_data(data, position=None):
    """
    Validate and normalize one fixture component.
    """

    if not isinstance(data, dict):
        raise ValidationError(
            "Each component must be an object."
        )

    unexpected = set(data) - ALLOWED_COMPONENT_FIELDS - {"id"}

    if unexpected:
        raise ValidationError(
            f"Unsupported component fields: "
            f"{', '.join(sorted(unexpected))}."
        )

    component_type = data.get("type")

    if component_type not in ALLOWED_COMPONENT_TYPES:
        raise ValidationError(
            "Invalid fixture component type."
        )

    name = str(data.get("name") or "").strip()

    if not name:
        name = component_type.replace("_", " ").title()

    if len(name) > 100:
        raise ValidationError(
            "Component name must not exceed 100 characters."
        )

    def decimal_value(field, default="0"):
        try:
            value = Decimal(str(data.get(field, default)))

            if not value.is_finite() or value < 0:
                raise ValueError

            return value.quantize(Decimal("0.01"))

        except (InvalidOperation, ValueError, TypeError):
            raise ValidationError(
                f"Invalid component {field}."
            )

    try:
        component_position = int(
            data.get(
                "position",
                position if position is not None else 0
            )
        )

        if isinstance(component_position, bool):
            raise ValueError

        if component_position < 0:
            raise ValueError

    except (ValueError, TypeError):
        raise ValidationError(
            "Component position must be a non-negative integer."
        )

    settings = data.get("settings", {})

    if not isinstance(settings, dict):
        raise ValidationError(
            "Component settings must be an object."
        )

    normalized = {
        "name": name,
        "component_type": component_type,
        "width": decimal_value("width"),
        "depth": decimal_value("depth"),
        "height": decimal_value("height"),
        "position": component_position,
        "offset_x": decimal_value("offset_x"),
        "offset_y": decimal_value("offset_y"),
        "elevation": decimal_value("elevation"),
        "settings": settings,
    }

    if normalized["width"] <= 0:
        raise ValidationError(
            "Component width must be greater than zero."
        )

    if normalized["depth"] <= 0:
        raise ValidationError(
            "Component depth must be greater than zero."
        )

    if normalized["height"] <= 0:
        raise ValidationError(
            "Component height must be greater than zero."
        )

    for field in ("offset_x", "offset_y"):
        if normalized[field] > Decimal("10000"):
            raise ValidationError(
                f"Component {field} is too large."
            )

    return normalized

def component_decimal(value, field_name, allow_zero=False):
    """Validate a component measurement."""

    try:
        value = Decimal(str(value))

    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError(
            f"Invalid component {field_name}."
        )

    if not value.is_finite():
        raise ValidationError(
            f"Component {field_name} must be finite."
        )

    if value < 0 or (value == 0 and not allow_zero):
        raise ValidationError(
            f"Component {field_name} must be positive."
        )

    if value > Decimal("99999.99"):
        raise ValidationError(
            f"Component {field_name} is too large."
        )

    return value.quantize(Decimal("0.01"))

def convert_validation_error(function, *args, **kwargs):
    """
    Convert standard Python validation errors into
    Django ValidationError exceptions.
    """

    try:
        return function(*args, **kwargs)

    except (ValueError, TypeError) as exc:
        raise ValidationError(str(exc)) from exc


def validate_fixture_id(fixture_id):
    """Validate and normalize a fixture database ID."""

    if isinstance(fixture_id, bool):
        raise ValidationError("A valid fixture ID is required.")

    try:
        fixture_id = int(fixture_id)
    except (TypeError, ValueError, OverflowError):
        raise ValidationError("A valid fixture ID is required.")

    if fixture_id < 1:
        raise ValidationError("A valid fixture ID is required.")

    return fixture_id


# ============================================================
# FIXTURE PLACEMENT
# ============================================================


def validate_placement(
    floor,
    data,
    exclude_fixture_id=None,
):
    """
    Validate fixture placement against:

    1. Floor boundaries.
    2. Merchandise sales-room containment.
    3. Existing fixture overlaps.

    Touching fixture edges are permitted.
    """

    return convert_validation_error(
        validate_fixture_placement,
        floor=floor,
        x=data["x"],
        y=data["y"],
        width=data["width"],
        depth=data["depth"],
        exclude_fixture_id=exclude_fixture_id,
    )


# ============================================================
# CREATE FIXTURE
# ============================================================



@transaction.atomic
def create_fixture(floor, data):
    """
    Create a validated fixture with configurable components.

    Components are universal and support:
    - Shelves
    - Hanging rails
    - Display surfaces
    - Compartments

    Default components can be overridden by the caller.
    """

    validate_floor(floor)

    if not isinstance(data, dict):
        raise ValidationError("Fixture data must be an object.")

    # Extract component configuration separately.
    fixture_data = data.copy()
    supplied_components = fixture_data.pop("components", None)

    validate_service_data(fixture_data)

    fixture_type = fixture_data.get("fixture_type", "shelf")

    # Apply fixture defaults.
    defaults = FIXTURE_DEFAULTS.get(fixture_type)

    if defaults is None:
        raise ValidationError("Unsupported fixture type.")

    fixture_data.setdefault("fixture_type", fixture_type)
    fixture_data.setdefault("width", defaults["width"])
    fixture_data.setdefault("depth", defaults["depth"])

    # Use supplied components when provided.
    # Otherwise use fixture-type defaults.
    raw_components = (
        supplied_components
        if supplied_components is not None
        else defaults["components"]
    )

    # Validate fixture properties.
    validated = convert_validation_error(
        validate_fixture_data,
        fixture_data,
    )

    # Validate component configuration.
    components = validate_fixture_components(
        raw_components,
        validated["width"],
        validated["depth"],
    )

    try:
        locked_floor = Floor.objects.select_for_update().get(
            pk=floor.pk,
        )
    except Floor.DoesNotExist:
        raise ValidationError("Floor no longer exists.")

    placement = validate_placement(
        locked_floor,
        validated,
    )

    # Create fixture.
    fixture = Fixture.objects.create(
        floor=locked_floor,
        room=placement["room"],
        name=validated["name"],
        fixture_type=validated["fixture_type"],
        x=placement["x"],
        y=placement["y"],
        width=placement["width"],
        depth=placement["depth"],
        color=validated["color"],
    )

    # Create universal fixture components.
    FixtureComponent.objects.bulk_create([
        FixtureComponent(
            fixture=fixture,
            **component,
        )
        for component in components
    ])

    # Maintain compatibility with existing shelf assignments.
    FixtureShelf.objects.bulk_create([
        FixtureShelf(
            fixture=fixture,
            name=component["name"],
            width=component["width"],
            depth=component["depth"],
            height=component["height"],
            position=component["position"],
        )
        for component in components
        if component["component_type"] == "shelf"
    ])

    return fixture

def create_default_fixture_components(fixture):
    """
    Create default physical components for a fixture.

    Existing components are preserved.
    """

    validate_fixture(fixture)

    if fixture.components.exists():
        return list(fixture.components.all())

    defaults = FIXTURE_DEFAULTS.get(
        fixture.fixture_type,
        {},
    )

    components = []

    for position, component_data in enumerate(
        defaults.get("components", [])
    ):

        normalized = validate_component_data(
            component_data,
            position=position,
        )

        components.append(
            FixtureComponent(
                fixture=fixture,
                **normalized,
            )
        )

    if components:
        FixtureComponent.objects.bulk_create(components)

    return list(
        fixture.components.all()
    )


# ============================================================
# GET FIXTURE
# ============================================================


def get_fixture(fixture_id):
    """Retrieve an individual fixture."""

    fixture_id = validate_fixture_id(fixture_id)

    try:
        return Fixture.objects.select_related(
            "floor",
            "floor__building",
            "room",
        ).get(pk=fixture_id)

    except Fixture.DoesNotExist:
        raise ValidationError("Fixture not found.")


# ============================================================
# GET FLOOR FIXTURES
# ============================================================


def get_floor_fixtures(floor):
    """Retrieve fixtures belonging exclusively to one floor."""

    validate_floor(floor)

    return (
        Fixture.objects.filter(floor_id=floor.pk)
        .select_related(
            "floor",
            "floor__building",
            "room",
        )
        .prefetch_related(
            "planogram__items__product",
        )
        .order_by("id")
    )


# ============================================================
# UPDATE FIXTURE
# ============================================================


@transaction.atomic
def update_fixture(fixture, data):
    """
    Update fixture properties.

    Supported changes:
    - Name.
    - Fixture type.
    - Coordinates.
    - Dimensions.
    - Color.

    The complete resulting fixture is validated before saving.
    """

    validate_fixture(fixture)
    validate_service_data(data)

    if not data:
        return fixture

    try:
        locked_floor = Floor.objects.select_for_update().get(
            pk=fixture.floor_id,
        )

    except Floor.DoesNotExist:
        raise ValidationError("Fixture floor no longer exists.")

    try:
        locked_fixture = Fixture.objects.select_for_update().get(
            pk=fixture.pk,
            floor=locked_floor,
        )

    except Fixture.DoesNotExist:
        raise ValidationError("Fixture no longer exists or has moved.")

    current_data = {
        "name": locked_fixture.name,
        "fixture_type": locked_fixture.fixture_type,
        "x": locked_fixture.x,
        "y": locked_fixture.y,
        "width": locked_fixture.width,
        "depth": locked_fixture.depth,
        "color": locked_fixture.color,
    }

    current_data.update(data)

    validated = convert_validation_error(
        validate_fixture_data,
        current_data,
    )

    placement = validate_placement(
        locked_floor,
        validated,
        exclude_fixture_id=locked_fixture.pk,
    )

    validated.update(
        {
            "x": placement["x"],
            "y": placement["y"],
            "width": placement["width"],
            "depth": placement["depth"],
        }
    )

    locked_fixture.room = placement["room"]

    for field, value in validated.items():
        setattr(locked_fixture, field, value)

    locked_fixture.save(
        update_fields=[
            *validated.keys(),
            "room",
        ]
    )

    return locked_fixture

@transaction.atomic
def validate_fixture_components(
    components,
    fixture_width,
    fixture_depth,
):
    """Validate and normalize components during fixture creation."""

    if not isinstance(components, list):
        raise ValidationError("Components must be a list.")

    if len(components) > 50:
        raise ValidationError(
            "A fixture cannot have more than 50 components."
        )

    validated = []

    for index, component in enumerate(components):

        if not isinstance(component, dict):
            raise ValidationError(
                f"Component {index + 1} must be an object."
            )

        unexpected = set(component) - ALLOWED_COMPONENT_FIELDS

        if unexpected:
            raise ValidationError(
                "Unsupported component fields: "
                + ", ".join(sorted(unexpected))
            )

        normalized = validate_component_data(
            {
                **component,
                "width": component.get("width", fixture_width),
                "depth": component.get("depth", fixture_depth),
            },
            position=index,
        )

        validated.append(normalized)

    return validated

def validate_component_configuration(components, fixture):
    """Validate component updates and preserve existing component IDs."""

    if not isinstance(components, list):
        raise ValidationError("Components must be a list.")

    if len(components) > 50:
        raise ValidationError(
            "A fixture cannot have more than 50 components."
        )

    existing_ids = set(
        FixtureComponent.objects.filter(
            fixture=fixture
        ).values_list("id", flat=True)
    )

    submitted_ids = set()
    validated = []

    for index, component in enumerate(components):

        if not isinstance(component, dict):
            raise ValidationError(
                f"Component {index + 1} must be an object."
            )

        component_id = component.get("id")

        if component_id is not None:

            if isinstance(component_id, bool):
                raise ValidationError("Invalid component ID.")

            try:
                component_id = int(component_id)
            except (TypeError, ValueError):
                raise ValidationError("Invalid component ID.")

            if (
                component_id not in existing_ids
                or component_id in submitted_ids
            ):
                raise ValidationError(
                    "Component does not belong to this fixture "
                    "or was submitted more than once."
                )

            submitted_ids.add(component_id)

        component_data = {
            key: value
            for key, value in component.items()
            if key != "id"
        }

        normalized = validate_component_data(
            component_data,
            position=index,
        )

        normalized["id"] = component_id

        validated.append(normalized)

    return validated

@transaction.atomic
def update_fixture_components(fixture, components):
    """
    Update physical fixture components.

    Existing component IDs are preserved.
    New components are created.
    Omitted components are removed.

    Legacy shelf assignments are maintained.
    """

    validate_fixture(fixture)

    try:
        locked_floor = Floor.objects.select_for_update().get(
            pk=fixture.floor_id
        )

        locked_fixture = Fixture.objects.select_for_update().get(
            pk=fixture.pk,
            floor=locked_floor,
        )

    except (Floor.DoesNotExist, Fixture.DoesNotExist):
        raise ValidationError(
            "Fixture or its floor no longer exists."
        )

    validated = validate_component_configuration(
        components,
        locked_fixture,
    )

    existing = {
        component.pk: component
        for component in FixtureComponent.objects.select_for_update().filter(
            fixture=locked_fixture
        )
    }

    submitted_ids = set()

    for component_data in validated:

        component_id = component_data.pop("id", None)

        if component_id is None:

            component = FixtureComponent.objects.create(
                fixture=locked_fixture,
                **component_data,
            )

        else:

            component = existing[component_id]

            for field, value in component_data.items():
                setattr(component, field, value)

            component.save()

            submitted_ids.add(component_id)

    # Identify components removed by the submitted configuration.
    removed_ids = set(existing) - submitted_ids

    if removed_ids:

        removed_components = [
            existing[component_id]
            for component_id in removed_ids
        ]

        removed_shelf_ids = []

        for component in removed_components:

            if component.component_type != "shelf":
                continue

            legacy_shelf = FixtureShelf.objects.filter(
                fixture=locked_fixture,
                name=component.name,
            ).first()

            if legacy_shelf:
                removed_shelf_ids.append(legacy_shelf.pk)

        # Never silently remove shelves containing assigned products.
        if PlanogramItem.objects.filter(
            shelf_id__in=removed_shelf_ids
        ).exists():

            raise ValidationError(
                "Cannot remove components with assigned products. "
                "Reassign products before removing these components."
            )

        FixtureShelf.objects.filter(
            pk__in=removed_shelf_ids
        ).delete()

        FixtureComponent.objects.filter(
            fixture=locked_fixture,
            pk__in=removed_ids,
        ).delete()

    return list(
        FixtureComponent.objects.filter(
            fixture=locked_fixture
        ).order_by("position", "id")
    )

# ============================================================
# MOVE FIXTURE
# ============================================================


def move_fixture(fixture, x, y):
    """Move a fixture while preserving its existing dimensions."""

    return update_fixture(
        fixture,
        {
            "x": x,
            "y": y,
        },
    )


# ============================================================
# RESIZE FIXTURE
# ============================================================


def resize_fixture(fixture, width, depth):
    """Resize a fixture while preserving its coordinates."""

    return update_fixture(
        fixture,
        {
            "width": width,
            "depth": depth,
        },
    )


# ============================================================
# DELETE FIXTURE
# ============================================================


@transaction.atomic
def delete_fixture(fixture):
    """Delete one fixture and its configured dependent records."""

    validate_fixture(fixture)

    try:
        locked_floor = Floor.objects.select_for_update().get(
            pk=fixture.floor_id,
        )

    except Floor.DoesNotExist:
        raise ValidationError("Fixture floor no longer exists.")

    try:
        locked_fixture = Fixture.objects.select_for_update().get(
            pk=fixture.pk,
            floor=locked_floor,
        )

    except Fixture.DoesNotExist:
        return False

    locked_fixture.delete()

    return True


# ============================================================
# CLEAR FLOOR FIXTURES
# ============================================================


@transaction.atomic
def clear_floor_fixtures(floor):
    """Delete all fixtures from one selected floor."""

    validate_floor(floor)

    try:
        locked_floor = Floor.objects.select_for_update().get(
            pk=floor.pk,
        )

    except Floor.DoesNotExist:
        raise ValidationError("Floor no longer exists.")

    fixtures = Fixture.objects.filter(
        floor=locked_floor,
    )

    count = fixtures.count()

    fixtures.delete()

    return count


# ============================================================
# SERIALIZE FIXTURE GEOMETRY
# ============================================================

def serialize_fixture_geometry(fixture):
    """Return JSON-compatible fixture geometry."""

    validate_fixture(fixture)

    return {
        "id": fixture.id,
        "name": fixture.name,
        "type": fixture.fixture_type,
        "fixture_type": fixture.fixture_type,
        "floor_id": fixture.floor_id,
        "room_id": fixture.room_id,
        "x": str(fixture.x),
        "y": str(fixture.y),
        "width": str(fixture.width),
        "depth": str(fixture.depth),
        "color": fixture.color,
        "components": serialize_fixture_components(fixture),
    }

def serialize_fixture_components(fixture):
    """Serialize all physical components of a fixture."""

    return [
        {
            "id": component.id,
            "name": component.name,
            "type": component.component_type,
            "component_type": component.component_type,
            "width": str(component.width),
            "depth": str(component.depth),
            "height": str(component.height),
            "position": component.position,
            "offset_x": str(component.offset_x),
            "offset_y": str(component.offset_y),
            "elevation": str(component.elevation),
            "settings": component.settings,
        }
        for component in fixture.components.all().order_by(
            "position", "id"
        )
    ]

# ============================================================
# SERIALIZE COMPLETE FIXTURE
# ============================================================


def serialize_fixture(fixture):
    """
    Serialize fixture geometry and planogram information.

    Product serialization remains the responsibility
    of planogram_service.py.
    """

    validate_fixture(fixture)

    from apps.dashboard.planogram.planogram_service import (
        serialize_fixture as serialize_planogram_fixture,
    )

    return serialize_planogram_fixture(fixture)
