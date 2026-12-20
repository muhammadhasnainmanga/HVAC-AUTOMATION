const menu = document.querySelector(".menubtn");
const nav = document.querySelector("#nav");
menu.hidden = false;
document.documentElement.classList.add("js");
function closeMenu() {
  menu.setAttribute("aria-expanded","false");
  nav.classList.remove("open");
  closeProducts();
}
const productMenu = document.querySelector(".nav-products");
const productToggle = document.querySelector(".products-toggle");
function closeProducts(){productMenu.classList.remove("is-open");productToggle.setAttribute("aria-expanded","false");}
productToggle.addEventListener("click", () => {const open=productMenu.classList.toggle("is-open");productToggle.setAttribute("aria-expanded",String(open));});
document.addEventListener("click", event => {if(!productMenu.contains(event.target)) closeProducts();});
menu.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menu.setAttribute("aria-expanded",String(open));
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && productMenu.classList.contains("is-open")) {closeProducts();productToggle.focus();return;}
  if (event.key === "Escape" && nav.classList.contains("open")) {
    closeMenu();
    menu.focus();
  }
});
matchMedia("(min-width: 901px)").addEventListener("change",closeMenu);


const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
if ("IntersectionObserver" in window && !reducedMotion.matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const element = entry.target;
      element.classList.add("visible");
      if (element.dataset.count) {
        const target = Number(element.dataset.count);
        const start = performance.now();
        const frame = now => {
          const progress = Math.min((now - start) / 1100, 1);
          element.textContent = String(Math.round(target * (1 - (1 - progress) ** 3)));
          if (progress < 1 && !reducedMotion.matches) requestAnimationFrame(frame);
          else element.textContent = String(target);
        };
        requestAnimationFrame(frame);
      }
      observer.unobserve(element);
    }
  }, {threshold:0.15});
  document.querySelectorAll(".client-card, .client-intro, .package, .story-collage, .story-copy, .trust-title, .servicecard, .plan, .clients > div, .directory > h3, .footer-panel, [data-count]").forEach(element => {
    if (element.matches(".client-card, .servicecard, .plan")) {
      const siblings = [...element.parentElement.children];
      element.style.setProperty("--reveal-delay", Math.min(siblings.indexOf(element) % 3, 2) * 65 + "ms");
    }
    element.classList.add("reveal-ready");
    observer.observe(element);
  });
}

reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) {
    document.querySelectorAll(".reveal-ready").forEach(element => element.classList.add("visible"));
  }
});
document.querySelectorAll("[data-offer]").forEach(link => link.addEventListener("click", () => {
  const offer = link.dataset.offer;
  if (typeof window.gtag === "function") window.gtag("event", "offer_click", {offer, page_path: location.pathname});
  else { window.dataLayer = window.dataLayer || []; window.dataLayer.push({event:"offer_click", offer, page_path:location.pathname}); }
}));
