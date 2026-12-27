const menu = document.querySelector(".menubtn");
const nav = document.querySelector("#nav");
const navLinks = [...nav.querySelectorAll(':scope > a')];
const activeLink = nav.querySelector('[aria-current="page"]');
function positionNavLine(link = activeLink) {
  if (!link || !matchMedia('(min-width: 901px)').matches) {
    nav.classList.remove('has-nav-line');
    return;
  }
  const parent = nav.getBoundingClientRect();
  const rect = link.getBoundingClientRect();
  nav.style.setProperty('--nav-line-x', `${rect.left - parent.left}px`);
  nav.style.setProperty('--nav-line-width', `${rect.width}px`);
  nav.classList.add('has-nav-line');
}
navLinks.forEach(link => {
  link.addEventListener('pointerenter', () => positionNavLine(link));
  link.addEventListener('focus', () => positionNavLine(link));
});
nav.addEventListener('pointerleave', () => positionNavLine());
nav.addEventListener('focusout', event => { if (!nav.contains(event.relatedTarget)) positionNavLine(); });
addEventListener('resize', () => positionNavLine());
positionNavLine();
document.fonts?.ready.then(() => positionNavLine());
menu.hidden = false;
document.documentElement.classList.add("js");
function closeMenu() {
  menu.setAttribute("aria-expanded","false");
  nav.classList.remove("open");
}
menu.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menu.setAttribute("aria-expanded",String(open));
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && nav.classList.contains("open")) {
    closeMenu();
    menu.focus();
  }
});
matchMedia("(min-width: 901px)").addEventListener("change",closeMenu);


const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
// Lay out the disclosure once, then move the following rows on the compositor.
// Animating height on this page forced the entire document to reflow each frame.
document.querySelectorAll('.simplefaq .faqs').forEach(list => {
  if (!Element.prototype.animate) return;
  const rows = [...list.querySelectorAll(':scope > details')];
  const moving = new Map();
  let ghost = null;
  let ghostMotion = null;
  const timing = {duration: 210, easing: 'cubic-bezier(.22,.7,.25,1)'};
  function clearGhost() {
    ghostMotion?.cancel();
    ghostMotion = null;
    ghost?.remove();
    ghost = null;
  }
  rows.forEach(details => {
    const summary = details.querySelector(':scope > summary');
    const answer = details.querySelector(':scope > p');
    if (!summary || !answer) return;
    const panel = document.createElement('div');
    panel.className = 'faq-answer';
    answer.before(panel);
    panel.append(answer);
    details.classList.add('faq-motion');
    summary.addEventListener('click', event => {
      event.preventDefault();
      const before = rows.map(row => row.getBoundingClientRect());
      const panelRect = details.open ? panel.getBoundingClientRect() : null;
      const listRect = list.getBoundingClientRect();
      clearGhost();
      moving.forEach(motion => motion.cancel());
      moving.clear();
      const opening = !details.open;
      if (!opening && panelRect && !reducedMotion.matches) {
        ghost = panel.cloneNode(true);
        ghost.classList.add('faq-answer-ghost');
        ghost.setAttribute('aria-hidden', 'true');
        ghost.inert = true;
        Object.assign(ghost.style, {
          left: (panelRect.left - listRect.left) + 'px',
          top: (panelRect.top - listRect.top) + 'px',
          width: panelRect.width + 'px'
        });
        list.append(ghost);
      }
      details.open = opening;
      details.classList.toggle('faq-expanded', opening);
      if (reducedMotion.matches) return;
      const after = rows.map(row => row.getBoundingClientRect());
      rows.forEach((row, index) => {
        const delta = before[index].top - after[index].top;
        if (Math.abs(delta) < 0.5) return;
        const motion = row.animate(
          [{transform: 'translateY(' + delta + 'px)'}, {transform: 'translateY(0)'}], timing
        );
        moving.set(row, motion);
        motion.onfinish = () => { if (moving.get(row) === motion) moving.delete(row); };
      });
      if (opening) {
        panel.animate(
          [{opacity: 0, clipPath: 'inset(0 0 100% 0)'}, {opacity: 1, clipPath: 'inset(0 0 0 0)'}],
          {duration: 180, easing: 'ease-out'}
        );
      } else if (ghost) {
        const currentGhost = ghost;
        ghostMotion = ghost.animate(
          [{opacity: 1, clipPath: 'inset(0 0 0 0)'}, {opacity: 0, clipPath: 'inset(0 0 100% 0)'}],
          {duration: 140, easing: 'ease-out', fill: 'both'}
        );
        ghostMotion.onfinish = () => { if (ghost === currentGhost) clearGhost(); };
        setTimeout(() => { if (ghost === currentGhost) clearGhost(); }, 250);
      }
    });
  });
  reducedMotion.addEventListener('change', () => {
    if (!reducedMotion.matches) return;
    moving.forEach(motion => motion.cancel());
    moving.clear();
    clearGhost();
  });
});
if ("IntersectionObserver" in window) {
  const scenes = new IntersectionObserver(entries => {
    entries.forEach(entry => entry.target.classList.toggle("scene-visible", entry.isIntersecting));
  });
  document.querySelectorAll(".repair-scene").forEach(scene => scenes.observe(scene));
}
const inquiryForm = document.querySelector('.contactgrid form');
if (inquiryForm) {
  import('/assets/select-menu.js');
  const submit = inquiryForm.querySelector('button[type="submit"]');
  inquiryForm.addEventListener('submit', () => {
    if (submit) submit.setAttribute('aria-busy', 'true');
  });
  addEventListener('pageshow', () => submit?.removeAttribute('aria-busy'));
}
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

if (matchMedia("(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)").matches) {
  const light = document.createElement("div");
  light.className = "cursor-light";
  light.setAttribute("aria-hidden", "true");
  document.body.append(light);
  let frame = 0;
  document.addEventListener("pointermove", event => {
    if (event.target.closest(".simplefaq")) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      light.classList.remove("is-visible");
      return;
    }
    if (frame) return;
    frame = requestAnimationFrame(() => {
      light.style.transform = `translate3d(${event.clientX - 150}px,${event.clientY - 150}px,0)`;
      light.classList.toggle("is-hero", Boolean(event.target.closest(".businesshero,.inner-hero,.pagehead")));
      light.classList.add("is-visible");
      frame = 0;
    });
  }, {passive:true});
  document.addEventListener("pointerleave", () => light.classList.remove("is-visible"));
}
