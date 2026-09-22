(() => {
  const incoming = new URLSearchParams(window.location.search);
  const defaults = {utm_source:'instagram',utm_medium:'dm',utm_campaign:'microbiota_reels',utm_content:'general'};
  document.querySelectorAll('a.buy').forEach(link => {
    const destination = new URL(link.href);
    for (const [key, fallback] of Object.entries(defaults)) {
      const value = incoming.get(key);
      destination.searchParams.set(key, value && /^[a-zA-Z0-9_.-]{1,100}$/.test(value) ? value : fallback);
    }
    link.href = destination.href;
  });
})();

// Offer ends at midnight after 28 September in Europe/Andorra (UTC+02:00).
(() => {
  const endsAt = Date.parse('2026-09-29T00:00:00+02:00');
  function renderOffer() {
    const active = Date.now() < endsAt;
    document.querySelectorAll('.offer-only').forEach(el => { el.hidden = !active; });
    document.querySelector('[data-price]').innerHTML = active ? '310,50<span> €</span>' : '345<span> €</span>';
    document.querySelector('[data-mobile-price]').textContent = active ? '310,50 €' : '345 €';
  }
  renderOffer();
  setInterval(renderOffer, 30000);
  document.addEventListener('visibilitychange', renderOffer);
  document.querySelector('#copy-coupon').addEventListener('click', async () => {
    const status = document.querySelector('#coupon-status');
    if (Date.now() >= endsAt) { renderOffer(); return; }
    try {
      await navigator.clipboard.writeText('seaotter2026');
      status.textContent = 'Código copiado';
    } catch { status.textContent = 'Código: seaotter2026'; }
  });
})();
