import Lenis from '/vendor/lenis/lenis.mjs';

if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const headerOffset = () => -(document.querySelector('.header')?.getBoundingClientRect().bottom || 0) - 12;
  const lenis = new Lenis({
    duration: 0.4,
    smoothWheel: true,
    syncTouch: false,
    autoRaf: true,
    anchors: false
  });
  document.querySelectorAll('.wa-card,#nav,.admin-sidebar').forEach(node => node.setAttribute('data-lenis-prevent', ''));
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search || !url.hash) return;
    let target;
    try { target = document.getElementById(decodeURIComponent(url.hash.slice(1))); } catch { return; }
    if (!target) return;
    event.preventDefault();
    if (location.hash !== url.hash) history.pushState(null, '', url.hash);
    lenis.scrollTo(target, {offset: headerOffset()});
    if (target.hasAttribute('tabindex') || target.id === 'main') {
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({preventScroll:true});
    }
  });
}
