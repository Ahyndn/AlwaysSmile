
"""
AlwaysSmile Department Store
Schematic Architectural Illustration Service.

Generates illustrative 2D architectural overlays.

Supported features:
- Room outlines
- Schematic doors and openings
- Exterior window marks
- Circulation guides
- Fixture positions
- Room labels

All coordinates use floor configuration units.

These drawings are illustrative and are not
verified construction or survey information.
"""

from typing import Any, Iterable


def _get(obj: Any, key: str, default=None):
    """Read a value from either a dictionary or object."""
    if isinstance(obj, dict):
        return obj.get(key, default)
    return getattr(obj, key, default)


def _number(value: Any, default: float = 0.0) -> float:
    """Convert a value into a finite float."""
    try:
        import math
        number = float(value)
        return number if math.isfinite(number) else default
    except (TypeError, ValueError, OverflowError):
        return default


def build_illustration(
    floor: Any,
    rooms: Iterable[Any],
    fixtures: Iterable[Any] = (),
) -> dict[str, Any]:
    """
    Generate schematic architectural features.

    Supports dictionary and Django model objects.
    """

    floor_width = _number(_get(floor, "width"))
    floor_height = _number(_get(floor, "height"))

    result = {
        "illustrative": True,
        "floor": {
            "width": floor_width,
            "height": floor_height,
        },
        "features": [],
    }

    if floor_width <= 0 or floor_height <= 0:
        return result

    features = result["features"]
    valid_rooms = []

    def add(kind, x, y, width, height, **extra):
        if width <= 0 or height <= 0:
            return

        features.append({
            "kind": kind,
            "x": round(x, 3),
            "y": round(y, 3),
            "width": round(width, 3),
            "height": round(height, 3),
            **extra,
        })

    # --------------------------------------------------------
    # ROOM FEATURES
    # --------------------------------------------------------

    for room in rooms:
        x = _number(_get(room, "x"))
        y = _number(_get(room, "y"))
        width = _number(_get(room, "width"))
        height = _number(_get(room, "height"))

        if width <= 0 or height <= 0:
            continue

        if (
            x < 0 or y < 0
            or x + width > floor_width
            or y + height > floor_height
        ):
            continue

        name = str(_get(room, "name", "Unnamed Room"))
        room_type = str(
            _get(room, "room_type", _get(room, "type", "sales"))
        )

        valid_rooms.append((x, y, width, height))

        add(
            "wall",
            x, y, width, height,
            room_name=name,
            room_type=room_type,
        )

        add(
            "room_label",
            x, y, width, height,
            text=name,
            room_type=room_type,
        )

        # Schematic opening on lower room boundary.
        opening_width = min(width * 0.14, 1.2)

        if width > opening_width * 2:
            add(
                "opening",
                x + (width - opening_width) / 2,
                y + height - 0.04,
                opening_width,
                0.08,
                room_name=name,
            )

        # Exterior window marks.
        window_size = max(
            0.12,
            min(floor_width, floor_height) * 0.025,
        )

        if y <= 0.05:
            add(
                "window",
                x + width * 0.35,
                0,
                window_size,
                0.06,
            )

        if y + height >= floor_height - 0.05:
            add(
                "window",
                x + width * 0.60,
                floor_height - 0.06,
                window_size,
                0.06,
            )

        if x <= 0.05:
            add(
                "window",
                0,
                y + height * 0.35,
                0.06,
                window_size,
            )

        if x + width >= floor_width - 0.05:
            add(
                "window",
                floor_width - 0.06,
                y + height * 0.60,
                0.06,
                window_size,
            )

    # --------------------------------------------------------
    # CIRCULATION GUIDE
    # --------------------------------------------------------

    if valid_rooms:
        left = min(r[0] for r in valid_rooms)
        right = max(r[0] + r[2] for r in valid_rooms)
        top = min(r[1] for r in valid_rooms)
        bottom = max(r[1] + r[3] for r in valid_rooms)

        corridor_width = max(
            0.08,
            min(floor_width, floor_height) * 0.012,
        )

        add(
            "circulation",
            left,
            (top + bottom) / 2 - corridor_width / 2,
            right - left,
            corridor_width,
        )

    # --------------------------------------------------------
    # FIXTURE FEATURES
    # --------------------------------------------------------

    for fixture in fixtures:
        x = _number(_get(fixture, "x"))
        y = _number(_get(fixture, "y"))
        width = _number(_get(fixture, "width"))
        depth = _number(_get(fixture, "depth"))

        if width <= 0 or depth <= 0:
            continue

        if (
            x < 0 or y < 0
            or x + width > floor_width
            or y + depth > floor_height
        ):
            continue

        add(
            "fixture",
            x,
            y,
            width,
            depth,
            name=str(_get(fixture, "name", "Fixture")),
            fixture_type=str(
                _get(fixture, "fixture_type", "unknown")
            ),
        )

    return result
