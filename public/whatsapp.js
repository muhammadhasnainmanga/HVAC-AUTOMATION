const widget = document.querySelector(".wa-widget");
if (widget) {
  const number = "923202953225";
  const page = widget.dataset.page;
  const fab = widget.querySelector(".wa-fab");
  const card = widget.querySelector(".wa-card");
  const nudge = widget.querySelector(".wa-nudge");
  const closeNudge = widget.querySelector(".wa-nudge-close");
  const messages = {
    repair: "Assalamualaikum, mujhe apni facility mein HVAC repair/breakdown ke liye baat karni hai. Location: ___ Equipment: ___",
    amc: "Assalamualaikum, mujhe apni facility ke liye AMC proposal chahiye. Location: ___ Equipment/count: ___",
    parts: "Assalamualaikum, mujhe compressor / parts ki availability poochni hai. Equipment make/model: ___ Location: ___"
  };
  const intent = page === "products" ? "Compressor ya oil ki availability poochni hai?" : page === "services" ? "Chiller ya AMC ke baare mein baat karen?" : "Urgent Help?";
  nudge.querySelector("span").textContent = intent;
  const openCard = () => { card.hidden = false; nudge.hidden = true; };
  fab.addEventListener("click", openCard);
  card.querySelector(".wa-card-close").addEventListener("click", () => { card.hidden = true; });
  closeNudge.addEventListener("click", () => { nudge.hidden = true; sessionStorage.setItem("wa-nudge-dismissed", "1"); });
  nudge.addEventListener("click", event => { if (!event.target.closest("button")) openCard(); });
  widget.querySelectorAll("[data-wa]").forEach(link => link.addEventListener("click", () => {
    const source = location.pathname;
    if (typeof window.gtag === "function") window.gtag("event", "whatsapp_click", {page_path: source, lead_type: link.dataset.wa});
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({event: "whatsapp_click", page_path: source, lead_type: link.dataset.wa});
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(messages[link.dataset.wa])}`, "_blank", "noopener");
  }));
  if (!sessionStorage.getItem("wa-nudge-dismissed")) {
    setTimeout(() => { if (!card.hidden) return; nudge.hidden = false; }, 10000);
    addEventListener("scroll", () => { if (scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight) >= .4 && !sessionStorage.getItem("wa-nudge-dismissed")) nudge.hidden = false; }, {passive:true, once:true});
  } else nudge.hidden = true;
}
