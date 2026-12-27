import { type Notification } from './email.schema'
// Built-in Liquid for each notification, in each language we have words for: what a shop sends until it edits one (Settings →
// Notifications), and what "Revert to default" goes back to. Simple table HTML with inline styles, the kind email clients render.

const BUTTON =
  'display:inline-block;background:#0b7f4f;color:#ffffff;text-decoration:none;padding:14px 24px;border-radius:12px;font-weight:600;'
const BOX = 'background:#eefaf3;border-radius:12px;padding:18px 20px;margin:0 0 24px;'
const MUTED = 'color:#456357;'

const EN = {
  subtotal: 'Subtotal',
  includingTax: 'Including tax',
  tax: 'Tax',
  discount: 'Discount',
  shippingCost: 'Shipping',
  total: 'Total',
  shippingAddress: 'Shipping address',
  pickupPoint: 'Pickup point',
  madeWith: `Shop made with <a href="https://shopyo.co" style="${MUTED}">Shopyo</a>`,
  thankYou: 'Thank you for your order!',
  received:
    "Hi {{ order.customer.first_name | default: 'there' }}, we've received order {{ order.name }} and are getting it ready.",
  howToPay: 'How to pay',
  onItsWay: 'Your order is on its way',
  shipped: "Hi {{ order.customer.first_name | default: 'there' }}, order {{ order.name }} has shipped.",
  trackingNumber:
    '{% if fulfillment.tracking_company %}{{ fulfillment.tracking_company }} tracking number{% else %}Tracking number{% endif %}',
  track: 'Track your package',
  cancelled: 'Your order has been cancelled',
  cancelledWhy:
    "Hi {{ order.customer.first_name | default: 'there' }}, order {{ order.name }} was cancelled{% case order.cancel_reason %}{% when 'customer' %} at your request{% when 'inventory' %} because some items are no longer in stock{% when 'declined' %} because the payment was declined{% endcase %}.",
  refunding: 'Your payment is being refunded to the way you paid.',
  refundOnItsWay: 'Your refund is on its way',
  refunded:
    "Hi {{ order.customer.first_name | default: 'there' }}, we refunded {{ refund.amount | money }} for order {{ order.name }}{% if order.payment_method %} to the way you paid ({{ order.payment_method }}){% endif %}.",
  fullyRefunded: 'That is everything you paid for this order.',
  fewDays: 'It can take a few days to show on your statement.',
  newOrder: 'New order {{ order.name }}',
  placed:
    "{{ order.customer.name | default: order.email }} placed an order for {{ order.total_price | money }}{% if order.financial_status == 'pending' %}, awaiting payment{% if order.payment_method %} by {{ order.payment_method }}{% endif %}{% endif %}.",
  viewOrder: 'View order',
  callToConfirm: 'Call to confirm:',
  whatsapp: 'Confirm on WhatsApp',
  whatsappReady: '. The message is written for you.',
  noteFromCustomer: 'Note from the customer',
  signInCode: 'Your sign-in code',
  enterCode: 'Enter this code to sign in to {{ shop.name }}. It expires in {{ expires_in_minutes }} minutes.',
  ignoreCode: "If you didn't ask for this code, you can ignore this email.",
  leftBehind: 'You left something behind',
  cartWaiting:
    'Hi{% if checkout.first_name %} {{ checkout.first_name }}{% endif %}, your cart at {{ shop.name }} is waiting for you.',
  completeOrder: 'Complete your order',
  whyThisEmail: "You're getting this because you started a checkout at {{ shop.name }}.",
  unsubscribe: 'Unsubscribe',
  subjectConfirmed: 'Order {{ order.name }} confirmed',
  subjectShipped: 'Order {{ order.name }} is on its way',
  subjectCancelled: 'Order {{ order.name }} has been cancelled',
  subjectRefund: 'Your refund for order {{ order.name }}',
  subjectStaff: '[{{ shop.name }}] New order {{ order.name }} ({{ order.total_price | money }})',
  subjectCode: '{{ code }} is your {{ shop.name }} sign-in code',
  subjectCart: 'You left something in your cart at {{ shop.name }}',
}

// Every key EN has. `{{ … }}` and `{% … %}` stay as they are.
const UR: typeof EN = {
  subtotal: 'اشیاء کی رقم',
  includingTax: 'ٹیکس شامل ہے',
  tax: 'ٹیکس',
  discount: 'ڈسکاؤنٹ',
  shippingCost: 'ڈیلیوری',
  total: 'کل رقم',
  shippingAddress: 'ڈیلیوری کا پتہ',
  pickupPoint: 'یہاں سے لیں',
  madeWith: `یہ دکان <a href="https://shopyo.co" style="${MUTED}">Shopyo</a> پر بنی ہے`,
  thankYou: 'آپ کے آرڈر کا شکریہ!',
  received:
    'السلام علیکم{% if order.customer.first_name %} {{ order.customer.first_name }}&rlm;{% endif %}، ہمیں آپ کا آرڈر <span dir="ltr">{{ order.name }}</span> مل گیا ہے اور ہم اسے تیار کر رہے ہیں۔',
  howToPay: 'ادائیگی کا طریقہ',
  onItsWay: 'آپ کا آرڈر روانہ ہو گیا',
  shipped:
    'السلام علیکم{% if order.customer.first_name %} {{ order.customer.first_name }}&rlm;{% endif %}، آپ کا آرڈر <span dir="ltr">{{ order.name }}</span> بھیج دیا گیا ہے۔',
  trackingNumber: '{% if fulfillment.tracking_company %}{{ fulfillment.tracking_company }} کا {% endif %}ٹریکنگ نمبر',
  track: 'اپنا پارسل دیکھیں',
  cancelled: 'آپ کا آرڈر منسوخ ہو گیا ہے',
  cancelledWhy:
    "السلام علیکم{% if order.customer.first_name %} {{ order.customer.first_name }}&rlm;{% endif %}، {% case order.cancel_reason %}{% when 'customer' %}آپ کے کہنے پر {% when 'inventory' %}کچھ چیزیں ختم ہو جانے کی وجہ سے {% when 'declined' %}ادائیگی نہ ہونے کی وجہ سے {% endcase %}آرڈر <span dir=\"ltr\">{{ order.name }}</span> منسوخ کر دیا گیا ہے۔",
  refunding: 'آپ کی رقم اسی طریقے سے واپس کی جا رہی ہے جس سے آپ نے ادا کی تھی۔',
  refundOnItsWay: 'آپ کی رقم واپس کی جا رہی ہے',
  refunded:
    'السلام علیکم{% if order.customer.first_name %} {{ order.customer.first_name }}&rlm;{% endif %}، ہم نے آرڈر <span dir="ltr">{{ order.name }}</span> کے <span dir="ltr">{{ refund.amount | money }}</span> واپس کر دیے ہیں{% if order.payment_method %}، اسی طریقے سے جس سے آپ نے ادا کیے تھے ({{ order.payment_method }}){% endif %}۔',
  fullyRefunded: 'آپ نے اس آرڈر کے لیے جو ادا کیا تھا وہ پورا واپس ہو گیا ہے۔',
  fewDays: 'رقم آپ کے اکاؤنٹ میں نظر آنے میں چند دن لگ سکتے ہیں۔',
  newOrder: 'نیا آرڈر <span dir="ltr">{{ order.name }}</span>',
  placed:
    '{{ order.customer.name | default: order.email }} نے <span dir="ltr">{{ order.total_price | money }}</span> کا آرڈر دیا ہے{% if order.financial_status == \'pending\' %}، ادائیگی باقی ہے{% if order.payment_method %} ({{ order.payment_method }}){% endif %}{% endif %}۔',
  viewOrder: 'آرڈر دیکھیں',
  callToConfirm: 'تصدیق کے لیے فون کریں:',
  whatsapp: 'واٹس ایپ پر تصدیق کریں',
  whatsappReady: '۔ پیغام پہلے سے لکھا ہوا ہے۔',
  noteFromCustomer: 'گاہک کا نوٹ',
  signInCode: 'آپ کا سائن ان کوڈ',
  enterCode: '{{ shop.name }} میں سائن ان کرنے کے لیے یہ کوڈ لکھیں۔ یہ {{ expires_in_minutes }} منٹ تک کام کرے گا۔',
  ignoreCode: 'اگر آپ نے یہ کوڈ نہیں مانگا تو اس ای میل کو نظر انداز کر دیں۔',
  leftBehind: 'آپ کی چیزیں ابھی کارٹ میں ہیں',
  cartWaiting:
    'السلام علیکم{% if checkout.first_name %} {{ checkout.first_name }}&rlm;{% endif %}، {{ shop.name }} پر آپ کا کارٹ آپ کا انتظار کر رہا ہے۔',
  completeOrder: 'اپنا آرڈر مکمل کریں',
  whyThisEmail: 'یہ ای میل اس لیے آئی ہے کہ آپ نے {{ shop.name }} پر آرڈر شروع کیا تھا۔',
  unsubscribe: 'یہ ای میلز بند کریں',
  subjectConfirmed: 'آپ کا آرڈر {{ order.name }} مل گیا',
  subjectShipped: 'آپ کا آرڈر {{ order.name }} روانہ ہو گیا',
  subjectCancelled: 'آپ کا آرڈر {{ order.name }} منسوخ ہو گیا',
  subjectRefund: 'آرڈر {{ order.name }} کی رقم کی واپسی',
  subjectStaff: '[{{ shop.name }}] نیا آرڈر {{ order.name }} ({{ order.total_price | money }})',
  subjectCode: '{{ shop.name }} کا سائن ان کوڈ: {{ code }}',
  subjectCart: '{{ shop.name }} پر آپ کی چیزیں ابھی کارٹ میں ہیں',
}

type Template = { subject: string; body: string }

/** The emails with one language's words. Right to left mirrors the layout; amounts, numbers and codes stay left to right. */
function build(t: typeof EN, rtl: boolean): Record<Notification, Template> {
  const [start, end] = rtl ? ['right', 'left'] : ['left', 'right']
  const ltr = rtl ? ' dir="ltr"' : ''
  const amount = `align="${end}"${ltr}`
  const H1 = `font-size:26px;line-height:${rtl ? 52 : 32}px;`

  const ITEMS = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 16px;">
  {% for line in order.line_items %}
  <tr>
    <td style="padding:10px 0;border-bottom:1px solid #cde9da;vertical-align:middle;">
      {% if line.image_url %}<img src="{{ line.image_url }}" alt="" width="56" height="56" style="border-radius:10px;object-fit:cover;vertical-align:middle;margin-${end}:12px;">{% endif %}
      ${rtl ? '<span dir="auto">' : ''}{{ line.title }}{% if line.variant_title %} <span style="${MUTED}">· {{ line.variant_title }}</span>{% endif %} × {{ line.quantity }}${rtl ? '</span>' : ''}
    </td>
    <td ${amount} style="padding:10px 0;border-bottom:1px solid #cde9da;vertical-align:middle;white-space:nowrap;">{{ line.line_price | money }}</td>
  </tr>
  {% endfor %}
</table>`

  const TOTALS = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin:0 0 8px;">
  <tr><td style="padding:2px 0;${MUTED}">${t.subtotal}</td><td ${amount}>{{ order.subtotal_price | money }}</td></tr>
  {% if order.total_discounts > 0 %}<tr><td style="padding:2px 0;${MUTED}">${t.discount}{% if order.discount_codes.size > 0 %} ({{ order.discount_codes | join: ', ' }}){% endif %}</td><td ${amount}>−{{ order.total_discounts | money }}</td></tr>{% endif %}
  {% if order.shipping_method %}<tr><td style="padding:2px 0;${MUTED}">${t.shippingCost} ({{ order.shipping_method.title }})</td><td ${amount}>{{ order.shipping_price | money }}</td></tr>{% endif %}
  {% if order.total_tax > 0 %}<tr><td style="padding:2px 0;${MUTED}">{% if order.taxes_included %}${t.includingTax}{% else %}${t.tax}{% endif %}</td><td ${amount}>{{ order.total_tax | money }}</td></tr>{% endif %}
  <tr><td style="padding:10px 0 0;font-size:16px;font-weight:600;">${t.total}</td><td ${amount} style="padding:10px 0 0;font-size:16px;font-weight:600;">{{ order.total_price | money }}</td></tr>
</table>`

  const ADDRESS = `{% if order.shipping_address %}
<h2 style="font-size:15px;margin:24px 0 4px;">${t.shippingAddress}</h2>
<p style="margin:0;color:#456357;">
  {{ order.shipping_address.name }}<br>
  {% if order.shipping_address.company %}{{ order.shipping_address.company }}<br>{% endif %}
  {{ order.shipping_address.address1 }}{% if order.shipping_address.address2 %}, {{ order.shipping_address.address2 }}{% endif %}<br>
  {{ order.shipping_address.city }}{% if order.shipping_address.province %}, {{ order.shipping_address.province }}{% endif %} {{ order.shipping_address.zip }}<br>
  {{ order.shipping_address.country }}
</p>
{% endif %}{% if order.shipping_method.pickup_point %}
<h2 style="font-size:15px;margin:24px 0 4px;">${t.pickupPoint}</h2>
<p style="margin:0;color:#456357;">
  {{ order.shipping_method.pickup_point.name }}<br>
  {{ order.shipping_method.pickup_point.address1 }}{% if order.shipping_method.pickup_point.address2 %}, {{ order.shipping_method.pickup_point.address2 }}{% endif %}<br>
  {{ order.shipping_method.pickup_point.zip }} {{ order.shipping_method.pickup_point.city }}
</p>
{% endif %}`

  const LAYOUT = `<!doctype html>
<html${rtl ? ' lang="ur" dir="rtl"' : ''}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{ subject }}</title>
</head>
<body style="margin:0;padding:0;background:#eefaf3;font-family:${rtl ? "'Noto Nastaliq Urdu','Jameel Noori Nastaleeq','Urdu Typesetting'," : ''}Figtree,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#06281a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eefaf3;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;border-top:6px solid #0b7f4f;text-align:${start};">
          <tr>
            <td style="padding:24px 32px;border-bottom:1px solid #cde9da;">
              {% if shop.logo_url %}<img src="{{ shop.logo_url }}" alt="{{ shop.name }}" height="40" style="display:block;height:40px;width:auto;">{% else %}<strong style="font-size:22px;line-height:28px;font-weight:800;">{{ shop.name }}</strong>{% endif %}
            </td>
          </tr>
          <tr>
            <td style="padding:32px;font-size:16px;line-height:${rtl ? 2 : 1.55};">
              {{ content_for_layout }}
            </td>
          </tr>
        </table>
        <p style="font-size:12px;${MUTED}margin:16px 0 0;">
          {{ shop.name }}{% if shop.url %} · <a href="{{ shop.url }}" style="${MUTED}">{{ shop.url | remove: 'https://' | remove: 'http://' }}</a>{% endif %}<br>
          ${t.madeWith}
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
`

  const ORDER_CONFIRMATION = `<h1 style="${H1}font-weight:800;margin:0 0 8px;">${t.thankYou}</h1>
<p style="margin:0 0 24px;">${t.received}</p>

{% if order.financial_status == 'pending' and order.payment_instructions %}
<div style="${BOX}word-break:break-word;overflow-wrap:anywhere;">
  <strong>${t.howToPay}{% if order.payment_method %} ({{ order.payment_method }}){% endif %}</strong><br>
  {{ order.payment_instructions | newline_to_br }}
</div>
{% endif %}

${ITEMS}
${TOTALS}
${ADDRESS}
`

  const SHIPPING_CONFIRMATION = `<h1 style="${H1}font-weight:800;margin:0 0 8px;">${t.onItsWay}</h1>
<p style="margin:0 0 24px;">${t.shipped}</p>

{% if fulfillment.tracking_number or fulfillment.tracking_url %}
<div style="${BOX}">
  {% if fulfillment.tracking_number %}
  ${t.trackingNumber}: <strong${ltr}>{{ fulfillment.tracking_number }}</strong><br>
  {% endif %}
  {% if fulfillment.tracking_url %}<a href="{{ fulfillment.tracking_url }}" style="${BUTTON}margin-top:12px;">${t.track}</a>{% endif %}
</div>
{% endif %}

${ITEMS}
${ADDRESS}
`

  const ORDER_CANCELLED = `<h1 style="${H1}font-weight:800;margin:0 0 8px;">${t.cancelled}</h1>
<p style="margin:0 0 24px;">
  ${t.cancelledWhy}
  {% if order.financial_status == 'paid' or order.financial_status == 'partially_paid' or order.financial_status == 'refunded' %}${t.refunding}{% endif %}
</p>

${ITEMS}
${TOTALS}
`

  const REFUND_CONFIRMATION = `<h1 style="${H1}font-weight:800;margin:0 0 8px;">${t.refundOnItsWay}</h1>
<p style="margin:0 0 24px;">
  ${t.refunded}
  {% if refund.fully_refunded %}${t.fullyRefunded}{% endif %}
  ${t.fewDays}
</p>

${ITEMS}
${TOTALS}
`

  const STAFF_ORDER = `<h1 style="${H1}font-weight:800;margin:0 0 8px;">${t.newOrder}</h1>
<p style="margin:0 0 24px;">
  ${t.placed}
</p>
<p style="margin:0 0 24px;"><a href="{{ order.admin_url }}" style="${BUTTON}">${t.viewOrder}</a></p>
{% assign phone = order.shipping_address.phone | default: order.phone %}
{% if phone %}<p style="margin:0 0 24px;">${t.callToConfirm} <a href="tel:{{ phone }}"${ltr} style="color:#075c39;font-weight:600;">{{ phone }}</a></p>{% endif %}
{% if order.whatsapp_url %}<p style="margin:0 0 24px;"><a href="{{ order.whatsapp_url }}" style="color:#075c39;font-weight:600;">${t.whatsapp}</a>${t.whatsappReady}</p>{% endif %}

${ITEMS}
${TOTALS}
{% if order.note %}
<h2 style="font-size:15px;margin:24px 0 4px;">${t.noteFromCustomer}</h2>
<p style="margin:0;color:#456357;">{{ order.note | newline_to_br }}</p>
{% endif %}
${ADDRESS}
`

  const LOGIN_CODE = `<h1 style="${H1}font-weight:800;margin:0 0 8px;">${t.signInCode}</h1>
<p style="margin:0 0 24px;">${t.enterCode}</p>
<div style="${BOX}text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;">{{ code }}</div>
<p style="margin:0;${MUTED}font-size:13px;">${t.ignoreCode}</p>
`

  const ABANDONED_CART = `<h1 style="${H1}font-weight:800;margin:0 0 8px;">${t.leftBehind}</h1>
<p style="margin:0 0 24px;">${t.cartWaiting}</p>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 16px;">
  {% for line in checkout.line_items %}
  <tr>
    <td style="padding:10px 0;border-bottom:1px solid #cde9da;vertical-align:middle;">
      {% if line.image_url %}<img src="{{ line.image_url }}" alt="" width="56" height="56" style="border-radius:10px;object-fit:cover;vertical-align:middle;margin-${end}:12px;">{% endif %}
      ${rtl ? '<span dir="auto">' : ''}{{ line.title }}{% if line.variant_title %} <span style="${MUTED}">· {{ line.variant_title }}</span>{% endif %} × {{ line.quantity }}${rtl ? '</span>' : ''}
    </td>
    <td ${amount} style="padding:10px 0;border-bottom:1px solid #cde9da;vertical-align:middle;white-space:nowrap;">{{ line.line_price | money }}</td>
  </tr>
  {% endfor %}
</table>

<p style="margin:0 0 24px;"><a href="{{ checkout.url }}" style="${BUTTON}">${t.completeOrder}</a></p>

<p style="margin:0;${MUTED}font-size:12px;">
  ${t.whyThisEmail}
  <a href="{{ unsubscribe_url }}" style="${MUTED}">${t.unsubscribe}</a>
</p>
`

  return {
    order_confirmation: { subject: t.subjectConfirmed, body: ORDER_CONFIRMATION },
    shipping_confirmation: { subject: t.subjectShipped, body: SHIPPING_CONFIRMATION },
    order_cancelled: { subject: t.subjectCancelled, body: ORDER_CANCELLED },
    refund_confirmation: { subject: t.subjectRefund, body: REFUND_CONFIRMATION },
    staff_order: {
      subject: t.subjectStaff,
      body: STAFF_ORDER,
    },
    login_code: { subject: t.subjectCode, body: LOGIN_CODE },
    abandoned_cart: { subject: t.subjectCart, body: ABANDONED_CART },
    // Its "subject" is never sent: the layout only wraps the other notifications
    layout: { subject: '', body: LAYOUT },
  }
}

const BUILT = { en: build(EN, false), ur: build(UR, true) }
export type EmailLanguage = keyof typeof BUILT

/** The language we write to someone who shops in `code`: English unless we have the emails in theirs */
export const emailLanguage = (code: string | null | undefined): EmailLanguage =>
  code?.toLowerCase().split('-')[0] === 'ur' ? 'ur' : 'en'

export const defaultsIn = (language: EmailLanguage) => BUILT[language]
export const DEFAULTS = BUILT.en
