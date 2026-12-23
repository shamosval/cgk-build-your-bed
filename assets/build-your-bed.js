const ADD_LABEL = 'Add to cart';
const ADDING_LABEL = 'Adding…';

class BuildYourBed extends HTMLElement {
  #bundle;
  #selection = {};
  #layers = {};
  #adding = false;

  connectedCallback() {
    if (this.#bundle) return;

    this.#bundle = JSON.parse(this.querySelector('[data-bundle]').textContent);
    for (const image of this.querySelectorAll('[data-layer]')) {
      this.#layers[image.dataset.layer] = { image, src: image.src };
    }

    this.addEventListener('change', this.#onChange);
    this.#find('add').addEventListener('click', this.#onAdd);

    // Read the radios instead of assuming the defaults: the browser may have restored them.
    for (const input of this.querySelectorAll('input:checked')) {
      this.#selection[input.dataset.choice] = input.value;
    }
    this.#render();
    this.#preloadImages();
  }

  #find(name) {
    return this.querySelector(`[data-${name}]`);
  }

  #onChange = ({ target }) => {
    if (!target.dataset.choice) return;
    this.#selection[target.dataset.choice] = target.value;
    this.#render();
    this.#find('status').textContent = `Total ${this.#find('total').textContent}`;
  };

  /** Everything the page shows is worked out here from the current selection. */
  #derive() {
    const { variants, savings } = this.#bundle;
    const { size, sheets, cases, throw: throwColor } = this.#selection;

    // The throw has no size option, so its variants have a null size.
    const pick = (product, color) =>
      variants[product].find((variant) => variant.color === color && (variant.size ?? size) === size);

    const items = { sheets: pick('sheets', sheets), cases: pick('cases', cases) };
    if (throwColor) items.throw = pick('throw', throwColor);

    const subtotal = Object.values(items).reduce((sum, item) => sum + (item?.price ?? 0), 0);

    return {
      items,
      subtotal,
      total: throwColor ? subtotal - savings : subtotal,
      caption: [
        size,
        `${sheets} sheets`,
        `${cases} pillowcases`,
        throwColor ? `${throwColor} throw` : 'No throw',
      ].join('  ·  '),
      unavailable: Object.keys(items).filter((name) => !items[name]?.available),
    };
  }

  #render() {
    const { items, subtotal, total, caption, unavailable } = this.#derive();
    const hasThrow = Boolean(this.#selection.throw);

    for (const name of ['sheets', 'cases', 'throw']) {
      this.querySelector(`[data-price="${name}"]`).textContent = this.#money(items[name]?.price ?? 0);
      this.#showLayer(name, this.#bundle.images[name][this.#selection[name]]);
    }

    this.#find('caption').textContent = caption;
    this.#find('subtotal').textContent = this.#money(subtotal);
    this.#find('total').textContent = this.#money(total);
    this.#find('nudge').hidden = hasThrow;
    for (const row of this.querySelectorAll('[data-savings-row]')) row.hidden = !hasThrow;

    this.#showMessage(unavailable.length ? this.#unavailableText(unavailable) : '');
    this.#updateButton();
  }

  #unavailableText(names) {
    const { size, sheets, cases, throw: throwColor } = this.#selection;
    const labels = {
      sheets: `${size} ${sheets} sheets`,
      cases: `${size} ${cases} pillowcases`,
      throw: `${throwColor} throw`,
    };
    return `Not available right now: ${names.map((name) => labels[name]).join(', ')}. Please choose another option.`;
  }

  #showMessage(text) {
    const message = this.#find('message');
    message.textContent = text;
    message.hidden = !text;
  }

  /** aria-disabled keeps keyboard focus on the button. #onAdd ignores clicks while it is set. */
  #updateButton() {
    const button = this.#find('add');
    const disabled = this.#adding || this.#derive().unavailable.length > 0;
    button.setAttribute('aria-disabled', String(disabled));
    button.textContent = this.#adding ? ADDING_LABEL : ADD_LABEL;
  }

  /** Loads the new image first, then swaps it in. If the shopper has moved on by then, it is dropped. */
  async #showLayer(name, src) {
    const layer = this.#layers[name];
    if (layer.src === src) return;
    layer.src = src;

    if (!src) {
      layer.image.hidden = true;
      return;
    }

    const next = layer.image.cloneNode();
    next.src = src;
    next.hidden = false;
    await next.decode().catch(() => {});
    if (layer.src !== src) return;

    layer.image.replaceWith(next);
    layer.image = next;
  }

  #preloadImages() {
    const load = () => {
      for (const colors of Object.values(this.#bundle.images)) {
        for (const src of Object.values(colors)) new Image().src = src;
      }
    };
    if (document.readyState === 'complete') load();
    else window.addEventListener('load', load, { once: true });
  }

  #onAdd = async () => {
    const { items, unavailable } = this.#derive();
    if (this.#adding || unavailable.length) return;

    this.#adding = true;
    this.#showMessage('');
    this.#updateButton();
    this.#find('status').textContent = 'Adding your bundle to the cart';

    try {
      const lines = Object.values(items).map(({ id }) => ({ id, quantity: 1 }));
      const added = await this.#addToCart(lines);
      this.#find('status').textContent = 'Bundle added to cart';
      await this.#showCart(lines, added.sections);
    } catch (error) {
      const text = `${error.reason ?? 'We couldn’t reach the cart.'} Your choices are saved. Please try again.`;
      this.#showMessage(text);
      this.#find('status').textContent = text;
    } finally {
      this.#adding = false;
      this.#updateButton();
    }
  };

  /** One request for the whole bundle, so Shopify adds every line or none of them. */
  async #addToCart(items) {
    // Ask for the theme's cart sections in the same response, so the cart can update in place.
    const sections = [...document.querySelectorAll('cart-items-component[data-section-id]')].map(
      (cart) => cart.dataset.sectionId
    );

    const response = await fetch(this.#bundle.cartAddUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ items, sections }),
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = new Error('Add to cart failed');
      error.reason = result.description ?? 'We couldn’t add your bundle.';
      throw error;
    }
    return result;
  }

  /**
   * Hands over to the theme's own cart: Shopify's standard cart event refreshes the drawer and header count,
   * then the theme opens its cart. A theme without them gets the cart page.
   * The event is sent only after Shopify has confirmed the add, because Horizon opens the drawer on it.
   */
  async #showCart(lines, sections) {
    try {
      const [{ CartLinesUpdateEvent }, cart] = await Promise.all([
        import('@shopify/events'),
        fetch(`${this.#bundle.cartUrl}.js`).then((response) => response.json()),
      ]);

      this.dispatchEvent(
        new CartLinesUpdateEvent({
          action: 'add',
          context: 'product',
          lines: lines.map(({ id, quantity }) => ({ merchandiseId: id, quantity })),
          promise: Promise.resolve({
            cart: CartLinesUpdateEvent.createCartFromAjaxResponse(cart),
            detail: { sections, itemCount: cart.item_count },
          }),
        })
      );
      await window.Shopify.actions.openCart();
    } catch {
      window.location.assign(this.#bundle.cartUrl);
    }
  }

  /** Formats cents with the shop's money format, e.g. "${{amount}}". */
  #money(cents) {
    const styles = {
      amount: [2, ',', '.'],
      amount_no_decimals: [0, ',', '.'],
      amount_with_comma_separator: [2, '.', ','],
      amount_no_decimals_with_comma_separator: [0, '.', ','],
      amount_with_apostrophe_separator: [2, '’', '.'],
      amount_no_decimals_with_space_separator: [0, ' ', ','],
      amount_with_space_separator: [2, ' ', ','],
      amount_with_period_and_space_separator: [2, ' ', '.'],
    };
    return this.#bundle.moneyFormat.replace(/\{\{\s*(\w+)\s*\}\}/, (_, style) => {
      const [decimals, thousands, point] = styles[style] ?? styles.amount;
      const [whole, fraction] = (cents / 100).toFixed(decimals).split('.');
      const grouped = whole.replace(/\B(?=(\d{3})+$)/g, thousands);
      return fraction ? grouped + point + fraction : grouped;
    });
  }
}

if (!customElements.get('build-your-bed')) {
  customElements.define('build-your-bed', BuildYourBed);
}
