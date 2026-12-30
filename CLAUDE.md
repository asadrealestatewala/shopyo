# Shopyo: notes for Claude

Shopyo (shopyo.co) lets small sellers in Pakistan open an online shop. It is a rebranded fork of ShopNex (MIT); keep the
licence and the credit on the About page. This repo is **public**: never commit passwords, keys, `.env` files, server
addresses, personal emails or real customers' data.

## Working with the owner

- He is not a developer day to day. Explain in short, plain words, one step at a time, and say what he should do next.
- Never ask him to paste passwords or API keys in chat. Give him a command that asks for them on the server instead.
- Do the work, test it, then show the result. Ask first only when a choice costs money, can't be undone, or changes what
  sellers were promised.

## Going live

**Whatever reaches `main` goes live.** The server checks `main` every 5 minutes, rebuilds and restarts
(`deploy/shopyo/update.sh`), so allow about 10 minutes. A failed build leaves the running site alone.

- Work on a branch and open a pull request against **`asadrealestatewala/shopyo`**, never against ShopNex upstream. Merge
  only when he says so.
- After a merge, check https://shopyo.co, `/admin/login` and one shop.
- Database changes need a migration (`pnpm db:generate`) that is safe with sellers' data already in place.

## Where things are

| What | Where |
| --- | --- |
| Website pages, styles, demo | `deploy/shopyo/pages/`, `deploy/shopyo/site/`; design rules in `deploy/shopyo/DESIGN.md` |
| Page builder (runs at container start) | `deploy/shopyo/front-page.mjs`; a new page also needs its address in `deploy/shopyo/Caddyfile` |
| Seller admin and checkout | `apps/admin-ui/src` |
| Customers' shop and the eleven themes | `templates/storefront` |
| API, contact form | `modules/api/src` |
| Shops, addresses, Shopyo's own emails | `modules/tenancy/src` (`platform-mail-page.ts` is the branded email) |
| Order emails sent for shops | `modules/email/src/defaults.ts` |
| Server setup, email setup, backups | `deploy/shopyo/*.sh`, `deploy/shopyo/compose.yml` |

One server runs everything in Docker behind Caddy. Many shops share it (`TENANCY_MODE=multi`): every query about shop
data must be limited to its shop. Each shop is at `<name>.shopyo.co` or its own domain.

## Brand

- Emerald `#0b7f4f` leads, with Mint `#a8e6c5`, Leaf `#eefaf3` and Night `#06281a`. Marigold `#ffb81c` in small touches.
- **Growth is green `#15803d`, loss is red `#b3261e`.** No pink anywhere. Mix colours with `in oklab`, not `in oklch`,
  which turned light greens pink.
- Baloo 2 for headings, Figtree for text. The logo is a market stall that is also a speech bubble; the scalloped awning
  is the signature.
- English with a little Roman Urdu. Short and friendly.

## Decisions already made

- Sellers pick their shop address once, when naming the shop. It can't change later, because links are already shared.
- New shops ask customers for a phone number, so sellers can confirm cash on delivery orders.
- The WhatsApp button is off until the seller enters a number, because it becomes public. Order messages open WhatsApp
  already written; the seller presses send. Nothing is sent automatically.
- Social media icons are set once, under Settings, General (`shops.socialLinks`), and show in the footer of every theme. The storefront
  puts them in the theme settings `<network>_url`, so a new theme keeps those six ids and shows an icon only when its link isn't empty.
- Cash on delivery warnings (refused parcels, same order twice) read only that shop's own orders and never block an order:
  families share phones. Only "refused" and "couldn't be reached" count against a customer.
- Pay by transfer (JazzCash, Easypaisa, bank): the money goes to the seller's own account and the customer types the transaction ID. That is
  only a claim: nothing marks an order paid except the seller. An order keeps the account it was placed with, and one with a
  transaction ID is never cancelled automatically.
- A returned order can't be undone, stops counting as a sale, and is voided if unpaid. Sellers record each step by hand.
- The admin says "sent", not "fulfilled". The API keeps ShopNex's names.
- Only Shopyo's owner (super admin) pauses, closes, reopens or deletes a shop, on the Platform page. Paused: customers can't
  open it, the seller still works on their orders. Closed: the seller is locked out too, data is kept 30 days, and only then
  can it be deleted, by hand. No email is sent; the seller reads the message in the admin.
- The owner dashboard (Platform, super admin only) keeps sellers' sales apart from Shopyo's own income, per currency, and counts
  MRR and ARR only from payments the owner confirmed. What can't be measured says so, never a guess. `backup.sh` records the last backup.
- The paid plan is built and **switched off** (`modules/tenancy/src/plan.ts`, Platform, Income): 7 days free, then Rs 3,000 a month, one
  price for every shop. Only the owner switches it on, after the Pricing, Terms, Help and front pages say so. Until then sellers see no price.
  The seller sends the money to Shopyo's own account and types the transaction ID; only the owner's confirmation adds a month. A first claim
  keeps the shop open while it waits; after a refused one the next must be confirmed first. An unpaid shop (`shops.planEndedAt`) is hidden
  from customers, but the seller still works on its orders and nothing is deleted. Switching off opens every unpaid shop again.
- The setup steps on the seller's Home tick themselves off from the shop's own data. A new shop never starts with a payment
  method or delivery charge the seller didn't choose.
- Urdu is built in stages: the customers' shop, checkout and account pages have it, and most seller screens (`TRANSLATED`
  in `apps/admin-ui/src/routes/admin/route.tsx`). The shop designer, Apps, Automations, developer settings, Platform, WhatsApp messages and Shopyo's own account emails are English. A
  seller adds it under Settings, Languages, and customers switch with one tap. Themes and checkout read right to left, so use
  logical classes (`ms-`, `pe-`, `start-`, `text-end`), never left/right, and put every new customer text in all five languages.
- Order emails go out in the language the customer shopped in (`orders.languageCode`): English or Urdu, both in `modules/email/src/defaults.ts`. An
  email the shop edited goes to everyone as written. The new-order email to the seller is in the shop's language. An invoice opens in the
  order's language, with a button to switch.
- Seller screens: write `tr('Sent to {email}', { email })` from `@/lib/tr` and add the Urdu to `lib/locales/ur.json`; a test fails if it is
  missing. The person picks the language in the user menu or on the log in page, per device. Names saved to the database stay English.
  API errors stay English in the API; the admin shows Urdu from `lib/locales/ur-errors.json` (`lib/server-errors.ts`), so add new ones there.
- Checkout starts on the country of the shop's currency (PKR opens on Pakistan).
- Shopyo's emails carry its logo. Order emails put the shop's name first and end with "Shop made with Shopyo".
- The website shows no made-up reviews, seller counts or prices. It says Shopyo costs nothing today, takes no cut, and
  charges nobody who hasn't chosen a plan. What isn't ready is listed as "Not yet"; move it when it ships.
- Website pictures are real screens with a made-up shop. On phones show whole phone screens, never a cropped desktop one.

## Not built yet

Automatic JazzCash and Easypaisa (needs a merchant account), card payments, courier booking (TCS, Leopards), automatic WhatsApp or SMS updates, a Play Store app.

Known gaps: Import a store stops at 40 products; CSV import only reads Shopify, WooCommerce and Magento files; a seller asks
to close a shop through the contact page; the admin doesn't show where to point a custom domain; Terms and Privacy need a lawyer's review.

## Checking work

- `pnpm install`, then in the module you changed: `npx tsc` and `pnpm test`. The email tests are slow together; run the
  files one at a time if they seem stuck. Also run `pnpm modules:check` and `pnpm lint`.
- Look at anything visible at 360, 390, 768 and 1440 wide. Most sellers use phones: no sideways scrolling, buttons at
  least 44px tall, and it must read well with reduced motion.
- Check every claim on the website and in Help against the code before publishing it.
- Put screenshots of visible changes in the reply or the pull request, with made-up data only.
