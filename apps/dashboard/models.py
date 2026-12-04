from django.db import models, transaction
from decimal import Decimal

class Building(models.Model):
    name = models.CharField(max_length=150, default="AlwaysSmile")
    width = models.PositiveIntegerField(default=40)
    height = models.PositiveIntegerField(default=30)

    def __str__(self):
        return self.name


class Floor(models.Model):
    building = models.ForeignKey(
        Building,
        on_delete=models.CASCADE,
        related_name="floors",
    )
    number = models.SmallIntegerField()
    name = models.CharField(max_length=100)
    width = models.PositiveIntegerField(default=40)
    height = models.PositiveIntegerField(default=30)

    class Meta:
        ordering = ["number"]
        constraints = [
            models.UniqueConstraint(
                fields=["building", "number"],
                name="unique_building_floor",
            )
        ]

    def __str__(self):
        return f"{self.building.name} - {self.name}"


class Room(models.Model):
    ROOM_TYPES = (
        ("sales", "Merchandise Sales"),
        ("storage", "Storage"),
        ("fitting", "Fitting Rooms"),
        ("management", "Management"),
        ("mess", "Staff Mess Hall"),
        ("lounge", "Staff Lounge"),
        ("corridor", "Customer Corridor"),
        ("entrance", "Entrance"),
        ("service", "Service Area"),
    )

    floor = models.ForeignKey(
        Floor,
        on_delete=models.CASCADE,
        related_name="rooms",
    )

    name = models.CharField(max_length=100)
    room_type = models.CharField(max_length=20, choices=ROOM_TYPES)

    x = models.DecimalField(max_digits=7, decimal_places=2)
    y = models.DecimalField(max_digits=7, decimal_places=2)
    width = models.DecimalField(max_digits=7, decimal_places=2)
    height = models.DecimalField(max_digits=7, decimal_places=2)

    color = models.CharField(max_length=20, default="#E5E7EB")

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.name} ({self.floor.name})"


class Fixture(models.Model):
    FIXTURE_TYPES = (
        ("shelf", "Retail Shelf"),
        ("rack", "Clothing Rack"),
        ("table", "Display Table"),
        ("cabinet", "Display Cabinet"),
        ("island", "Promotional Island"),
    )

    floor = models.ForeignKey(
        Floor,
        on_delete=models.CASCADE,
        related_name="fixtures",
    )

    room = models.ForeignKey(
        Room,
        on_delete=models.CASCADE,
        related_name="fixtures",
        null=True,
        blank=True,
    )

    name = models.CharField(max_length=100)
    fixture_type = models.CharField(
        max_length=20,
        choices=FIXTURE_TYPES,
        default="shelf",
    )

    x = models.DecimalField(max_digits=7, decimal_places=2, default=5)
    y = models.DecimalField(max_digits=7, decimal_places=2, default=5)

    width = models.DecimalField(max_digits=7, decimal_places=2, default=1.2)
    depth = models.DecimalField(max_digits=7, decimal_places=2, default=0.8)

    color = models.CharField(max_length=20, default="#2563EB")

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return self.name

class FixtureComponent(models.Model):
    COMPONENT_TYPES = (
        ("shelf", "Shelf"),
        ("rail", "Hanging Rail"),
        ("surface", "Display Surface"),
        ("compartment", "Compartment"),
    )

    fixture = models.ForeignKey(
        Fixture,
        on_delete=models.CASCADE,
        related_name="components",
    )

    name = models.CharField(max_length=100)

    component_type = models.CharField(
        max_length=20,
        choices=COMPONENT_TYPES,
    )

    width = models.DecimalField(
        max_digits=7,
        decimal_places=2,
    )

    depth = models.DecimalField(
        max_digits=7,
        decimal_places=2,
    )

    height = models.DecimalField(
        max_digits=7,
        decimal_places=2,
    )

    # Position within the fixture
    position = models.PositiveIntegerField(default=0)

    # Optional offsets for more accurate visual layouts
    offset_x = models.DecimalField(
        max_digits=7,
        decimal_places=2,
        default=0,
    )

    offset_y = models.DecimalField(
        max_digits=7,
        decimal_places=2,
        default=0,
    )

    elevation = models.DecimalField(
        max_digits=7,
        decimal_places=2,
        default=0,
    )

    # Additional fixture-specific configuration
    settings = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["position", "id"]

    def __str__(self):
        return f"{self.fixture.name} - {self.name}"

class SalesChannel(models.Model):
    CHANNEL_CHOICES = (
        ("online", "Online"),
        ("in_person", "In Person"),
        ("mobile", "Mobile"),
    )

    code = models.CharField(
        max_length=30,
        choices=CHANNEL_CHOICES,
        unique=True,
    )

    def __str__(self):
        return self.get_code_display()

class ProductChannelPrice(models.Model):
    product = models.ForeignKey(
        "MerchandiseProduct",
        on_delete=models.CASCADE,
        related_name="channel_prices",
    )

    channel = models.ForeignKey(
        SalesChannel,
        on_delete=models.CASCADE,
        related_name="product_prices",
    )

    selling_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
    )

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["product", "channel"],
                name="unique_product_channel_price",
            )
        ]

    def __str__(self):
        return (
            f"{self.product.title} - "
            f"{self.channel.get_code_display()}"
        )

class MerchandiseProduct(models.Model):

    PRICING_MODE_CHOICES = (
        ("same", "Same price across channels"),
        ("separate", "Different prices by channel"),
    )

    pricing_mode = models.CharField(
        max_length=10,
        choices=PRICING_MODE_CHOICES,
        default="same",
    )

    external_id = models.PositiveIntegerField(
        unique=True,
        null=True,
        blank=True,
    )

    title = models.CharField(max_length=250)

    # Product identification
    sku = models.CharField(
        max_length=100,
        unique=True,
        null=True,
        blank=True,
        db_index=True,
    )

    barcode = models.CharField(
        max_length=100,
        unique=True,
        null=True,
        blank=True,
        db_index=True,
    )

    category = models.CharField(max_length=100, blank=True)
    brand = models.CharField(max_length=150, blank=True)

    price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )

    api_discount_percentage = models.DecimalField(
        max_digits=6,
        decimal_places=2,
        default=0,
    )

    # AlwaysSmile global selling price override
    selling_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
    )

    weight = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
    )

    width = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
    )

    height = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
    )

    depth = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
    )

    thumbnail = models.URLField(max_length=500, blank=True)

    # Overall inventory stock from DummyJSON
    stock = models.PositiveIntegerField(default=0)

    # Independently selectable sales channels
    sales_channels = models.ManyToManyField(
        SalesChannel,
        related_name="products",
        blank=True,
    )

    updated_at = models.DateTimeField(auto_now=True)

    @property
    def api_discount_price(self):
        """Calculate the discounted price supplied by DummyJSON."""

        return (
            self.price
            * (
                Decimal("1")
                - self.api_discount_percentage / Decimal("100")
            )
        ).quantize(Decimal("0.01"))

    @property
    def effective_price(self):
        """Return the authoritative AlwaysSmile selling price."""

        if self.selling_price is not None:
            return self.selling_price

        return self.api_discount_price

    @property
    def actual_discount_percentage(self):
        """Calculate the actual discount against the original API price."""

        if self.price <= 0:
            return Decimal("0.00")

        percentage = (
            (self.price - self.effective_price)
            / self.price
        ) * Decimal("100")

        return percentage.quantize(Decimal("0.01"))

    @property
    def is_available_in_store(self):
        return self.sales_channels.filter(
            code="in_person"
        ).exists()


    @property
    def is_available_online(self):
        return self.sales_channels.filter(
            code="online"
        ).exists()


    @property
    def is_available_mobile(self):
        return self.sales_channels.filter(
            code="mobile"
        ).exists()

    def __str__(self):
        return self.title

    @property
    def channel_pricing(self):
        return {
            "retail": self.get_channel_price("in_person"),
            "ecommerce": self.get_channel_price("online"),
            "mobile": self.get_channel_price("mobile"),
        }

    def get_channel_price(self, channel_code):
        channel_price = self.channel_prices.filter(
            channel__code=channel_code
        ).first()

        if channel_price:
            return channel_price.selling_price

        return self.effective_price


class Planogram(models.Model):
    fixture = models.OneToOneField(
        Fixture,
        on_delete=models.CASCADE,
        related_name="planogram",
    )

    name = models.CharField(max_length=150, blank=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name or f"Planogram - {self.fixture.name}"

class FixtureShelf(models.Model):
    fixture = models.ForeignKey(
        Fixture, on_delete=models.CASCADE, related_name="shelves"
    )
    name = models.CharField(max_length=100)
    width = models.DecimalField(max_digits=7, decimal_places=2)
    depth = models.DecimalField(max_digits=7, decimal_places=2)
    height = models.DecimalField(max_digits=7, decimal_places=2)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]

    def __str__(self):
        return f"{self.fixture.name} - {self.name}"

class PlanogramItem(models.Model):
    planogram = models.ForeignKey(
        Planogram,
        on_delete=models.CASCADE,
        related_name="items",
    )

    product = models.ForeignKey(
        MerchandiseProduct,
        on_delete=models.CASCADE,
        related_name="planogram_items",
    )

    shelf = models.ForeignKey(
        "dashboard.FixtureShelf",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="planogram_items",
    )

    component = models.ForeignKey(
        FixtureComponent,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="planogram_items",
    )

    quantity = models.PositiveIntegerField(default=1)

    facings = models.PositiveIntegerField(default=1)

    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["planogram", "product"],
                name="unique_product_per_planogram",
            )
        ]

    def __str__(self):
        return f"{self.product.title} x {self.quantity}"

def get_fixture_components(fixture):
    """Retrieve physical components for a fixture."""

    validate_fixture(fixture)

    return (
        FixtureComponent.objects
        .filter(fixture=fixture)
        .order_by("position", "id")
    )

@transaction.atomic
def delete_fixture_component(fixture, component_id):
    """
    Delete one physical component.

    Legacy FixtureShelf and PlanogramItem records
    are deliberately preserved.
    """

    validate_fixture(fixture)

    if isinstance(component_id, bool):
        raise ValidationError("Invalid component ID.")

    try:
        component_id = int(component_id)
    except (TypeError, ValueError):
        raise ValidationError("Invalid component ID.")

    if component_id < 1:
        raise ValidationError("Invalid component ID.")

    try:
        locked_fixture = Fixture.objects.select_for_update().get(
            pk=fixture.pk
        )

        component = FixtureComponent.objects.select_for_update().get(
            pk=component_id,
            fixture=locked_fixture,
        )

    except (Fixture.DoesNotExist, FixtureComponent.DoesNotExist):
        raise ValidationError(
            "Component not found for this fixture."
        )

    component.delete()

    return True
