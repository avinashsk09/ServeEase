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
})();
