/**
 * Hash Resturent - storefront interactions
 * Handles: nav, reveal, products (MongoDB API), cart, receipt, toast, mascot.
 */
(() => {
  const STORAGE_KEY = 'hash_resturent_products';
  const API_BASE = '/api';

  const defaultProducts = [
    { id: 'd1', name: 'Chicken Biryani', category: 'desi', price: 350, image: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80', desc: 'Aromatic basmati rice cooked with tender chicken and traditional spices.' },
    { id: 'd2', name: 'Chicken Karahi (Half)', category: 'desi', price: 950, image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80', desc: 'Fresh tomato-based karahi with ginger, green chilies, and rich desi spices.' },
    { id: 'd3', name: 'Chicken Seekh Kabab', category: 'desi', price: 480, image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=800&q=80', desc: 'Juicy, spiced minced chicken kababs grilled to perfection (4 pcs).' },
    { id: 'd4', name: 'Chicken Shawarma', category: 'desi', price: 320, image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?auto=format&fit=crop&w=800&q=80', desc: 'Tender marinated chicken wrapped with fresh veggies and creamy sauce.' },
    { id: 'd5', name: 'Chicken Tikka (Leg)', category: 'desi', price: 450, image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=800&q=80', desc: 'Smoky, spicy chicken tikka leg piece served with chutney and salad.' },
    { id: 'f1', name: 'Zinger Burger', category: 'fast', price: 450, image: 'https://images.unsplash.com/photo-1615297928064-24977384d0da?auto=format&fit=crop&w=800&q=80', desc: 'Crispy fried chicken fillet with mayo, lettuce, and a soft sesame bun.' },
    { id: 'f2', name: 'Beef Burger', category: 'fast', price: 550, image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80', desc: 'Juicy beef patty with cheese, fresh lettuce, tomato, and house sauce.' },
    { id: 'f3', name: 'Chicken Cheese Pizza', category: 'fast', price: 999, image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=800&q=80', desc: 'Loaded with chicken, melted cheese, and a flavorful pizza sauce (small).' },
    { id: 'f4', name: 'Club Sandwich', category: 'fast', price: 650, image: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=800&q=80', desc: 'Triple-layer sandwich with chicken, egg, lettuce, and fries on the side.' },
    { id: 'f5', name: 'Crispy Fries', category: 'fast', price: 250, image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=800&q=80', desc: 'Golden, crispy fries seasoned with salt and served hot.' }
  ];

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const money = (n) => 'Rs. ' + Number(n).toLocaleString('en-PK');

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeProduct(p, index) {
    const category = p && p.category === 'fast' ? 'fast' : 'desi';
    const price = Number(p && p.price);
    return {
      id: String((p && p.id) || ('p' + (index + 1))),
      name: String((p && p.name) || 'Untitled Product').trim(),
      category,
      price: Number.isFinite(price) && price >= 0 ? Math.round(price) : 0,
      image: String((p && p.image) || '').trim(),
      desc: String((p && p.desc) || '').trim()
    };
  }

  function loadProducts() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        cacheProducts(defaultProducts);
        return defaultProducts.map(normalizeProduct);
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Invalid data');
      return parsed.map(normalizeProduct);
    } catch (e) {
      return defaultProducts.map(normalizeProduct);
    }
  }

  function cacheProducts(products) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
    } catch (e) {
      /* ignore storage issues */
    }
  }

  async function fetchProductsFromApi() {
    const res = await fetch(API_BASE + '/products', { cache: 'no-store' });
    if (!res.ok) throw new Error('Products API unavailable');
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error('Invalid products response');
    const normalized = data.map(normalizeProduct);
    cacheProducts(normalized);
    return normalized;
  }

  function placeholderImage(name) {
    const label = encodeURIComponent((name || 'Food').slice(0, 24));
    return `https://placehold.co/800x600/F3F1ED/111111?text=${label}`;
  }

  /* ----------------------------
     Scroll-controlled cinematic hero
     Uses an in-memory Blob URL + background sequential frame cache
     rendered to <canvas> for butter-smooth 60/120fps scrubbing.
  ---------------------------- */
  const HERO_CINEMA_CONFIG = {
    damping: 9,         // higher = snappier, lower = more inertial
    seekEpsilon: 0.008, // fallback video seek threshold before canvas is ready
    maxFrames: 120,     // cap cached ImageBitmaps to keep RAM light
    maxCanvasWidth: 1280,
    chapters: [
      { start: 0.00, end: 0.34, label: '01 / CRAFT' },
      { start: 0.34, end: 0.70, label: '02 / LAYERS' },
      { start: 0.70, end: 1.01, label: '03 / SERVED' }
    ]
  };

  function initHeroCinema() {
    const hero = $('#hero');
    const video = $('#hero-cinema-video');
    const canvas = $('#hero-cinema-canvas');
    if (!hero || !video) return;

    const ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
    const chapterLabel = $('#cinema-chapter-label');
    const meterFill = $('#cinema-meter-fill');
    const meterPct = $('#cinema-meter-pct');
    const scrollCue = $('#cinema-scroll-cue');
    const copyBlocks = $$('.cinema-copy', hero);
    const pipEls = $$('.cinema-pip', hero);
    const heroAskAiBtn = $('#hero-ask-ai');
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const originalSrc = video.getAttribute('src') || 'assets/videos/burger-explode.mp4';

    if (heroAskAiBtn) {
      heroAskAiBtn.addEventListener('click', () => {
        const mascotBtn = $('#mascot');
        if (mascotBtn) mascotBtn.click();
      });
    }

    video.pause();
    video.muted = true;
    video.playsInline = true;

    if (reducedMotion) return;

    let targetProgress = 0;
    let smoothProgress = 0;
    let lastChapterIdx = -1;
    let lastFrameTime = 0;
    let lastPctText = '';
    let rafId = null;
    let queuedTime = null;
    let isSeeking = false;

    // In-memory canvas frame cache (populated sequentially in background)
    const frames = [];
    let canvasReady = false;
    let lastDrawnFrameIdx = -1;
    let bitmapW = 1280;
    let bitmapH = 720;

    function computeProgress() {
      const scrollable = Math.max(1, hero.offsetHeight - window.innerHeight);
      const rect = hero.getBoundingClientRect();
      return Math.min(1, Math.max(0, -rect.top / scrollable));
    }

    function sizeCanvas() {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        lastDrawnFrameIdx = -1;
      }
    }

    function drawFrameAt(p) {
      if (!canvasReady || !ctx || !canvas || !frames.length) return false;
      const idx = Math.min(frames.length - 1, Math.max(0, Math.round(p * (frames.length - 1))));
      if (idx === lastDrawnFrameIdx) return true;
      const bmp = frames[idx];
      if (!bmp) return false;

      sizeCanvas();
      const cw = canvas.width;
      const ch = canvas.height;
      const bw = bmp.width || bitmapW;
      const bh = bmp.height || bitmapH;

      // object-fit: cover math
      const scale = Math.max(cw / bw, ch / bh);
      const dw = bw * scale;
      const dh = bh * scale;
      const dx = (cw - dw) * 0.5;
      const dy = (ch - dh) * 0.5;

      ctx.drawImage(bmp, dx, dy, dw, dh);
      lastDrawnFrameIdx = idx;
      return true;
    }

    function applySeek(timeSec) {
      if (canvasReady) return;
      if (video.readyState < 1 || !Number.isFinite(video.duration) || video.duration <= 0) return;
      const clamped = Math.min(Math.max(0, video.duration - 0.04), Math.max(0, timeSec));
      if (Math.abs(video.currentTime - clamped) <= HERO_CINEMA_CONFIG.seekEpsilon) return;

      if (isSeeking || video.seeking) {
        queuedTime = clamped;
        return;
      }

      isSeeking = true;
      queuedTime = null;
      try {
        video.currentTime = clamped;
      } catch (_err) {
        isSeeking = false;
      }
    }

    video.addEventListener('seeked', () => {
      isSeeking = false;
      if (!canvasReady && queuedTime !== null) {
        const next = queuedTime;
        queuedTime = null;
        applySeek(next);
      }
    });

    function updateUI(p) {
      if (meterFill) meterFill.style.transform = 'scaleY(' + p.toFixed(4) + ')';
      const pctText = String(Math.round(p * 100)).padStart(2, '0') + '%';
      if (meterPct && pctText !== lastPctText) {
        lastPctText = pctText;
        meterPct.textContent = pctText;
      }
      if (scrollCue) scrollCue.classList.toggle('hidden', p > 0.03);

      const idx = HERO_CINEMA_CONFIG.chapters.findIndex((c) => p >= c.start && p < c.end);
      const chapterIdx = idx === -1 ? HERO_CINEMA_CONFIG.chapters.length - 1 : idx;
      if (chapterIdx !== lastChapterIdx) {
        lastChapterIdx = chapterIdx;
        if (chapterLabel) chapterLabel.textContent = HERO_CINEMA_CONFIG.chapters[chapterIdx].label;
        copyBlocks.forEach((el) => {
          el.classList.toggle('active', Number(el.dataset.chapter) === chapterIdx);
        });
        pipEls.forEach((el) => {
          el.classList.toggle('active', Number(el.dataset.pip) === chapterIdx);
        });
      }
    }

    function tick(now) {
      const dt = lastFrameTime ? Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000)) : 1 / 60;
      lastFrameTime = now;

      const alpha = 1 - Math.exp(-HERO_CINEMA_CONFIG.damping * dt);
      const diff = targetProgress - smoothProgress;

      if (Math.abs(diff) < 0.0003) {
        smoothProgress = targetProgress;
      } else {
        smoothProgress += diff * alpha;
      }

      if (canvasReady) {
        drawFrameAt(smoothProgress);
      } else if (Number.isFinite(video.duration) && video.duration > 0) {
        applySeek(smoothProgress * Math.max(0, video.duration - 0.04));
      }

      updateUI(smoothProgress);

      if (Math.abs(targetProgress - smoothProgress) >= 0.0003 || (!canvasReady && queuedTime !== null)) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
        lastFrameTime = 0;
      }
    }

    function onScroll() {
      targetProgress = computeProgress();
      if (!rafId) {
        lastFrameTime = 0;
        rafId = requestAnimationFrame(tick);
      }
    }

    async function buildFrameCache(blobUrl) {
      if (!canvas || !ctx || typeof window.createImageBitmap !== 'function') return;

      const helper = document.createElement('video');
      helper.src = blobUrl;
      helper.muted = true;
      helper.playsInline = true;
      helper.preload = 'auto';

      await new Promise((resolve, reject) => {
        helper.addEventListener('loadeddata', resolve, { once: true });
        helper.addEventListener('error', reject, { once: true });
      });

      const dur = helper.duration;
      if (!Number.isFinite(dur) || dur <= 0) return;

      const vw = helper.videoWidth || 1280;
      const vh = helper.videoHeight || 720;
      const scale = Math.min(1, HERO_CINEMA_CONFIG.maxCanvasWidth / vw);
      bitmapW = Math.round(vw * scale);
      bitmapH = Math.round(vh * scale);

      const scratch = document.createElement('canvas');
      scratch.width = bitmapW;
      scratch.height = bitmapH;
      const sctx = scratch.getContext('2d', { alpha: false });
      if (!sctx) return;

      const captureInterval = dur / HERO_CINEMA_CONFIG.maxFrames;
      let lastCaptureTime = -1;
      let capturing = true;

      const captureOne = async () => {
        if (!capturing) return;
        const t = helper.currentTime;
        if (frames.length < HERO_CINEMA_CONFIG.maxFrames && (t - lastCaptureTime >= captureInterval || frames.length === 0)) {
          lastCaptureTime = t;
          try {
            sctx.drawImage(helper, 0, 0, bitmapW, bitmapH);
            const bmp = await window.createImageBitmap(scratch);
            frames.push(bmp);
          } catch (_err) {
            /* skip single frame error */
          }
        }
      };

      const useRVFC = typeof helper.requestVideoFrameCallback === 'function';
      if (useRVFC) {
        const onFrame = () => {
          if (!capturing) return;
          captureOne();
          if (!helper.ended) helper.requestVideoFrameCallback(onFrame);
        };
        helper.requestVideoFrameCallback(onFrame);
      }

      const fallbackTimer = useRVFC ? null : setInterval(captureOne, 40);

      helper.playbackRate = 3;
      try {
        await helper.play();
      } catch (_err) {
        if (fallbackTimer) clearInterval(fallbackTimer);
        return;
      }

      await new Promise((resolve) => {
        helper.addEventListener('ended', resolve, { once: true });
        helper.addEventListener('error', resolve, { once: true });
      });

      capturing = false;
      if (fallbackTimer) clearInterval(fallbackTimer);
      await captureOne();

      helper.pause();
      helper.removeAttribute('src');
      helper.load();

      if (frames.length >= 12) {
        canvasReady = true;
        sizeCanvas();
        lastDrawnFrameIdx = -1;
        drawFrameAt(smoothProgress);
        canvas.classList.add('ready');
        video.classList.add('hidden');
      }
    }

    // Preload MP4 as in-memory Blob URL for zero network stalls, then cache frames
    fetch(originalSrc)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob) return;
        const blobUrl = URL.createObjectURL(blob);
        video.src = blobUrl;
        video.load();
        buildFrameCache(blobUrl).catch(() => { /* keep Blob-backed video scrubbing */ });
      })
      .catch(() => { /* keep default video element scrubbing */ });

    video.addEventListener('loadedmetadata', () => {
      targetProgress = computeProgress();
      smoothProgress = targetProgress;
      if (!canvasReady) {
        applySeek(smoothProgress * Math.max(0, video.duration - 0.04));
      }
      updateUI(smoothProgress);
    });

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', () => {
      if (canvasReady) {
        sizeCanvas();
        lastDrawnFrameIdx = -1;
        drawFrameAt(smoothProgress);
      }
      onScroll();
    }, { passive: true });
    onScroll();
  }

  initHeroCinema();

  /* ----------------------------
     Header / Nav
  ---------------------------- */
  const header = $('#site-header');
  const menuToggle = $('#menu-toggle');
  const mainNav = $('#main-nav');

  function setHeaderState() {
    if (!header) return;
    header.classList.toggle('scrolled', window.scrollY > 10);
  }
  window.addEventListener('scroll', setHeaderState, { passive: true });
  setHeaderState();

  if (menuToggle && mainNav) {
    menuToggle.addEventListener('click', () => {
      const isOpen = menuToggle.classList.toggle('active');
      mainNav.classList.toggle('open', isOpen);
      menuToggle.setAttribute('aria-expanded', String(isOpen));
      menuToggle.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
      header && header.classList.toggle('menu-open', isOpen);
      document.body.classList.toggle('nav-open', isOpen);
    });

    $$('#main-nav a').forEach((a) => {
      a.addEventListener('click', () => {
        menuToggle.classList.remove('active');
        mainNav.classList.remove('open');
        menuToggle.setAttribute('aria-expanded', 'false');
        menuToggle.setAttribute('aria-label', 'Open menu');
        header && header.classList.remove('menu-open');
        document.body.classList.remove('nav-open');
      });
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 980) {
        menuToggle.classList.remove('active');
        mainNav.classList.remove('open');
        menuToggle.setAttribute('aria-expanded', 'false');
        header && header.classList.remove('menu-open');
        document.body.classList.remove('nav-open');
      }
    });
  }

  /* ----------------------------
     Scroll reveal
  ---------------------------- */
  const revealEls = $$('.reveal');
  if ('IntersectionObserver' in window && revealEls.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('visible'));
  }

  /* ----------------------------
     Products / Menu
  ---------------------------- */
  const productGrid = $('#product-grid');
  const menuStatus = $('#menu-status');
  let activeFilter = 'all';

  function setMenuStatus(message, isError) {
    if (!menuStatus) return;
    menuStatus.textContent = message || '';
    menuStatus.classList.toggle('error', Boolean(isError));
  }

  function getFilterFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const f = params.get('filter');
    return (f === 'desi' || f === 'fast') ? f : 'all';
  }

  function showLoadingSkeleton() {
    if (!productGrid) return;
    productGrid.setAttribute('aria-busy', 'true');
    productGrid.innerHTML = Array.from({ length: 4 }, () => `
      <div class="product-card is-skeleton" aria-hidden="true">
        <div class="skeleton-media"></div>
        <div class="product-body">
          <div class="skeleton-line medium"></div>
          <div class="skeleton-line"></div>
          <div class="skeleton-line short"></div>
          <div class="skeleton-line button"></div>
        </div>
      </div>`).join('');
  }

  function renderProducts(productList) {
    if (!productGrid) return;
    productGrid.setAttribute('aria-busy', 'false');
    const products = Array.isArray(productList) ? productList.map(normalizeProduct) : loadProducts();

    if (!products.length) {
      setMenuStatus('');
      productGrid.innerHTML = `
        <div class="menu-empty">
          <p><strong>No menu items yet.</strong></p>
          <p>Please check back shortly.</p>
        </div>`;
      return;
    }

    productGrid.innerHTML = products.map((p) => {
      const badgeClass = p.category === 'fast' ? 'product-badge badge-fast' : 'product-badge';
      const badgeLabel = p.category === 'fast' ? 'Fast food' : 'Desi';
      const img = p.image || placeholderImage(p.name);
      const hidden = (activeFilter !== 'all' && p.category !== activeFilter) ? ' is-hidden' : '';
      return `
        <article class="product-card${hidden}" data-category="${escapeHtml(p.category)}" data-id="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name)}" data-price="${Number(p.price)}">
          <div class="product-media">
            <img src="${escapeHtml(img)}" alt="${escapeHtml(p.name)}" width="800" height="600" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${escapeHtml(placeholderImage(p.name))}';" />
            <span class="${badgeClass}">${badgeLabel}</span>
          </div>
          <div class="product-body">
            <div class="product-top">
              <h3 class="product-name">${escapeHtml(p.name)}</h3>
              <span class="product-price">${money(p.price)}</span>
            </div>
            <p class="product-desc">${escapeHtml(p.desc || 'Freshly made and full of flavor.')}</p>
            <button class="btn-add add-to-cart" type="button">
              <span class="btn-add-text">Add to cart</span>
            </button>
          </div>
        </article>`;
    }).join('');
  }

  const filterButtons = $$('.filter-btn[data-filter]');
  function applyFilter(filter) {
    activeFilter = filter;
    filterButtons.forEach((btn) => {
      const isActive = btn.dataset.filter === filter;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
    const cards = $$('.product-card[data-category]');
    let visible = 0;
    cards.forEach((card) => {
      const match = filter === 'all' || card.dataset.category === filter;
      card.classList.toggle('is-hidden', !match);
      if (match) visible += 1;
    });
    if (!cards.length) {
      setMenuStatus('');
    } else if (visible === 0) {
      setMenuStatus(`No ${filter === 'fast' ? 'fast food' : 'desi'} items on the menu right now. Try another category.`);
    } else {
      setMenuStatus('');
    }
  }

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => applyFilter(btn.dataset.filter || 'all'));
  });

  let apiRefreshInFlight = null;
  let lastRefreshAt = 0;

  async function refreshProductsFromApi(showLoading) {
    if (!productGrid) return;
    if (apiRefreshInFlight) return apiRefreshInFlight;
    if (showLoading) {
      showLoadingSkeleton();
      setMenuStatus('Loading the menu...');
    }

    apiRefreshInFlight = (async () => {
      try {
        const products = await fetchProductsFromApi();
        renderProducts(products);
        setMenuStatus('');
      } catch (e) {
        // Static/offline fallback: use the locally cached menu.
        renderProducts();
        setMenuStatus('Showing the saved menu. Live updates are unavailable right now.');
      }
      applyFilter(activeFilter);
    })();

    try {
      await apiRefreshInFlight;
    } finally {
      apiRefreshInFlight = null;
      lastRefreshAt = Date.now();
    }
  }

  applyFilter(getFilterFromUrl());
  showLoadingSkeleton();
  setMenuStatus('Loading the menu...');
  refreshProductsFromApi(false);

  // Update menu when admin changes products in another tab/window.
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) refreshProductsFromApi(false);
  });

  // One throttled refresh when returning to the tab (avoids duplicate API calls).
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastRefreshAt > 5000) {
      refreshProductsFromApi(false);
    }
  });

  /* ----------------------------
     Cart
  ---------------------------- */
  const cart = new Map();
  const cartTrigger = $('#cart-trigger');
  const cartOverlay = $('#cart-overlay');
  const cartClose = $('#cart-close');
  const cartItemsEl = $('#cart-items');
  const cartCountEl = $('#cart-count');
  const cartTotalEl = $('#cart-total');
  const checkoutBtn = $('#checkout-btn');

  function cartCount() {
    let c = 0; for (const item of cart.values()) c += item.qty; return c;
  }
  function cartTotal() {
    let t = 0; for (const item of cart.values()) t += item.price * item.qty; return t;
  }

  function renderCart() {
    if (!cartItemsEl) return;
    const count = cartCount();
    const total = cartTotal();
    if (cartCountEl) cartCountEl.textContent = String(count);
    if (cartTotalEl) cartTotalEl.textContent = money(total);

    if (cart.size === 0) {
      cartItemsEl.innerHTML = `
        <div class="cart-empty">
          <p class="cart-empty-title">Your cart is empty.</p>
          <p class="cart-empty-text">Add something tasty from the menu.</p>
        </div>`;
      if (checkoutBtn) { checkoutBtn.disabled = true; checkoutBtn.classList.add('btn-disabled'); }
      return;
    }

    if (checkoutBtn) { checkoutBtn.disabled = false; checkoutBtn.classList.remove('btn-disabled'); }

    cartItemsEl.innerHTML = Array.from(cart.values()).map((item) => `
      <div class="cart-item" data-id="${escapeHtml(item.id)}">
        <img class="cart-item-img" src="${escapeHtml(item.image || placeholderImage(item.name))}" alt="${escapeHtml(item.name)}" onerror="this.onerror=null;this.style.display='none';" />
        <div class="cart-item-info">
          <p class="cart-item-name">${escapeHtml(item.name)}</p>
          <p class="cart-item-price">${money(item.price)}</p>
          <div class="cart-qty" aria-label="Quantity controls for ${escapeHtml(item.name)}">
            <button type="button" class="qty-btn" data-action="decrease" data-id="${escapeHtml(item.id)}" aria-label="Decrease quantity of ${escapeHtml(item.name)}">-</button>
            <span class="qty-value">${item.qty}</span>
            <button type="button" class="qty-btn" data-action="increase" data-id="${escapeHtml(item.id)}" aria-label="Increase quantity of ${escapeHtml(item.name)}">+</button>
          </div>
        </div>
        <div class="cart-item-right">
          <span class="cart-line-total">${money(item.price * item.qty)}</span>
          <button type="button" class="remove-btn" data-action="remove" data-id="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.name)}">Remove</button>
        </div>
      </div>
    `).join('');
  }

  function addToCart(product) {
    const existing = cart.get(product.id);
    if (existing) {
      existing.qty += 1;
      existing.price = product.price;
      existing.name = product.name;
      existing.image = product.image;
    } else {
      cart.set(product.id, { ...product, qty: 1 });
    }
    renderCart();
    showToast(`${product.name} added to your cart.`, 'cart');
    bumpMascot('Nice pick!');
  }

  function updateQty(id, delta) {
    const item = cart.get(id);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) cart.delete(id);
    renderCart();
  }

  function removeFromCart(id) {
    cart.delete(id);
    renderCart();
  }

  // Focus trapping for dialogs so keyboard users stay inside an open dialog.
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  function trapDialogFocus(e, dialog) {
    if (e.key !== 'Tab' || !dialog) return;
    const items = $$(FOCUSABLE, dialog).filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  // open/close
  let lastFocused = null;
  function openCart() {
    if (!cartOverlay) return;
    lastFocused = document.activeElement;
    cartOverlay.classList.add('open');
    cartOverlay.setAttribute('aria-hidden', 'false');
    cartTrigger && cartTrigger.setAttribute('aria-expanded', 'true');
    document.body.classList.add('cart-open');
    window.requestAnimationFrame(() => { cartClose && cartClose.focus({ preventScroll: true }); });
  }
  function closeCart() {
    if (!cartOverlay) return;
    cartOverlay.classList.remove('open');
    cartOverlay.setAttribute('aria-hidden', 'true');
    cartTrigger && cartTrigger.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('cart-open');
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus({ preventScroll: true });
  }

  cartTrigger && cartTrigger.addEventListener('click', () => {
    cartOverlay && cartOverlay.classList.contains('open') ? closeCart() : openCart();
  });
  cartClose && cartClose.addEventListener('click', closeCart);
  cartOverlay && cartOverlay.addEventListener('click', (e) => { if (e.target === cartOverlay) closeCart(); });

  // Add to cart (delegation)
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.add-to-cart');
    if (!btn) return;
    const card = btn.closest('.product-card');
    if (!card) return;
    const product = {
      id: String(card.dataset.id || ''),
      name: String(card.dataset.name || '').trim(),
      price: parseFloat(card.dataset.price || '0'),
      image: card.querySelector('img') ? card.querySelector('img').getAttribute('src') : ''
    };
    if (!product.id || !product.name || !Number.isFinite(product.price)) return;
    addToCart(product);
    btn.classList.add('just-added');
    const original = btn.innerHTML;
    btn.innerHTML = '<span class="btn-add-text">Added</span>';
    setTimeout(() => { btn.classList.remove('just-added'); btn.innerHTML = original; }, 900);
  });

  // Cart item actions
  cartItemsEl && cartItemsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    const action = btn.getAttribute('data-action');
    if (!id) return;
    if (action === 'increase') updateQty(id, 1);
    if (action === 'decrease') updateQty(id, -1);
    if (action === 'remove') removeFromCart(id);
  });

  /* ----------------------------
     Checkout + Receipt animation
  ---------------------------- */
  const receiptModal = $('#receipt-modal');
  const receiptBody = $('#receipt-body');
  const receiptClose = $('#receipt-close');
  const receiptDone = $('#receipt-done');
  let receiptReturnFocus = null;

  function orderId() {
    const d = new Date();
    const rand = Math.floor(1000 + Math.random() * 9000);
    return 'H' + d.getFullYear().toString().slice(-2) + String(d.getMonth()+1).padStart(2,'0') + String(d.getDate()).padStart(2,'0') + '-' + rand;
  }

  function showReceipt(items, total, count) {
    if (!receiptModal || !receiptBody) return;
    const id = orderId();
    const when = new Date().toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' });
    const rows = items.map((it) => `
      <div class="receipt-row">
        <span class="receipt-item-name">${escapeHtml(it.name)} <span class="receipt-qty">x${it.qty}</span></span>
        <span class="receipt-item-price">${money(it.price * it.qty)}</span>
      </div>`).join('');

    receiptBody.innerHTML = `
      <div class="receipt-top">
        <p class="receipt-brand">Hash Resturent</p>
        <p class="receipt-meta">Order ${escapeHtml(id)}</p>
        <p class="receipt-meta">${escapeHtml(when)}</p>
      </div>
      <div class="receipt-divider"></div>
      <div class="receipt-items">
        ${rows}
      </div>
      <div class="receipt-divider"></div>
      <div class="receipt-row receipt-row-total">
        <span>Total</span>
        <span>${money(total)}</span>
      </div>
      <div class="receipt-status" id="receipt-status">
        <span class="receipt-ring" aria-hidden="true">
          <svg viewBox="0 0 44 44" width="44" height="44">
            <circle class="receipt-ring-track" cx="22" cy="22" r="18" />
            <circle class="receipt-ring-fill" id="receipt-ring-fill" cx="22" cy="22" r="18" />
            <path class="receipt-check" id="receipt-check" d="M14 22.5l5 5 11-11" />
          </svg>
        </span>
        <span class="receipt-status-text" id="receipt-status-text">Placing your order...</span>
      </div>
      <p class="receipt-foot">This is a demo receipt. No real payment was taken.</p>
    `;

    receiptReturnFocus = document.activeElement;
    receiptModal.classList.add('open');
    receiptModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    window.requestAnimationFrame(() => { receiptDone && receiptDone.focus({ preventScroll: true }); });

    // Animate ring then show success
    const fill = $('#receipt-ring-fill');
    const check = $('#receipt-check');
    const statusText = $('#receipt-status-text');
    if (fill) { fill.style.strokeDashoffset = '113'; requestAnimationFrame(() => { fill.style.strokeDashoffset = '0'; }); }
    setTimeout(() => {
      if (check) check.classList.add('drawn');
      if (statusText) statusText.textContent = `Order placed. ${count} item${count === 1 ? '' : 's'} on the way.`;
      showToast('Order placed successfully.', 'success');
      bumpMascot('Order placed!');
    }, 1100);
  }

  function closeReceipt() {
    if (!receiptModal) return;
    receiptModal.classList.remove('open');
    receiptModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
    const target = receiptReturnFocus && document.contains(receiptReturnFocus) ? receiptReturnFocus : cartTrigger;
    if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
    receiptReturnFocus = null;
  }

  receiptClose && receiptClose.addEventListener('click', closeReceipt);
  receiptDone && receiptDone.addEventListener('click', closeReceipt);
  receiptModal && receiptModal.addEventListener('click', (e) => { if (e.target === receiptModal) closeReceipt(); });

  document.addEventListener('keydown', (e) => {
    if (receiptModal && receiptModal.classList.contains('open')) {
      if (e.key === 'Escape') closeReceipt();
      trapDialogFocus(e, $('.receipt-card', receiptModal));
      return;
    }
    if (cartOverlay && cartOverlay.classList.contains('open')) {
      if (e.key === 'Escape') closeCart();
      trapDialogFocus(e, $('.cart-panel', cartOverlay));
      return;
    }
    if (e.key === 'Escape' && mainNav && mainNav.classList.contains('open') && menuToggle) {
      menuToggle.click();
      menuToggle.focus();
    }
  });

  checkoutBtn && checkoutBtn.addEventListener('click', () => {
    if (cart.size === 0) return;
    const items = Array.from(cart.values()).map((i) => ({ ...i }));
    const total = cartTotal();
    const count = cartCount();
    cart.clear();
    renderCart();
    closeCart();
    showReceipt(items, total, count);
  });

  renderCart();
  /* ----------------------------
     Toast (dynamic island)
  ---------------------------- */
  const island = $('#island-toast');
  const islandIcon = $('#island-icon');
  const islandMessage = $('#island-message');
  let toastTimer = null;

  function showToast(message, type) {
    if (!island || !islandMessage) return;
    islandMessage.textContent = message;
    if (islandIcon) islandIcon.className = 'island-icon ' + (type || '');
    island.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => island.classList.remove('show'), 2000);
  }

  /* ----------------------------
     Mascot + Gemini AI Helper
  ---------------------------- */
  const mascot = $('#mascot');
  const mascotBubble = $('#mascot-bubble');
  let mascotBubbleTimer = null;

  function bumpMascot(message) {
    if (!mascot) return;
    if (mascotBubble && message) mascotBubble.textContent = message;
    mascot.classList.add('show-bubble');
    clearTimeout(mascotBubbleTimer);
    mascotBubbleTimer = setTimeout(() => {
      mascot.classList.remove('show-bubble');
      if (mascotBubble) mascotBubble.textContent = 'Hungry? Ask me!';
    }, 2200);
  }

  function initAssistantPanel() {
    if (!mascot || document.getElementById('ai-chat-panel')) return;
    if (mascotBubble) mascotBubble.textContent = 'Hungry? Ask me!';
    mascot.setAttribute('aria-expanded', 'false');
    mascot.setAttribute('aria-controls', 'ai-chat-panel');

    const panel = document.createElement('section');
    panel.className = 'ai-chat-panel';
    panel.id = 'ai-chat-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-label', 'Hash Helper AI Menu Assistant');
    panel.setAttribute('aria-hidden', 'true');
    panel.innerHTML = [
      '<div class="ai-chat-header">',
      '  <div>',
      '    <p class="ai-chat-eyebrow">Powered by Gemini</p>',
      '    <h2 class="ai-chat-title">Hash Helper</h2>',
      '  </div>',
      '  <button class="ai-chat-close" id="ai-chat-close" type="button" aria-label="Close Hash Helper">',
      '    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">',
      '      <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      '    </svg>',
      '  </button>',
      '</div>',
      '<div class="ai-chat-messages" id="ai-chat-messages" aria-live="polite"></div>',
      '<div class="ai-chat-chips" id="ai-chat-chips">',
      '  <button type="button" class="ai-chip" data-prompt="What is a good spicy dinner under Rs. 500?">Under Rs. 500</button>',
      '  <button type="button" class="ai-chip" data-prompt="Recommend a combo for 2 people">For 2 people</button>',
      '  <button type="button" class="ai-chip" data-prompt="What are your best active deals?">Best deals</button>',
      '</div>',
      '<form class="ai-chat-form" id="ai-chat-form">',
      '  <input type="text" id="ai-chat-input" class="ai-chat-input" placeholder="Ask about dishes, spice, or budget..." maxlength="500" autocomplete="off" />',
      '  <button type="submit" id="ai-chat-send" class="ai-chat-send">Send</button>',
      '</form>'
    ].join('\n');

    document.body.appendChild(panel);

    const closeBtn = $('#ai-chat-close', panel);
    const messagesEl = $('#ai-chat-messages', panel);
    const chipsEl = $('#ai-chat-chips', panel);
    const formEl = $('#ai-chat-form', panel);
    const inputEl = $('#ai-chat-input', panel);
    const sendBtn = $('#ai-chat-send', panel);

    let interactionId = null;
    let isBusy = false;

    function scrollBottom() {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function appendMessage(role, text, recommendations) {
      const msg = document.createElement('div');
      msg.className = 'ai-msg ai-msg-' + role;
      const p = document.createElement('p');
      p.textContent = text;
      msg.appendChild(p);

      if (Array.isArray(recommendations) && recommendations.length) {
        const recWrap = document.createElement('div');
        recWrap.className = 'ai-recs';
        recommendations.forEach((item) => {
          const recBtn = document.createElement('button');
          recBtn.type = 'button';
          recBtn.className = 'ai-rec-card';
          recBtn.innerHTML =
            '<span class="ai-rec-info">' +
              '<span class="ai-rec-name">' + escapeHtml(item.name) + '</span>' +
              '<span class="ai-rec-price">' + escapeHtml(money(item.price)) + '</span>' +
            '</span>' +
            '<span class="ai-rec-add">+ Add</span>';
          recBtn.addEventListener('click', () => {
            addToCart({
              id: item.id,
              name: item.name,
              price: Number(item.price),
              image: item.image || ''
            });
            recBtn.classList.add('added');
            const addLabel = recBtn.querySelector('.ai-rec-add');
            if (addLabel) addLabel.textContent = 'Added';
            setTimeout(() => {
              recBtn.classList.remove('added');
              if (addLabel) addLabel.textContent = '+ Add';
            }, 1000);
          });
          recWrap.appendChild(recBtn);
        });
        msg.appendChild(recWrap);
      }

      messagesEl.appendChild(msg);
      scrollBottom();
      return msg;
    }

    appendMessage(
      'assistant',
      "Salam! Tell me what you're craving, your budget, or how many people are eating and I'll pick the best Hash dishes for you."
    );

    function openAssistant() {
      panel.classList.add('open');
      panel.setAttribute('aria-hidden', 'false');
      mascot.setAttribute('aria-expanded', 'true');
      mascot.classList.remove('show-bubble');
      setTimeout(() => inputEl && inputEl.focus(), 80);
    }

    function closeAssistant() {
      panel.classList.remove('open');
      panel.setAttribute('aria-hidden', 'true');
      mascot.setAttribute('aria-expanded', 'false');
      mascot.focus();
    }

    async function sendPrompt(text) {
      const prompt = String(text || '').trim();
      if (!prompt || isBusy) return;
      isBusy = true;
      sendBtn.disabled = true;
      inputEl.disabled = true;
      if (chipsEl) chipsEl.hidden = true;

      appendMessage('user', prompt);
      inputEl.value = '';
      const typingEl = appendMessage('assistant', 'Thinking...');
      typingEl.classList.add('ai-msg-typing');

      try {
        const res = await fetch(API_BASE + '/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: prompt,
            previousInteractionId: interactionId || ''
          })
        });
        const data = await res.json().catch(() => ({}));
        typingEl.remove();

        if (!res.ok) {
          appendMessage('error', data.error || 'Could not reach Hash Helper right now.');
        } else {
          if (data.interactionId) interactionId = data.interactionId;
          appendMessage('assistant', data.reply || 'Here is what I suggest!', data.recommendations);
        }
      } catch (_err) {
        typingEl.remove();
        appendMessage('error', 'Server is offline. Start the Node server to chat with Hash Helper.');
      } finally {
        isBusy = false;
        sendBtn.disabled = false;
        inputEl.disabled = false;
        inputEl.focus();
      }
    }

    mascot.addEventListener('click', () => {
      if (panel.classList.contains('open')) closeAssistant();
      else openAssistant();
    });
    closeBtn.addEventListener('click', closeAssistant);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && panel.classList.contains('open')) closeAssistant();
    });

    chipsEl.addEventListener('click', (e) => {
      const chip = e.target.closest('.ai-chip');
      if (!chip) return;
      sendPrompt(chip.getAttribute('data-prompt'));
    });

    formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      sendPrompt(inputEl.value);
    });
  }

  initAssistantPanel();

  // Mascot greets on scroll
  let greeted = false;
  window.addEventListener('scroll', () => {
    if (greeted || window.scrollY < 300) return;
    greeted = true;
    bumpMascot('Ask me what to order!');
  }, { passive: true });

  /* ----------------------------
     Stay connected
  ---------------------------- */
  const connectForm = $('#connect-form');
  const connectContact = $('#connect-contact');
  const connectNote = $('#connect-note');

  function saveContactOffline(value) {
    try {
      const raw = localStorage.getItem('hash_connect_contacts');
      const list = raw ? JSON.parse(raw) : [];
      const arr = Array.isArray(list) ? list : [];
      if (!arr.includes(value)) arr.push(value);
      localStorage.setItem('hash_connect_contacts', JSON.stringify(arr.slice(-50)));
    } catch (e) {
      /* ignore storage issues */
    }
  }

  async function sendContact(value) {
    const res = await fetch(API_BASE + '/contacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contact: value, source: 'website' })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not save contact.');
    return data;
  }

  if (connectForm) {
    connectForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const value = (connectContact && connectContact.value || '').trim();
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      const phoneOk = /^[+]?[\d\s-]{7,15}$/.test(value);

      if (!value) {
        if (connectNote) { connectNote.textContent = 'Add your email or WhatsApp number so we can keep you posted.'; connectNote.className = 'connect-note error'; }
        if (connectContact) connectContact.focus();
        return;
      }
      if (!emailOk && !phoneOk) {
        if (connectNote) { connectNote.textContent = 'Please enter a valid email or phone number.'; connectNote.className = 'connect-note error'; }
        if (connectContact) connectContact.focus();
        return;
      }

      if (connectContact) connectContact.disabled = true;

      try {
        const result = await sendContact(value);
        if (connectContact) connectContact.value = '';
        if (connectNote) {
          connectNote.textContent = result.message || (result.duplicate ? "You're already connected." : "You're in. We'll keep you posted on tasty updates.");
          connectNote.className = 'connect-note success';
        }
        showToast(result.duplicate ? 'You are already connected.' : 'Thanks! You are connected.', 'success');
        bumpMascot('Nice! You are on the list.');
      } catch (err) {
        // Offline fallback keeps the form useful even without the backend.
        saveContactOffline(value);
        if (connectContact) connectContact.value = '';
        if (connectNote) { connectNote.textContent = 'Saved on this device only — the server is offline, so it has not been sent.'; connectNote.className = 'connect-note error'; }
        showToast('Could not reach the server. Saved on this device only.', 'error');
      } finally {
        if (connectContact) connectContact.disabled = false;
      }
    });
  }

  /* ----------------------------
     Footer year
  ---------------------------- */
  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

})();
