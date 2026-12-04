
import json
from decimal import Decimal

from django.test import TestCase
from django.urls import reverse

from apps.dashboard.models import (
    MerchandiseProduct,
    ProductChannelPrice,
    SalesChannel,
)


class MerchandisePricingTests(TestCase):
    def setUp(self):
        self.url = reverse(
            "dashboard:merchandise_update_product_pricing",
            args=[1],
        )

        self.in_person = SalesChannel.objects.create(
            code="in_person"
        )
        self.online = SalesChannel.objects.create(
            code="online"
        )
        self.mobile = SalesChannel.objects.create(
            code="mobile"
        )

        self.product = MerchandiseProduct.objects.create(
            external_id=9001,
            title="Pricing Regression Product",
            category="Electronics",
            brand="AlwaysSmile",
            price=Decimal("100.00"),
            stock=50,
        )

        self.product.sales_channels.add(
            self.in_person,
            self.online,
        )

        self.url = reverse(
            "dashboard:merchandise_update_product_pricing",
            args=[self.product.pk],
        )

    def save_pricing(self, payload):
        return self.client.post(
            self.url,
            data=json.dumps(payload),
            content_type="application/json",
        )

    def test_same_mode_saves_global_price(self):
        response = self.save_pricing({
            "pricing_mode": "same",
            "selling_price": "89.99",
        })

        self.assertEqual(response.status_code, 200)

        self.product.refresh_from_db()

        self.assertEqual(
            self.product.selling_price,
            Decimal("89.99"),
        )
        self.assertEqual(self.product.pricing_mode, "same")

    def test_same_mode_removes_existing_channel_overrides(self):
        ProductChannelPrice.objects.create(
            product=self.product,
            channel=self.in_person,
            selling_price=Decimal("79.99"),
        )

        response = self.save_pricing({
            "pricing_mode": "same",
            "selling_price": "89.99",
        })

        self.assertEqual(response.status_code, 200)

        self.assertFalse(
            ProductChannelPrice.objects.filter(
                product=self.product
            ).exists()
        )

    def test_separate_mode_saves_channel_overrides(self):
        response = self.save_pricing({
            "pricing_mode": "separate",
            "selling_price": "100.00",
            "channel_prices": {
                "in_person": "95.00",
                "online": "89.99",
            },
        })

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            ProductChannelPrice.objects.get(
                product=self.product,
                channel=self.in_person,
            ).selling_price,
            Decimal("95.00"),
        )

        self.assertEqual(
            ProductChannelPrice.objects.get(
                product=self.product,
                channel=self.online,
            ).selling_price,
            Decimal("89.99"),
        )

    def test_null_channel_price_removes_override(self):
        ProductChannelPrice.objects.create(
            product=self.product,
            channel=self.in_person,
            selling_price=Decimal("75.00"),
        )

        response = self.save_pricing({
            "pricing_mode": "separate",
            "selling_price": "100.00",
            "channel_prices": {
                "in_person": None,
                "online": "90.00",
            },
        })

        self.assertEqual(response.status_code, 200)

        self.assertFalse(
            ProductChannelPrice.objects.filter(
                product=self.product,
                channel=self.in_person,
            ).exists()
        )

        self.product.refresh_from_db()

        self.assertEqual(
            self.product.get_channel_price("in_person"),
            Decimal("100.00"),
        )

    def test_blank_global_price_uses_api_price(self):
        response = self.save_pricing({
            "pricing_mode": "same",
            "selling_price": None,
        })

        self.assertEqual(response.status_code, 200)

        self.product.refresh_from_db()

        self.assertIsNone(self.product.selling_price)

    def test_unassigned_channel_is_rejected(self):
        response = self.save_pricing({
            "pricing_mode": "separate",
            "selling_price": "100.00",
            "channel_prices": {
                "mobile": "90.00",
            },
        })

        self.assertEqual(response.status_code, 400)

        self.product.refresh_from_db()

        self.assertIsNone(self.product.selling_price)

        self.assertFalse(
            ProductChannelPrice.objects.filter(
                product=self.product
            ).exists()
        )

    def test_negative_price_is_rejected(self):
        response = self.save_pricing({
            "pricing_mode": "same",
            "selling_price": "-10.00",
        })

        self.assertEqual(response.status_code, 400)

        self.product.refresh_from_db()

        self.assertIsNone(self.product.selling_price)

    def test_price_with_excess_decimal_places_is_rejected(self):
        response = self.save_pricing({
            "pricing_mode": "same",
            "selling_price": "10.999",
        })

        self.assertEqual(response.status_code, 400)

    def test_invalid_pricing_mode_is_rejected(self):
        response = self.save_pricing({
            "pricing_mode": "invalid",
            "selling_price": "10.00",
        })

        self.assertEqual(response.status_code, 400)

    def test_invalid_json_is_rejected(self):
        response = self.client.post(
            self.url,
            data="{invalid",
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)

    def test_missing_global_price_is_rejected(self):
        response = self.save_pricing({
            "pricing_mode": "same",
        })

        self.assertEqual(response.status_code, 400)

    def test_separate_mode_uses_global_fallback_for_missing_override(self):
        response = self.save_pricing({
            "pricing_mode": "separate",
            "selling_price": "85.00",
            "channel_prices": {
                "in_person": "75.00",
            },
        })

        self.assertEqual(response.status_code, 200)

        self.product.refresh_from_db()

        self.assertEqual(
            self.product.get_channel_price("in_person"),
            Decimal("75.00"),
        )

        self.assertEqual(
            self.product.get_channel_price("online"),
            Decimal("85.00"),
        )

    def test_same_mode_uses_global_price_after_previous_overrides(self):
        ProductChannelPrice.objects.create(
            product=self.product,
            channel=self.in_person,
            selling_price=Decimal("70.00"),
        )

        ProductChannelPrice.objects.create(
            product=self.product,
            channel=self.online,
            selling_price=Decimal("65.00"),
        )

        response = self.save_pricing({
            "pricing_mode": "same",
            "selling_price": "90.00",
        })

        self.assertEqual(response.status_code, 200)

        self.product.refresh_from_db()

        self.assertEqual(
            self.product.effective_price,
            Decimal("90.00"),
        )

        self.assertFalse(
            ProductChannelPrice.objects.filter(
                product=self.product
            ).exists()
        )

    def test_channel_overrides_persist_after_reload(self):
        response = self.save_pricing({
            "pricing_mode": "separate",
            "selling_price": "100.00",
            "channel_prices": {
                "in_person": "95.00",
                "online": "89.99",
            },
        })

        self.assertEqual(response.status_code, 200)

        product = MerchandiseProduct.objects.get(
            pk=self.product.pk
        )

        self.assertEqual(
            product.get_channel_price("in_person"),
            Decimal("95.00"),
        )

        self.assertEqual(
            product.get_channel_price("online"),
            Decimal("89.99"),
        )

        self.assertEqual(
            product.get_channel_price("mobile"),
            product.effective_price,
        )

    def test_invalid_channel_does_not_modify_existing_pricing(self):
        self.product.selling_price = Decimal("95.00")
        self.product.pricing_mode = "separate"
        self.product.save()

        ProductChannelPrice.objects.create(
            product=self.product,
            channel=self.in_person,
            selling_price=Decimal("90.00"),
        )

        response = self.save_pricing({
            "pricing_mode": "separate",
            "selling_price": "80.00",
            "channel_prices": {
                "in_person": "75.00",
                "mobile": "70.00",
            },
        })

        self.assertEqual(response.status_code, 400)

        self.product.refresh_from_db()

        self.assertEqual(
            self.product.selling_price,
            Decimal("95.00"),
        )

        self.assertEqual(
            self.product.pricing_mode,
            "separate",
        )

        self.assertEqual(
            ProductChannelPrice.objects.get(
                product=self.product,
                channel=self.in_person,
            ).selling_price,
            Decimal("90.00"),
        )
