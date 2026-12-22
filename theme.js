// Apply saved preferences before the page is painted.
(() => {
  const root = document.documentElement;
  const site = new URL('.', document.currentScript.src);

  function addNavigation(fontButton) {
    const home = new URL('index.html', site);
    const isHome = url => url.pathname === site.pathname || url.pathname === home.pathname;
    const parent = document.body.dataset.back;
    const fromNotes = parent && new URLSearchParams(location.search).get('from') === 'notes';
    const up = fromNotes ? new URL('commonplace.html#notes', site) : new URL(parent || home, site);
    const back = control('<<', 'Back');
    const forward = control('>>', 'Forward');

    function control(text, label) {
      const button = document.createElement('button');
      button.className = 'history-button';
      button.type = 'button';
      button.title = label;
      button.setAttribute('aria-label', label);
      button.textContent = text;
      fontButton.before(button);
      return button;
    }

    // Only step through this site's history. A direct visit can still go up a level.
    function update() {
      const nav = window.navigation;
      const entries = nav?.entries() || [];
      const index = nav?.currentEntry?.index ?? -1;
      const previous = entries[index - 1];
      const next = entries[index + 1];
      const isParent = entry => entry?.url && (isHome(up)
        ? isHome(new URL(entry.url))
        : new URL(entry.url).pathname === up.pathname);
      const above = [previous, next].find(isParent);
      // After following a parent link from a direct visit, the child is behind us.
      const below = [next, previous].find(entry => entry?.url &&
        entry.getState()?.parent === (isHome(location) ? site.pathname : location.pathname));
      back.disabled = isHome(location);
      forward.disabled = !below;
      back.onclick = () => {
        if (above) nav.traverseTo(above.key);
        else location.assign(up);
      };
      forward.onclick = () => nav.traverseTo(below.key);
    }
    if (window.navigation && !isHome(location)) {
      const path = isHome(up) ? site.pathname : up.pathname;
      window.navigation.updateCurrentEntry({ state: { parent: path } });
    }
    update();
    window.addEventListener('pageshow', update);
  }

  function preference(key, initial, alternate) {
    const apply = value => {
      root.dataset[key] = value === alternate ? alternate : initial;
    };
    try { apply(localStorage.getItem(key)); } catch (_) { apply(initial); }

    return (button, labels) => {
      const next = () => root.dataset[key] === initial ? alternate : initial;
      const update = () => {
        button.title = labels[next()];
        button.setAttribute('aria-label', button.title);
      };
      update();
      button.addEventListener('click', () => {
        apply(next());
        update();
        try { localStorage.setItem(key, root.dataset[key]); } catch (_) {}
      });
      window.addEventListener('storage', event => {
        if (event.key !== key && event.key !== null) return;
        apply(event.newValue);
        update();
      });
    };
  }

  const bindTheme = preference('theme', 'dark', 'light');
  const bindFont = preference('font', 'sans', 'serif');
  document.addEventListener('DOMContentLoaded', () => {
    const theme = document.querySelector('.theme-toggle');
    if (!theme) return;
    const font = document.createElement('button');
    font.type = 'button';
    font.className = 'font-toggle';
    font.textContent = 'Aa';
    bindFont(font, { sans: 'Switch to sans serif', serif: 'Switch to serif' });
    bindTheme(theme, { dark: 'Switch to dark mode', light: 'Switch to light mode' });
    theme.before(font);
    addNavigation(font);
    theme.hidden = false;
  });
})();
