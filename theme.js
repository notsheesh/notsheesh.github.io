// Apply saved preferences before the page is painted.
(() => {
  const root = document.documentElement;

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
    theme.hidden = false;
  });
})();
