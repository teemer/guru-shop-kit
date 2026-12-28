# คู่มือ API

ทุกจำนวนเงินหน่วยเป็น **บาท** (ทศนิยมได้) ทุก body เป็น JSON ยกเว้นการอัปโหลดไฟล์
body ที่มีฟิลด์เกินจากที่ระบุจะถูกปฏิเสธ

## การยืนยันตัวตน

| ใช้จาก | header |
|---|---|
| เครื่องเจ้าของร้าน (`/merchant/*`) | `Authorization: Bearer sk_shop_...` |
| หน้าร้าน (`/store/*`) | `x-publishable-api-key: pk_...` |

`/store/*` เรียกจากเบราว์เซอร์ได้ทุกโดเมน ส่วน `/merchant/*` มีไว้เรียกจากเครื่องเจ้าของร้าน ห้ามเรียกจากหน้าเว็บ

## ข้อผิดพลาด

รูปแบบ `{"type": "...", "code": "...", "message": "..."}` (`code` ไม่ได้มีทุกครั้ง) `message` เป็นภาษาอังกฤษสำหรับนักพัฒนา หน้าร้านควรเลือกข้อความภาษาของผู้ซื้อจาก `code` หรือสถานะ

| `code` | สถานะ | ความหมาย |
|---|---|---|
| `insufficient_inventory` | 400 | สต็อกไม่พอ |
| `shop_cannot_accept_payments` | 409 | ร้านยังเชื่อมบัญชีรับเงินไม่ครบ |
| `digital_file_missing` | 409 | สินค้าดิจิทัลยังไม่มีไฟล์ |
| `checkout_expired` | 409 | หมดเวลาจ่าย ต้องสร้างตะกร้าใหม่ |
| `payment_processing` | 409 | Stripe กำลังประมวลผล ลองใหม่ภายหลัง |
| `already_paid` | 409 | จ่ายแล้ว ผู้ซื้อยกเลิกเองไม่ได้ |

| สถานะ | ความหมาย |
|---|---|
| 400 | ข้อมูลไม่ถูกต้อง หรือทำไม่ได้ในสถานะนี้ (เช่น สต็อกไม่พอ) |
| 401 | secret key ผิด |
| 404 | ไม่พบ (รวมถึงของร้านอื่น) |
| 409 | ขัดกับสถานะปัจจุบัน อ่าน `message` |
| 422 | อีเมลสมัครแล้ว |
| 429 | เรียกถี่เกิน รอตาม header `Retry-After` (วินาที) |
| 503 | ระบบยังไม่ได้ตั้งค่าการชำระเงิน |

โควตา: ผู้เข้าชมหนึ่งคน 20 ครั้ง/วินาที, หน้าร้านรวม 50 ครั้ง/วินาที (ที่ไม่ได้มาจาก cache 30), API ร้าน 20 ครั้ง/วินาที, สมัครร้าน 5 ครั้ง/ชั่วโมง/IP, ดาวน์โหลด 30 ครั้ง/นาที/IP

---

## สมัครร้าน

### `POST /merchants` (ไม่ต้องยืนยันตัวตน)

`{"name": "ร้านของฉัน", "email": "shop@example.com"}` (ชื่อ 2–100 ตัวอักษร)

```json
{"merchant": {"id": "...", "name": "...", "email": "..."},
 "secret_key": "sk_shop_...", "publishable_key": "pk_..."}
```

`secret_key` แสดงครั้งเดียว

### `GET /merchant/me`

`{"merchant": {"id", "name", "email", "stripe_connected"}}`

### `POST /merchant/secret-key`

ออก secret key ใหม่ ตอบ `201 {"secret_key"}` **key เก่าใช้ไม่ได้ทันที** publishable key ไม่เปลี่ยน หน้าร้านไม่ต้องแก้
ใช้ [tools/rotate-key.mjs](tools/rotate-key.mjs) จะได้บันทึกลง `.env` โดยไม่พิมพ์ออกหน้าจอ

## บัญชีรับเงิน

### `POST /merchant/stripe/onboarding`

`{"return_url": "...", "refresh_url": "..."}` ต้องเป็น `https://` หรือ `http://localhost`
ตอบ `{"url", "expires_at"}` ให้เจ้าของร้านเปิด `url` ลิงก์มีอายุราว 5 นาที

### `GET /merchant/stripe`

`{"connected": true, "charges_enabled": true, "payouts_enabled": true, "requirements_due": []}`

`charges_enabled` เป็น `true` จึงขายได้ `payouts_enabled` เป็น `true` เงินจึงเข้าบัญชีธนาคาร `requirements_due` ไม่ว่างแปลว่า Stripe ยังรอข้อมูล ให้ขอลิงก์ onboarding ใหม่

## สินค้า

### `POST /merchant/products`

| ฟิลด์ | |
|---|---|
| `title` | จำเป็น ไม่เกิน 200 ตัวอักษร |
| `type` | จำเป็น `"physical"` หรือ `"digital"` |
| `status` | `"draft"` (ค่าเริ่มต้น) หรือ `"published"` |
| `description` | ไม่เกิน 10,000 ตัวอักษร |
| `images` | URL แบบ https ไม่เกิน 10 รูป รูปแรกเป็นรูปปก |
| `price`, `stock` | สำหรับสินค้าตัวเลือกเดียว |
| `variants` | `[{"title","price","stock"}]` 1–50 รายการ ชื่อห้ามซ้ำ ใช้แทน `price`/`stock` |

ของจัดส่งต้องมี `stock` ส่วนดิจิทัลไม่นับสต็อก
สินค้าที่สร้างด้วย `price` จะมีตัวเลือกเดียวชื่อ `Default` หน้าร้านไม่ต้องแสดงชื่อนี้

```json
{"title": "เสื้อยืด", "type": "physical", "status": "published",
 "variants": [{"title": "M", "price": 300, "stock": 10},
              {"title": "L", "price": 320, "stock": 5}]}
```

ตอบ `201 {"product": {...}}` รหัสตัวเลือกอยู่ที่ `product.variants[].id`
จำนวนคงเหลือจริง = `stocked_quantity - reserved_quantity` (ใน `variants[].inventory_items[].inventory.location_levels[]`)

### อื่น ๆ

| | |
|---|---|
| `GET /merchant/products?limit=20&offset=0` | `{"products", "count", "limit", "offset"}` |
| `GET /merchant/products/:id` | `{"product"}` |
| `POST /merchant/products/:id` | แก้ `title`, `description`, `images` (แทนทั้งชุด), `status` |
| `POST /merchant/products/:id/variants/:variantId` | `{"price"?, "stock"?}` `stock` คือจำนวนในคลังใหม่ ไม่ใช่จำนวนที่บวกเพิ่ม |
| `DELETE /merchant/products/:id` | ลบสินค้า |

## ไฟล์ดิจิทัล

### `POST /merchant/products/:id/files?filename=ebook.pdf&variant_id=...`

body คือเนื้อไฟล์ตรง ๆ พร้อม `Content-Type: application/octet-stream`
`variant_id` ไม่ใส่ = ผู้ซื้อทุกตัวเลือกได้ไฟล์นี้
ตอบ `201 {"file": {"id", "filename", "size", "variant_id"}}`

ไม่เกิน 200MB ต่อไฟล์ 2GB ต่อร้าน

`GET /merchant/products/:id/files` ดูรายการ, `DELETE /merchant/products/:id/files/:fileId` ลบ
เปลี่ยนไฟล์: อัปโหลดใหม่แล้วลบของเก่า (ผู้ซื้อเดิมจะได้ไฟล์ชุดปัจจุบัน)

## ค่าส่ง

`GET /merchant/shipping` → `{"fee", "currency_code": "thb"}`
`POST /merchant/shipping` `{"fee": 40}`

คิดครั้งเดียวต่อออเดอร์ที่มีของจัดส่ง

## ออเดอร์ (ฝั่งร้าน)

`GET /merchant/orders?limit=20&offset=0` → `{"orders", "count", "limit", "offset"}` ใหม่สุดก่อน
`GET /merchant/orders/:id` → `{"order"}`

ออเดอร์มี `id`, `display_id`, `email`, `created_at`, `status`, `item_total`, `shipping_total`, `total`, `items[]`, `shipping_address`, และ

```json
"payment": {"status": "paid", "amount": 650, "platform_fee": 9.6,
            "refunded_amount": 0, "fully_refunded": false, "refunded_platform_fee": 0, "shipment": null}
```

`payment.status`: `awaiting` (รอจ่าย), `paid`, `canceled` (หมดเวลาหรือยกเลิก)
**ออเดอร์ที่คืนเงินครบแล้วยังเป็น `paid`** ก่อนส่งของต้องดู `fully_refunded` ด้วย
ฟิลด์ `status` ของตัวออเดอร์เป็นสถานะภายใน (`pending` จนกว่าจะยกเลิก) ให้ใช้ `payment` เป็นหลัก

### `POST /merchant/orders/:id/shipment`

`{"carrier": "Kerry", "tracking_number": "...", "tracking_url": "https://..."}` (`tracking_url` ไม่จำเป็น)
ใช้ได้กับออเดอร์ที่จ่ายแล้วและมีของจัดส่ง เรียกซ้ำเพื่อแก้เลขพัสดุได้

### `POST /merchant/orders/:id/refund`

`{}` = คืนที่เหลือทั้งหมด หรือ `{"goods_amount": 100, "shipping_amount": 0}` คืนบางส่วน
ตอบ `{"refunded_amount", "refunded_platform_fee", "notice", "payment"}`

การคืนเงิน **ไม่** คืนสต็อก และค่าธรรมเนียม Stripe ไม่ได้คืน
ถ้ายังไม่ส่งของ ใช้ `cancel` แทน มิฉะนั้นของจะค้างเป็นยอดจอง (ถ้าเรียก `refund` ครบไปแล้ว เรียก `cancel` ตามได้ สต็อกจะถูกคืนและไม่คืนเงินซ้ำ)
คืนเงินครบแล้วลิงก์ดาวน์โหลดใช้ไม่ได้

### `POST /merchant/orders/:id/cancel`

สำหรับออเดอร์ที่ยังไม่ส่งของ: คืนเงินที่เหลือ (ถ้าจ่ายแล้ว) และคืนสต็อก
ถ้าส่งของแล้วใช้ `refund` แทน

### `GET /merchant/orders/:id/downloads`

`{"downloads": [{"filename", "size", "url", "expires_at"}]}` ลิงก์ใหม่อายุ 24 ชั่วโมง ไว้ส่งให้ลูกค้า

---

## หน้าร้าน

### `GET /store/shop`

`{"shop": {"name", "region_id", "currency_code": "thb", "shipping_fee"}}`

### `GET /store/products` และ `GET /store/products/:id`

ต้องส่ง `region_id` และ `fields` จึงจะได้ราคาและสต็อก:

```
/store/products?region_id=REGION_ID&limit=100&fields=id,title,description,thumbnail,metadata,*images,*variants,*variants.calculated_price,%2Bvariants.inventory_quantity
```

(`%2B` คือ `+`)

- ราคา: `variants[].calculated_price.calculated_amount`
- ประเภท: `metadata.fulfillment_type` = `physical` หรือ `digital`
- สต็อก (เฉพาะ physical): `variants[].inventory_quantity` เป็น 0 = หมด
- คำตอบ cache ไว้ 30 วินาที สต็อกจึงอาจช้ากว่าจริงเล็กน้อย

ใช้ `q` (ค้นหา), `limit`, `offset` ได้ ส่วน `fields` ขอได้เฉพาะข้อมูลสินค้า รูป ตัวเลือก ราคา และสต็อก

### ตะกร้า

| | |
|---|---|
| `POST /store/shop/carts` | สร้างตะกร้า |
| `GET /store/shop/carts/:id` | ดูตะกร้า |
| `POST /store/shop/carts/:id/items` | `{"variant_id", "quantity"}` **ตั้ง** จำนวน (0 = เอาออก) |

ทั้งสามตอบ

```json
{"cart": {"id": "...", "currency_code": "thb", "completed": false,
  "items": [{"variant_id", "product_title", "variant_title", "quantity",
             "unit_price", "total", "requires_shipping"}],
  "requires_shipping": true, "subtotal": 600, "shipping_fee": 50, "total": 650}}
```

### `POST /store/shop/carts/:id/checkout`

```json
{"email": "buyer@example.com",
 "success_url": "https://myshop.example/?paid=CART_ID",
 "cancel_url": "https://myshop.example/?canceled=CART_ID",
 "shipping_address": {"first_name": "สมชาย", "last_name": "ใจดี", "phone": "0812345678",
   "address_1": "1 ถนนสุขุมวิท", "address_2": "", "city": "วัฒนา",
   "province": "กรุงเทพมหานคร", "postal_code": "10110"}}
```

`shipping_address` จำเป็นเมื่อ `requires_shipping` เป็น `true`
ตอบ `{"order_id", "status", "checkout_url"}` พาผู้ซื้อไป `checkout_url`

- สต็อกถูกจองตั้งแต่ขั้นนี้ หน้าจ่ายเงินหมดอายุใน 31 นาที แล้วสต็อกถูกคืน
- หลังขั้นนี้แก้ตะกร้าไม่ได้ ถ้าจะแก้ ให้ `cancel` แล้วสร้างตะกร้าใหม่
- ผู้ซื้อที่ยังไม่จ่าย: เอาลิงก์เดิมจาก `checkout_url` ของ `.../payment` ไม่ต้องเรียก checkout ซ้ำ
- ยอดขั้นต่ำ 10 บาท
- 409: ดู `code` ในหัวข้อข้อผิดพลาด
- ชื่อร้านบนหน้าจ่ายเงินคือชื่อธุรกิจในบัญชี Stripe ของร้าน ไม่ใช่ชื่อที่สมัครกับแพลตฟอร์ม

### `GET /store/shop/carts/:id/payment`

`{"order_id", "status", "amount", "refunded_amount", "checkout_url", "shipment"}` ใช้ได้หลัง checkout
`checkout_url` มีเฉพาะตอนที่ยังจ่ายได้ ถ้า `status` เป็น `awaiting` แต่ `checkout_url` เป็น `null` แปลว่าผู้ซื้อส่งการจ่ายแล้วและ Stripe กำลังประมวลผล ห้ามชวนให้จ่ายซ้ำ
หลังผู้ซื้อกลับมาที่ `success_url` ให้ถามทุก 3 วินาทีจนกว่าจะไม่ใช่ `awaiting`
`shipment` คือ `null` หรือ `{"carrier", "tracking_number", "tracking_url", "shipped_at"}`

### `GET /store/shop/carts/:id/downloads`

`{"downloads": [...]}` ว่างจนกว่าจะจ่ายแล้ว

ใครรู้ `cart id` จะดูสถานะและดาวน์โหลดของออเดอร์นั้นได้ จึงอย่าแสดงหรือส่ง `cart id` ให้คนอื่นนอกจากผู้ซื้อ

### `POST /store/shop/carts/:id/cancel`

ยกเลิกออเดอร์ที่ **ยังไม่จ่าย** และคืนสต็อก ตอบ `{"order_id", "status": "canceled"}` ถ้าจ่ายแล้วตอบ 409
