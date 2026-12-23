# Build your own bed

One Shopify section. A shopper picks a bed size, sheets, pillowcases and an optional throw, sees them on the bed, and adds them to the cart. With a throw, the bundle is $10 cheaper.

## Files

| File | What it does |
|---|---|
| `sections/build-your-bed.liquid` | Markup, settings, and the variant and image data as JSON |
| `snippets/build-your-bed-row.liquid` | One row of color options (sheets, pillowcases or throw) |
| `snippets/build-your-bed-variants.liquid` | A product's variants as JSON, found by option name |
| `assets/build-your-bed.js` | Selection, prices, preview and add to cart |
| `assets/build-your-bed.css` | Styles, mobile first |
| `assets/sheet-*`, `cases-*`, `throw-*` | The eight preview layers, 616 × 616 |
| `assets/build-your-bed-header.css` | Simplifies the theme header on this page: brand name and cart only |
| `assets/*.woff2` | Cormorant Garamond, and the minus sign that Shopify's Assistant lacks. Google Fonts, SIL Open Font License, see `licenses/` |
| `templates/page.build-your-bed.json` | Page template that holds the section |

There is no build step and no dependency. It was built on Horizon 4.5.1.

## Setup

1. Copy `assets`, `sections`, `snippets` and `templates` into the theme.
2. Create the products. Option names and values must match exactly:

   | Product | Options | Prices |
   |---|---|---|
   | Sheet set | Size: Queen, King. Color: White, Cream, Grey | $49 / $59 |
   | Pillowcase pair | Size: Queen, King. Color: White, Cream, Grey | $15 / $20 |
   | Throw | Color: Oat, Cocoa | $30 |

3. Create a page that uses the `build-your-bed` template.
4. In the theme editor, choose the three products in the section settings. The template expects the handles `cgk-sheet-set`, `cgk-pillowcase-pair` and `cgk-throw`.
5. Create the discount below.

To run it locally: `shopify theme dev --store your-store.myshopify.com` from a theme that contains these files.

## Editing without code

In the theme editor, open the page and select the section. You can change the heading, the three products, the displayed savings amount, the message shown without a throw, the header brand name and the body font. Prices and product photos come from the products in Shopify admin.

The bed preview photos are theme files, because the layers must line up exactly. To change one, replace the file in `assets` with a 616 × 616 image of the same name.

## Discount

Shopify applies the saving. The section only displays it.

- Type: automatic, Buy X get Y
- Customer buys: 2 items from a collection holding only the sheet set and the pillowcase pair
- Customer gets: 1 throw, $10 off
- No limit per order, so two complete bundles save $20

The "Savings amount" setting must equal the amount in this discount.

**Known limit:** the discount counts items, not kinds of item. Two sheet sets and a throw also get $10 off, although there are no pillowcases. The builder never creates that cart, but a shopper can from the product pages. A Shopify discount function that counts complete bundles would close the gap.

## Header

The "Brand name" setting turns the theme's own header into the simple one in the design: the name in the center and the theme's cart button on the right. It also hides the announcement bar and the email signup. It is CSS only and applies only to the page with this section. Leave the setting empty to keep the theme's header. The selectors are written for Horizon.

## How it works

- One selection object drives everything. Variants, prices, images, caption and total are worked out from it on every change.
- Prices come from the Shopify variants, in cents.
- The bundle goes to the cart in one request, so Shopify adds every line or none.
- Success is shown only after Shopify confirms. Then the theme's own cart drawer opens. If the request fails, the choices stay and the shopper can try again.
