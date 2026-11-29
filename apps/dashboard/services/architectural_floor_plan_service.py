
"""
AlwaysSmile Department Store
Architectural Floor Plan Service.

Retrieves existing building, floor, room and fixture records
and generates illustrative architectural floor-plan data.

Read-only: Does not create, update or delete database records.
"""

from django.core.exceptions import ValidationError

from apps.dashboard.models import Building, Floor

from apps.dashboard.planogram.floor_illustrations import (
    build_illustration,
)


def get_architectural_floor_plan(building_id, floor_number):
    """
    Generate an illustrative floor plan for one physical floor.
    """

    try:
        building = Building.objects.get(pk=building_id)
    except Building.DoesNotExist:
        raise ValidationError("Building not found.")

    try:
        floor = Floor.objects.get(
            building=building,
            number=floor_number,
        )
    except Floor.DoesNotExist:
        raise ValidationError("Floor not found.")

    # --------------------------------------------------------
    # LOAD ROOMS
    # --------------------------------------------------------

    rooms = list(
        floor.rooms.order_by("id")
    )

    # --------------------------------------------------------
    # LOAD FIXTURES
    # --------------------------------------------------------

    fixtures = list(
        floor.fixtures.select_related("room").order_by("id")
    )

    # --------------------------------------------------------
    # GENERATE ARCHITECTURAL ILLUSTRATION
    # --------------------------------------------------------

    illustration = build_illustration(
        floor=floor,
        rooms=rooms,
        fixtures=fixtures,
    )

    # --------------------------------------------------------
    # RETURN READ-ONLY FLOOR PLAN
    # --------------------------------------------------------

    return {
        "building": {
            "id": building.id,
            "name": building.name,
            "width": building.width,
            "height": building.height,
        },

        "floor": {
            "id": floor.id,
            "number": floor.number,
            "name": floor.name,
            "width": floor.width,
            "height": floor.height,
        },

        "room_count": len(rooms),

        "rooms": [
            {
                "id": room.id,
                "name": room.name,
                "type": room.room_type,
                "x": float(room.x),
                "y": float(room.y),
                "width": float(room.width),
                "height": float(room.height),
                "color": room.color,
            }
            for room in rooms
        ],

        "fixture_count": len(fixtures),

        "fixtures": [
            {
                "id": fixture.id,
                "name": fixture.name,
                "type": fixture.fixture_type,
                "x": float(fixture.x),
                "y": float(fixture.y),
                "width": float(fixture.width),
                "depth": float(fixture.depth),
                "room_id": fixture.room_id,
                "room_name": (
                    fixture.room.name
                    if fixture.room else None
                ),
            }
            for fixture in fixtures
        ],

        "illustration": illustration,
    }
