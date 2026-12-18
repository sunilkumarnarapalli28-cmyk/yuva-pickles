# YUVA Homemade Pickles: Handoff

Status: DRAFT. Review mode is on. Nothing here has been merged to `main`, and no real orders, payments, or notifications are enabled. Every integration ships switched off until Sunil supplies the account or credential it needs.

## 1. Read this first: gaps that block real orders

These are the honest open items. The code expects them, but they are not in the repository yet.

| Gap | Impact | What to do |
| --- | --- | --- |
| `scripts/india-orders.gs` (Google Apps Script) is now written but has not been deployed or run against the real Sheet. It was only tested against an in-memory mock of the Sheet services. | Until it is deployed, the Worker cannot write to or read from the Sheet, and the site correctly refuses to show "saved". | Deploy it (section 5.2), try one order on a test copy of the Sheet, then switch `NEXT_PUBLIC_ORDERS_ENABLED` on. |
| `docs/SETUP.md` is referenced by code comments (`worker/env.ts`, `config/shipping.ts`, `config/integrations.ts`, `lib/notifications.ts`) but did not exist. | Dead references only. | Section 5 of this file is the setup guide. Either rename this file or update those four comments. |
| No owner screen exists in `app/`. The Worker has owner-only routes under `/api/owner/*`, but nothing in `app/`, `components/`, `lib/`, or `config/` calls them. The comment in `worker/env.ts` mentions `/owner`. | Sunil cannot enter delivery charges, cargo charges, payment links, or arrival dates from the site. | Either build an `/owner` page against the routes in section 4, or have Sunil edit the Sheet directly (the Apps Script can trigger the Worker). |
| A private Delivery Update Google Form was not built. | The only delivery-update path is the (unbuilt) owner screen or a Sheet-triggered call. | Pick one: owner screen (recommended) or Form plus Apps Script. |
| Provider accounts, credentials, templates, UPI ID and QR, Google Forms, and final catalog are all supplied by Sunil. | See section 7. | Section 5 lists each one. |

## 2. Branch and repository state

- Repo: `https://github.com/sunilkumarnarapalli28-cmyk/yuva-pickels`
- Working branch: `v0/fix-404-page` (base `main`). Do not merge until Sunil reviews and a test order passes.
- `main` was not pushed to.
- Commits on the branch: `f8bf91f` Initial commit from v0 (the whole build) and `04fcd3d` Add branded 404 page and fix dev 404 crash.
- The Buy Now fix and `worker.ts` were already in the upload and were preserved. `worker.ts` is now a thin re-export of `worker/index.ts`.

## 3. Files changed and what each does

### Storefront (static export to `out`)

| File | What it does |
| --- | --- |
| `app/layout.tsx`, `app/page.tsx`, `app/globals.css` | Existing YUVA branding, animated welcome, food and ingredient section. Preserved. |
| `app/[category]/page.tsx`, `components/collection-view.tsx` | Veg Pickles, Non-Veg Pickles, Snacks, Sweets collections with the veg and non-veg filters. |
| `app/cart/page.tsx`, `components/cart-view.tsx`, `components/cart-provider.tsx` | Cart with editable per-item special instructions. Buy Now is kept separate (session storage) so it checks out only the selected product, size, and quantity and leaves the saved cart untouched. Add to Cart keeps normal cart behavior. |
| `components/product-dialog.tsx`, `size-picker.tsx`, `quantity-stepper.tsx`, `price-display.tsx` | Product options (250 g, 500 g, 1 kg), quantity as number of packs, original and discounted price shown together. |
| `app/checkout/page.tsx`, `components/checkout-view.tsx`, `components/checkout-provider.tsx` | Country selector. India selects domestic checkout, any other country selects international automatically. Changing country clears any earlier delivery quote and recalculates payment options. Guest checkout. Address and cart editable before submit. |
| `app/order/page.tsx`, `components/order-view.tsx`, `components/order-totals.tsx` | Order result. India: product subtotal, shipping, final total shown separately, "Delivery charge pending" when no rate, UPI QR and ID after the Sheet confirms the save, "I've Paid" handoff. International: subtotal, cargo explanation, Google Form handoff. WhatsApp-to-Sunil action for both. |
| `app/custom-request/page.tsx`, `components/custom-request-form.tsx` | Custom requirement capture, Custom Requests form submission, WhatsApp message to Sunil prefilled with order and requirements, with a note that the customer must still tap Send. |
| `app/login/page.tsx`, `app/signup/page.tsx`, `components/account-notice.tsx` | Login and signup stay disabled until `NEXT_PUBLIC_AUTH_PROVIDER` is set. Guest checkout is always available. |
| `app/draft-review/page.tsx`, `components/draft-banner.tsx`, `components/notification-preview.tsx` | Unindexed review page. Shows which integrations are on or off and draft message previews (order received, international quote, expected arrival). |
| `app/not-found.tsx` | Branded 404 page. |
| `next.config.mjs` | `output: 'export'` only for production builds. In development, export mode made unknown URLs under `[category]` crash with a 500 instead of rendering the 404. |
| `data/catalog.ts` | The single editable catalog and `discountRules` (`non-veg-pickles: 10`). Draft prices from the supplied price-list images. |
| `config/site.ts`, `config/nav.ts` | Site name, WhatsApp number, `draftMode`, navigation. |
| `config/integrations.ts` | Public, browser-side switches and form entry IDs. All off by default. Secrets never live here. |
| `config/sheets.ts` | Column layout and status lists for the Sheet tabs (India Orders, International Orders, Custom Requests), with Sunil-only columns marked. |
| `config/shipping.ts` | Packaging weight (150 g), volumetric divisor (5000), optional parcel boxes and manual slabs. Shared by storefront and Worker. |

### Shared logic (used by both storefront and Worker)

| File | What it does |
| --- | --- |
| `lib/pricing.ts` | Discount per category and per available size. Sold-out sizes get no discount. Delivery is never discounted. |
| `lib/order-pricing.ts` | Recomputes an order total from the catalog. The Worker uses this, so the browser's prices are never trusted. |
| `lib/validation.ts` | Server-and-client order validation (name, mobile, email, address, city, state, PIN). |
| `lib/shipping.ts` | Chargeable weight: product grams plus packaging, compared with dimensional weight. |
| `lib/countries.ts`, `lib/phone.ts` | Country list, India versus international, phone normalization for providers. |
| `lib/orders.ts` | Order reference creation. The reference is also the idempotency key. |
| `lib/submit.ts` | Browser submit flow. Marks an order saved only after the server confirms the Sheet write. |
| `lib/payment.ts` | UPI deep link and prefilled "I've Paid" form URL (reference and expected amount only, no UTR). |
| `lib/notifications.ts` | Message templates and draft previews. |

### Cloudflare Worker (`/api/*`)

| File | What it does |
| --- | --- |
| `wrangler.jsonc`, `worker.ts` | Assets from `./out`, `run_worker_first: ["/api/*"]`, 404 page handling. Worker entry. |
| `worker/index.ts` | Router. Static files go to the `ASSETS` binding. |
| `worker/env.ts` | Typed list of every Worker variable and secret. |
| `worker/http.ts` | Fetch with timeout, JSON helpers, SHA-256 for notification keys. |
| `worker/orders.ts` | `POST /api/orders` (validate, reprice, write Sheet, duplicate-safe) and `POST /api/shipping-rate`. |
| `worker/delivery.ts` | Delhivery One rate lookup with manual-slab fallback. See section 7: account access is unverified. (`config/shipping.ts` comments call this `worker/delhivery.ts`; the real file is `delivery.ts`.) |
| `worker/sheets.ts` | Calls the Apps Script web app with a shared secret. |
| `worker/notify.ts` | WhatsApp Cloud API and MSG91 SMS senders. A message is "sent" only when the provider accepts it. |
| `worker/dispatch.ts` | Claims a notification key in the Sheet before sending, so a repeated or retried save does not send twice. Records send status per channel. |
| `worker/owner.ts` | Owner-only routes (section 4). |

## 4. Worker API

| Route | Auth | Purpose |
| --- | --- | --- |
| `POST /api/orders` | none | Create or retry an India order. Same reference returns the existing row, never a second one. |
| `POST /api/shipping-rate` | none | Delhivery quote for a PIN and cart. Returns "pending" when unavailable. |
| `GET /api/owner/status` | owner token | Which integrations the Worker considers connected. |
| `GET /api/owner/orders` | owner token | Recent orders (limit 40). |
| `GET /api/owner/order?reference=` | owner token | One order plus its notification log. |
| `POST /api/owner/delivery-charge` | owner token | Sunil confirms an India delivery fee. |
| `POST /api/owner/international-quote` | owner token | Sunil enters cargo charge and payment link. Sets status to "Quote sent". |
| `POST /api/owner/delivery-update` | owner token | Sunil enters expected arrival. Triggers WhatsApp and SMS. |
| `POST /api/owner/retry` | owner token | Retry a failed channel. |

Owner routes are separate from customer login. Customer accounts do not grant owner access.

## 5. Setup, step by step

Do these in order. Use a test copy of the Sheet and test Forms first.

### 5.1 Google Sheet (private)
1. Keep `https://docs.google.com/spreadsheets/d/1vBthy_kuvkUq8Xob6PiXbBe0KdjO5A60zYCh-n2Z3qI` private. Share only with Sunil's Google account.
2. Keep the existing tabs and formulas: India Orders, International Orders, All Orders, Monthly Summary. Add a Custom Requests tab if missing. The Apps Script also needs a place to store notification claims and send status (a Notification Log tab is the simplest choice). Column order for the order tabs is in `config/sheets.ts`.
3. Leave Total columns as formulas (subtotal plus delivery or cargo). The Worker never writes them.
4. Verify All Orders and Monthly Summary key on order reference and count by order date, with collections by verified paid date. Payment reports, custom requests, and delivery updates must not be counted as extra sales.

### 5.2 Apps Script web app (`scripts/india-orders.gs`)
1. In the Sheet, open Extensions > Apps Script. Paste the whole of `scripts/india-orders.gs` over `Code.gs`.
2. Run `generateSecret` once and approve permissions. It stores the script property `SHEETS_WEBHOOK_SECRET` and prints the value in the execution log. Copy it. That is `SHEETS_WEBHOOK_SECRET` for the Worker.
3. Run `setupSheet` once. It creates the Notification Log tab and adds any missing Sunil-only columns (Delivery charge, Status, Expected arrival, Tracking link, Internal notes, and the international equivalents). It never adds a Total column. Keep Total as your own formula.
4. Deploy as Web app, execute as Sunil, access "Anyone". The secret is the protection.
5. Copy the deployment URL. That is `SHEETS_WEBHOOK_URL`. After later edits, use Manage deployments > Edit > New version so the URL does not change.

Notes on how the script behaves:
- Columns are found by header text in row 1, so they can be reordered. Form response headers on International Orders (Timestamp, WhatsApp number..., Reference, Cart summary, Product subtotal) are recognised.
- Order rows are looked up by reference, so repeated saves never create a second row. If the row above has a Total formula, it is copied down to the new row.
- `updateOrder` only writes Sunil-only columns and checks status values against the lists in `config/sheets.ts` (kept in sync inside the script).
- All customer text is stored as plain text, so something like `=HYPERLINK(...)` typed in a form cannot run as a formula.
- Not covered: the Payment Reported form does not change the Status column by itself. Sunil sets "Payment reported" and "Paid" in the Sheet.

### 5.3 Google Forms (three, all created under Sunil's account)
1. International Order form: fields name, WhatsApp number with country code, email, country, full delivery address, plus short-answer fields for reference, cart summary, subtotal. Link responses to the Sheet, then map the responses into International Orders by reference without duplicating rows.
2. Custom Request form: name, phone, email, location, request, order reference, order details, order amount. Responses go to Custom Requests.
3. Payment Reported form: reference and expected amount only. No UTR. A submission means "Payment reported". Only Sunil changes it to Paid.
4. For each form, use Get pre-filled link to read the `entry.NNNN` IDs. Put them in `config/integrations.ts` (the `entries` blocks) and set the form URLs in the variables below.

### 5.4 Cloudflare
1. Workers Builds: connect the GitHub repo, build command `pnpm build`, deploy command `npx wrangler deploy`.
2. Build variables (public, set in Workers Builds, baked into the static export):

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_ORDERS_ENABLED` | `true` only after the Apps Script works |
| `NEXT_PUBLIC_SHIPPING_ENABLED` | `true` only after Delhivery is verified |
| `NEXT_PUBLIC_NOTIFICATIONS_ENABLED` | `true` only after providers are connected (display label only) |
| `NEXT_PUBLIC_INTL_FORM_URL` | International form `/viewform` URL |
| `NEXT_PUBLIC_CUSTOM_FORM_URL` | Custom Request form `/formResponse` URL |
| `NEXT_PUBLIC_PAYMENT_FORM_URL` | Payment Reported form `/viewform` URL |
| `NEXT_PUBLIC_UPI_ID` | Sunil's verified UPI ID |
| `NEXT_PUBLIC_UPI_QR_PATH` | e.g. `/images/payment/upi-qr.png` |
| `NEXT_PUBLIC_AUTH_PROVIDER` | Leave empty until accounts are decided |

3. Worker secrets (never in the repo). Set with `npx wrangler secret put NAME` or Dashboard > Worker > Settings > Variables:

| Name | Where it comes from |
| --- | --- |
| `OWNER_TOKEN` | Generate a long random string. Sunil keeps it. |
| `SHEETS_WEBHOOK_URL` | Apps Script deployment URL |
| `SHEETS_WEBHOOK_SECRET` | Same value as the script property |
| `DELHIVERY_TOKEN` | Delhivery One API token (section 5.5) |
| `DELHIVERY_ORIGIN_PIN` | Sunil's pickup PIN code |
| `DELHIVERY_MODE` | `S` surface (default) or `E` express |
| `DELHIVERY_BASE_URL` | Optional staging override. Default `https://track.delhivery.com` |
| `WHATSAPP_TOKEN` | Meta permanent system-user token |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta WhatsApp Business phone number ID |
| `WHATSAPP_TEMPLATE_LANG` | e.g. `en` |
| `WHATSAPP_TEMPLATE_DELIVERY_CONFIRMED` | Approved template name |
| `WHATSAPP_TEMPLATE_INTERNATIONAL_QUOTE` | Approved template name |
| `WHATSAPP_TEMPLATE_EXPECTED_ARRIVAL` | Approved template name |
| `MSG91_AUTH_KEY` | MSG91 account auth key |
| `MSG91_TEMPLATE_DELIVERY_CONFIRMED` | MSG91 flow template ID |
| `MSG91_TEMPLATE_INTERNATIONAL_QUOTE` | MSG91 flow template ID |
| `MSG91_TEMPLATE_EXPECTED_ARRIVAL` | MSG91 flow template ID |

`SITE_URL` is a plain var in `wrangler.jsonc` (currently `https://yuva-pickels.yuvapickles.workers.dev`). Change it if the domain changes.

### 5.5 Delhivery
Sunil must confirm his Delhivery One account has API access and a token, and which pickup PIN to use. Until then leave `NEXT_PUBLIC_SHIPPING_ENABLED` off. Orders then show "Delivery charge pending" and Sunil confirms the fee before the customer pays. Optionally fill `parcelBoxes` and `manualSlabs` in `config/shipping.ts` with real box sizes and slabs.

### 5.6 UPI
Put the real QR image in `public/images/payment/` and set `NEXT_PUBLIC_UPI_ID` and `NEXT_PUBLIC_UPI_QR_PATH`. Until both exist, the site shows clearly marked placeholders and does not present a payable UPI ID. COD is not offered.

### 5.7 WhatsApp
1. Meta Business account, WhatsApp Business Platform, a verified phone number.
2. Create and get approved one template per event: delivery confirmed, international quote, expected arrival. Variables: order reference, order details, subtotal, shipping, total, link or tracking link, arrival date.
3. Create a system-user permanent token. Set the secrets above.

### 5.8 SMS (MSG91)
1. Create an MSG91 account and complete India DLT registration (sender ID, entity, templates).
2. Create one flow template per event and set the auth key and template IDs.

No paid plan has been started. WhatsApp conversations, MSG91 credits, and any Cloudflare plan upgrade need Sunil's approval.

## 6. Apps Script contract (what `worker/sheets.ts` and `worker/orders.ts` send)

Request: `POST`, `content-type: text/plain`, body JSON `{ secret, action, ...payload }`. Reject any request whose `secret` does not match. Respond with JSON `{ ok: true, data }` or `{ ok: false, error }`.

| `action` | Payload | Result |
| --- | --- | --- |
| `createIndiaOrder` | `order` object (reference, createdAt, and the fields in `worker/orders.ts` from line 86) | `{ duplicate, existing?: { deliveryCharge, total, status } }`. Must look up by Reference first and never add a second row. |
| `getOrder` | `reference` | `{ found, order? }` |
| `listOrders` | `limit` | `{ orders }` |
| `updateOrder` | `reference`, `fields` | `{ found, order? }`. Writes only Sunil-only columns. |
| `claimNotification` | `key`, `reference`, `event` | Atomically claims the key so a repeat returns "already claimed". |
| `recordNotification` | `key`, `whatsapp`, `sms` | Stores status and detail per channel. |
| `listNotifications` | `reference` | `{ rows }` |

There is no international order action: international orders go through the Google Form and are matched by reference in the Sheet. Read `worker/orders.ts`, `worker/owner.ts`, and `worker/dispatch.ts` for the exact payload fields before writing the script.

## 7. What was tested, and what still needs a real account

Verified in this session:
- `tsc --noEmit` passes with no errors.
- A static export exists in `out/` including `404.html` and the cart, checkout, custom-request, login, and draft-review pages.
- The branded 404 page was added and the development 500 on unknown category URLs was fixed (commit `04fcd3d`). Production builds still use `output: 'export'`.

Not re-run in this session, so verify before sign-off: Buy Now with an existing cart, non-veg 10% discount in cart and checkout, per-item note edits, India to international and back (quote cleared), missing-rate path, duplicate prevention, UPI visibility rules, international and custom form handoff, mobile and desktop layouts, and `pnpm build` followed by `npx wrangler dev` to confirm the static output deploys with the Worker.

Cannot be tested without real accounts or decisions:

| Flow | Needs |
| --- | --- |
| Real Sheet save and duplicate prevention end to end | Apps Script written and deployed (section 1) |
| Live Delhivery quote | Verified Delhivery One account, token, pickup PIN |
| UPI payment display | Sunil's real UPI ID and QR |
| International form prefill and response linking | Created Google Form and its entry IDs |
| Payment Reported and Custom Request forms | Created Google Forms and entry IDs |
| WhatsApp and SMS success and failure | Approved templates, Meta token, MSG91 DLT setup |
| Owner controls | An owner screen (section 1) and `OWNER_TOKEN` |
| Customer accounts | A decision on what accounts do and a provider |

Business decisions still open: final catalog and prices (draft prices come from the supplied images and the veg list was marked "suggested retail"), shipping box sizes and manual slabs, whether to build the owner screen or use Sheet-driven updates, and what customer accounts are for.

## 8. Files you will edit in VS Code

| Task | Path |
| --- | --- |
| Products, prices, sizes, descriptions, sold-out flags | `data/catalog.ts` |
| Discount percentage per category | `discountRules` in `data/catalog.ts` |
| Product photos | `public/images/products/` (referenced as `/images/products/<file>.jpg`) |
| Brand images | `public/images/brand/` |
| UPI QR image | `public/images/payment/upi-qr.png` (create this folder) |
| Google Form URLs and entry IDs | `config/integrations.ts` |
| UPI payee name | `config/integrations.ts` (`upi.payeeName`) |
| WhatsApp number, site name, `draftMode` | `config/site.ts` |
| Packaging weight, boxes, manual shipping slabs | `config/shipping.ts` |
| Public site URL | `wrangler.jsonc` (`SITE_URL`) |

To turn draft mode off and enable real orders: set `draftMode` to false in `config/site.ts`, set the public build variables, set the Worker secrets, run one test order through the whole flow, then merge.

## 9. Local commands

```bash
pnpm install
pnpm dev                       # development, no static export
pnpm build                     # production static export to ./out
npx wrangler dev               # serve ./out plus /api/* locally
npx wrangler secret put NAME   # set a Worker secret
npx wrangler deploy            # deploy (only after Sunil approves)
```
