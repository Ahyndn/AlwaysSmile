
import os
import django
from decimal import Decimal

os.environ.setdefault(
    "DJANGO_SETTINGS_MODULE",
    "config.settings",
)

django.setup()

from django.db import transaction
from apps.dashboard.models import Fixture

fixtures = Fixture.objects.filter(
    name__contains=" - Room ",
    room__isnull=False,
    floor__building_id=4,
).select_related("room")

updated = 0

with transaction.atomic():
    for fixture in fixtures:
        room = fixture.room
        margin = Decimal("0.50")

        new_x = max(
            Decimal(str(room.x)),
            Decimal(str(room.x))
            + Decimal(str(room.width))
            - fixture.width
            - margin,
        )

        new_y = max(
            Decimal(str(room.y)),
            Decimal(str(room.y))
            + Decimal(str(room.height))
            - fixture.depth
            - margin,
        )

        if (
            new_x + fixture.width >
            Decimal(str(room.x)) + Decimal(str(room.width))
            or new_y + fixture.depth >
            Decimal(str(room.y)) + Decimal(str(room.height))
        ):
            raise ValueError(
                f"Fixture {fixture.name} does not fit in {room.name}"
            )

        fixture.x = new_x
        fixture.y = new_y
        fixture.save(update_fields=["x", "y"])

        updated += 1

print("Warehouse fixtures repositioned:", updated)
