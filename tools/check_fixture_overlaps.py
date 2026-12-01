
from decimal import Decimal
import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from apps.dashboard.models import Building, Fixture

building = Building.objects.get(pk=4)

fixtures = list(
    Fixture.objects.filter(
        floor__building=building
    ).select_related("floor", "room")
)

overlaps = []

for index, a in enumerate(fixtures):
    ax = Decimal(str(a.x))
    ay = Decimal(str(a.y))
    aw = Decimal(str(a.width))
    ah = Decimal(str(a.depth))

    for b in fixtures[index + 1:]:
        if a.floor_id != b.floor_id:
            continue

        bx = Decimal(str(b.x))
        by = Decimal(str(b.y))
        bw = Decimal(str(b.width))
        bh = Decimal(str(b.depth))

        if (
            ax < bx + bw
            and ax + aw > bx
            and ay < by + bh
            and ay + ah > by
        ):
            overlaps.append((a.floor.name, a.name, b.name))

print("\n========== FIXTURE OVERLAP VALIDATION ==========")
print("Building:", building.name)
print("Total fixtures:", len(fixtures))
print("Overlapping pairs:", len(overlaps))

if overlaps:
    print("\nFAIL: Overlaps detected.")
    for floor, first, second in overlaps:
        print(floor, "|", first, "<->", second)
else:
    print("\nPASS: No fixture overlaps detected.")

print("\n========== VALIDATION COMPLETE ==========")
