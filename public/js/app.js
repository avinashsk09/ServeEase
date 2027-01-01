(function initServeEase() {
  'use strict';

  // Mobile sidebar drawer
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const menuBtn = document.getElementById('mobile-menu-btn');
  const setOpen = (open) => {
    if (!sidebar || !backdrop) return;
    sidebar.classList.toggle('open', open);
    backdrop.classList.toggle('open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  };
  if (menuBtn) menuBtn.addEventListener('click', () => setOpen(true));
  if (backdrop) backdrop.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });

  // Dismiss flash messages
  document.querySelectorAll('[data-dismiss-alert]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const alert = btn.closest('.alert');
      if (alert) alert.remove();
    });
  });

  // Print invoice button (CSP-safe replacement for inline onclick)
  const printBtn = document.getElementById('print-invoice-btn');
  if (printBtn) {
    printBtn.addEventListener('click', () => window.print());
  }

  // Confirmation prompt on destructive forms + double-submit protection
  document.querySelectorAll('form').forEach((form) => {
    form.addEventListener('submit', (e) => {
      const msg = form.getAttribute('data-confirm');
      if (msg && !window.confirm(msg)) {
        e.preventDefault();
        return;
      }

      // Mark form as cleanly submitting so unsaved-changes guard doesn't trigger
      form.dataset.submitting = 'true';

      // Prevent accidental double-submissions on mutating POST forms
      const method = (form.getAttribute('method') || 'GET').toUpperCase();
      if (method === 'POST' && !form.hasAttribute('data-allow-multi')) {
        const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');
        if (submitBtn && !submitBtn.disabled) {
          submitBtn.disabled = true;
          submitBtn.setAttribute('aria-busy', 'true');
          if (submitBtn.tagName === 'BUTTON' && !submitBtn.dataset.origText) {
            submitBtn.dataset.origText = submitBtn.textContent;
            submitBtn.textContent = 'Submitting...';
          }
          // Re-enable if navigation is prevented or takes unusually long
          setTimeout(() => {
            if (submitBtn.disabled) {
              submitBtn.disabled = false;
              submitBtn.removeAttribute('aria-busy');
              if (submitBtn.dataset.origText) submitBtn.textContent = submitBtn.dataset.origText;
            }
          }, 8000);
        }
      }
    });
  });

  // Unsaved Changes Guard on editable forms (profile, service create/edit, booking forms)
  const guardedForms = document.querySelectorAll(
    'form[action*="/profile"], form[action*="/provider/services"], form[data-guard-unsaved]'
  );
  guardedForms.forEach((form) => {
    let isDirty = false;
    form.addEventListener('input', () => {
      isDirty = true;
    });
    form.addEventListener('change', () => {
      isDirty = true;
    });
    window.addEventListener('beforeunload', (e) => {
      if (isDirty && form.dataset.submitting !== 'true') {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  });

  // Accessible disabled-state helper: ensure disabled buttons explain why via title/aria
  document.querySelectorAll('button[disabled]').forEach((btn) => {
    if (!btn.getAttribute('title') && !btn.getAttribute('aria-describedby')) {
      btn.setAttribute('title', 'This action is currently unavailable.');
    }
  });

  // AbortController-backed fetch helper to prevent stale responses overwriting UI
  const activeControllers = new Map();
  window.serveEaseFetch = async function serveEaseFetch(key, url, options = {}) {
    const prev = activeControllers.get(key);
    if (prev) prev.abort();
    const controller = new AbortController();
    activeControllers.set(key, controller);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      return response;
    } finally {
      if (activeControllers.get(key) === controller) {
        activeControllers.delete(key);
      }
    }
  };

  // Offline / Online connection status banner
  const banner = document.createElement('div');
  banner.id = 'connection-banner';
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-live', 'polite');
  banner.style.cssText =
    'position:fixed;bottom:16px;right:16px;z-index:9999;padding:0.55rem 0.9rem;border-radius:10px;font-size:0.85rem;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,0.16);display:none;';
  document.body.appendChild(banner);

  const updateOnlineState = () => {
    if (navigator.onLine) {
      banner.style.display = 'none';
    } else {
      banner.textContent = 'You are offline — cached pages remain available.';
      banner.style.background = '#991b1b';
      banner.style.color = '#ffffff';
      banner.style.display = 'block';
    }
  };
  window.addEventListener('online', updateOnlineState);
  window.addEventListener('offline', updateOnlineState);
  updateOnlineState();

  // Register Service Worker for static asset offline caching
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  // Live slot availability checker on service booking form (/services/:id)
  const bDate = document.getElementById('b-date');
  const bSlot = document.getElementById('b-slot');
  const slotHint = document.getElementById('slot-availability-hint');
  if (bDate && bSlot && bDate.dataset.providerId) {
    const refreshSlots = async () => {
      const date = bDate.value;
      if (!date) return;
      if (slotHint) slotHint.textContent = 'Checking slot availability...';
      try {
        const res = await window.serveEaseFetch(
          'slot-availability',
          `/bookings/availability?providerId=${encodeURIComponent(bDate.dataset.providerId)}&date=${encodeURIComponent(date)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        const statusMap = Object.fromEntries((data.slots || []).map((s) => [s.slot, s]));
        let freeCount = 0;
        Array.from(bSlot.options).forEach((opt) => {
          const info = statusMap[opt.value];
          if (info && !info.available) {
            opt.disabled = true;
            opt.textContent = `${opt.value} (${info.reason === 'held' ? 'Held' : 'Booked'})`;
          } else {
            opt.disabled = false;
            opt.textContent = opt.value;
            freeCount += 1;
          }
        });
        if (bSlot.selectedOptions[0] && bSlot.selectedOptions[0].disabled) {
          const firstFree = Array.from(bSlot.options).find((o) => !o.disabled);
          if (firstFree) bSlot.value = firstFree.value;
        }
        if (slotHint) {
          slotHint.textContent = freeCount > 0 ? `${freeCount} slot(s) available on ${date}.` : 'All slots booked for this date — please choose another day.';
        }
      } catch (err) {
        if (err && err.name !== 'AbortError' && slotHint) {
          slotHint.textContent = '';
        }
      }
    };
    bDate.addEventListener('change', refreshSlots);
    refreshSlots();
  }

  // Live service search & instant filtering on /services (debounced + AbortController)
  const filterForm = document.querySelector('form[action="/services"]');
  const serviceGrid = document.querySelector('.service-grid');
  if (filterForm && location.pathname === '/services') {
    let debounceTimer = null;
    const escHtml = (str) =>
      String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const formatINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

    const runLiveSearch = async () => {
      const fd = new FormData(filterForm);
      const params = new URLSearchParams();
      for (const [k, v] of fd.entries()) {
        if (String(v).trim()) params.set(k, String(v).trim());
      }
      const queryStr = params.toString();
      history.replaceState(null, '', queryStr ? `/services?${queryStr}` : '/services');

      const fetchParams = new URLSearchParams(params);
      fetchParams.set('format', 'json');

      try {
        const res = await window.serveEaseFetch('service-search', `/services?${fetchParams.toString()}`, {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const data = await res.json();
        const container = serviceGrid || document.querySelector('.empty-box');
        if (!container) return;

        if (!data.services || data.services.length === 0) {
          container.outerHTML = `<div class="card empty-box"><h3>No services found</h3><p>Try widening your search keyword, category, or max price filter.</p><a href="/services" class="btn btn-secondary">Clear Filters</a></div>`;
          return;
        }

        const cardsHtml = data.services
          .map(
            (svc) => `
          <article class="service-card">
            <div>
              <div class="service-meta-top">
                <span class="badge badge-cat">${escHtml(svc.categoryName)}</span>
                <span class="stars">${svc.ratingCount > 0 ? `★ ${Number(svc.ratingAvg).toFixed(1)} (${svc.ratingCount})` : 'New'}</span>
              </div>
              <a href="/services/${encodeURIComponent(svc.id)}" class="service-title">${escHtml(svc.title)}</a>
              <p class="service-desc">${escHtml(svc.description)}</p>
              <div class="service-provider">
                by <strong>${escHtml(svc.providerName)}</strong>${svc.serviceArea ? ` &middot; ${escHtml(svc.serviceArea)}` : ''}
              </div>
            </div>
            <div class="service-foot">
              <div>
                <span class="service-price tabular">${formatINR(svc.price)}</span>
                <span class="service-dur">~${Number(svc.durationMinutes || 60)} mins</span>
              </div>
              <a href="/services/${encodeURIComponent(svc.id)}" class="btn btn-primary btn-sm">View &amp; Book</a>
            </div>
          </article>`
          )
          .join('');
        container.outerHTML = `<div class="service-grid">${cardsHtml}</div>`;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    };

    filterForm.querySelectorAll('input, select').forEach((el) => {
      const evt = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(runLiveSearch, el.tagName === 'SELECT' ? 0 : 250);
      });
    });
  }
})();
