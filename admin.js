/**
 * Hash Resturent - Admin panel
 * Manages menu products through the MongoDB-backed API, with a local fallback.
 */
(() => {
  // Require login
  if (!window.ADMIN_AUTH || !ADMIN_AUTH.requireAuth()) return;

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

  const $ = (sel) => document.querySelector(sel);
  const money = (n) => 'Rs. ' + Number(n).toLocaleString('en-PK');
  const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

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
        localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultProducts));
        return defaultProducts.map(normalizeProduct);
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Invalid products data');
      return parsed.map(normalizeProduct);
    } catch (e) {
      return defaultProducts.map(normalizeProduct);
    }
  }

  function saveProducts(products) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
  }

  async function apiRequest(path, options) {
    const opts = options || {};
    const headers = opts.body
      ? { 'Content-Type': 'application/json', ...(opts.headers || {}) }
      : (opts.headers || {});

    const res = await fetch(API_BASE + path, {
      cache: 'no-store',
      credentials: 'same-origin',
      ...opts,
      headers
    });
    if (res.status === 401) {
      window.location.replace('/hashdecode?next=admin.html');
      throw new Error('Admin session expired. Please sign in again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed.');
    return data;
  }

  async function refreshProducts() {
    try {
      const data = await apiRequest('/products');
      if (!Array.isArray(data)) throw new Error('Invalid products response');
      products = data.map(normalizeProduct);
      saveProducts(products);
      renderTable();
      setDbStatus('MongoDB connected', true);
      return true;
    } catch (e) {
      products = loadProducts();
      renderTable();
      setDbStatus('Offline mode', false);
      setStatus('Database offline. Showing locally saved menu.', 'info');
      return false;
    }
  }

  let products = loadProducts();

  // Elements
  const form = $('#product-form');
  const idEl = $('#product-id');
  const nameEl = $('#product-name');
  const categoryEl = $('#product-category');
  const priceEl = $('#product-price');
  const imageEl = $('#product-image');
  const descEl = $('#product-desc');
  const statusEl = $('#admin-status');
  const tbody = $('#admin-products-body');
  const emptyEl = $('#admin-empty');
  const formTitle = $('#form-title');
  const formSubtitle = $('#form-subtitle');
  const saveBtn = $('#save-product-btn');
  const cancelEditBtn = $('#cancel-edit-btn');
  const resetDefaultsBtn = $('#reset-defaults-btn');
  const yearEl = $('#year');
  const logoutBtn = $('#logout-btn');
  const statTotal = $('#stat-total');
  const statDesi = $('#stat-desi');
  const statFast = $('#stat-fast');
  const statAvg = $('#stat-avg');
  const dbStatusEl = $('#db-status');
  const storageModeEl = $('#storage-mode');

  function setDbStatus(message, connected) {
    if (storageModeEl) storageModeEl.textContent = connected ? 'MongoDB (live)' : 'Local browser (offline)';
    if (!dbStatusEl) return;
    dbStatusEl.textContent = message;
    dbStatusEl.className = 'rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ' +
      (connected
        ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
        : 'border-amber-500/20 bg-amber-500/10 text-amber-300');
    dbStatusEl.hidden = false;
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      ADMIN_AUTH.logout();
      window.location.href = 'admin-login.html';
    });
  }

  // Refresh list if products are changed in another tab
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      refreshProducts();
      setStatus('Menu updated from another tab.', 'info');
    }
  });

  function setStatus(message, type) {
    statusEl.textContent = message || '';
    statusEl.className = 'admin-status' + (type ? ' ' + type : '');
  }

  function clearForm() {
    idEl.value = '';
    nameEl.value = '';
    categoryEl.value = 'desi';
    priceEl.value = '';
    imageEl.value = '';
    descEl.value = '';
    formTitle.textContent = 'Add new product';
    formSubtitle.textContent = 'Create a new menu item. It will appear on the website menu.';
    saveBtn.textContent = 'Add product';
    cancelEditBtn.hidden = true;
    cancelEditBtn.classList.add('hidden');
  }

  function startEdit(id) {
    const product = products.find((p) => p.id === id);
    if (!product) return;
    idEl.value = product.id;
    nameEl.value = product.name;
    categoryEl.value = product.category;
    priceEl.value = String(product.price);
    imageEl.value = product.image;
    descEl.value = product.desc;
    formTitle.textContent = 'Edit product';
    formSubtitle.textContent = 'Update the selected item and save your changes.';
    saveBtn.textContent = 'Save changes';
    cancelEditBtn.hidden = false;
    cancelEditBtn.classList.remove('hidden');
    setStatus('Editing: ' + product.name, 'info');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    nameEl.focus();
  }

  async function deleteProduct(id) {
    const product = products.find((p) => p.id === id);
    if (!product) return;
    const ok = window.confirm('Delete "' + product.name + '" from the menu?');
    if (!ok) return;

    try {
      await apiRequest('/products/' + encodeURIComponent(id), { method: 'DELETE' });
      setStatus('Product deleted: ' + product.name, 'success');
    } catch (e) {
      setStatus('Deleted on this device (database offline).', 'success');
    }

    products = products.filter((p) => p.id !== id);
    saveProducts(products);
    if (idEl.value === id) clearForm();
    renderTable();
  }

  function renderStats() {
    const total = products.length;
    const desi = products.filter((p) => p.category === 'desi').length;
    const fast = products.filter((p) => p.category === 'fast').length;
    const avg = total ? Math.round(products.reduce((sum, p) => sum + (Number(p.price) || 0), 0) / total) : 0;
    if (statTotal) statTotal.textContent = String(total);
    if (statDesi) statDesi.textContent = String(desi);
    if (statFast) statFast.textContent = String(fast);
    if (statAvg) statAvg.textContent = money(avg);
  }

  function renderTable() {
    renderStats();
    if (!products.length) {
      tbody.innerHTML = '';
      emptyEl.hidden = false;
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.hidden = true;
    emptyEl.classList.add('hidden');
    tbody.innerHTML = products.map((p) => {
      const catLabel = p.category === 'fast' ? 'Fast Food' : 'Desi Food';
      const catClass = p.category === 'fast' ? 'cat-fast' : 'cat-desi';
      const img = p.image
        ? `<img class="admin-thumb" src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy" />`
        : '<div class="admin-thumb admin-thumb-placeholder" aria-hidden="true">#</div>';
      return `
        <tr data-id="${escapeHtml(p.id)}">
          <td data-label="Product">
            <div class="admin-product-cell">
              ${img}
              <div>
                <div class="admin-product-name">${escapeHtml(p.name)}</div>
                <div class="admin-product-desc">${escapeHtml(p.desc || 'No description')}</div>
              </div>
            </div>
          </td>
          <td data-label="Category"><span class="admin-cat ${catClass}">${catLabel}</span></td>
          <td data-label="Price (Rs.)">
            <div class="admin-price-edit">
              <input type="number" class="admin-price-input" data-price-id="${escapeHtml(p.id)}" min="0" step="1" value="${escapeHtml(String(p.price))}" aria-label="Price for ${escapeHtml(p.name)}" />
              <button type="button" class="btn-mini btn-mini-primary" data-action="save-price" data-id="${escapeHtml(p.id)}">Save</button>
            </div>
          </td>
          <td data-label="Actions">
            <div class="admin-actions">
              <button type="button" class="btn-mini" data-action="edit" data-id="${escapeHtml(p.id)}">Edit</button>
              <button type="button" class="btn-mini btn-mini-danger" data-action="delete" data-id="${escapeHtml(p.id)}">Delete</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  // Form submit (add/update)
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = idEl.value.trim();
    const name = nameEl.value.trim();
    const category = categoryEl.value === 'fast' ? 'fast' : 'desi';
    const price = Number(priceEl.value);
    const image = imageEl.value.trim();
    const desc = descEl.value.trim();

    if (!name) {
      setStatus('Please enter a product name.', 'error');
      nameEl.focus();
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setStatus('Please enter a valid price.', 'error');
      priceEl.focus();
      return;
    }

    if (id) {
      const idx = products.findIndex((p) => p.id === id);
      if (idx === -1) {
        setStatus('Product not found. It may have been removed.', 'error');
        return;
      }
      const updated = { ...products[idx], name, category, price: Math.round(price), image, desc };
      try {
        const saved = await apiRequest('/products/' + encodeURIComponent(id), {
          method: 'PUT',
          body: JSON.stringify(updated)
        });
        products[idx] = normalizeProduct(saved);
        setStatus('Product updated: ' + name, 'success');
      } catch (err) {
        products[idx] = updated;
        setStatus('Updated on this device (database offline).', 'success');
      }
      saveProducts(products);
      renderTable();
      clearForm();
      return;
    }

    const newProduct = {
      id: uid(),
      name,
      category,
      price: Math.round(price),
      image,
      desc
    };
    try {
      const saved = await apiRequest('/products', {
        method: 'POST',
        body: JSON.stringify(newProduct)
      });
      products.push(normalizeProduct(saved));
      setStatus('Product added: ' + name, 'success');
    } catch (err) {
      products.push(newProduct);
      setStatus('Added on this device (database offline).', 'success');
    }
    saveProducts(products);
    renderTable();
    clearForm();
    nameEl.focus();
  });

  cancelEditBtn.addEventListener('click', () => {
    clearForm();
    setStatus('Edit cancelled.', 'info');
  });

  // Table actions
  tbody.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const id = btn.getAttribute('data-id');
    if (!id) return;

    if (action === 'edit') {
      startEdit(id);
      return;
    }

    if (action === 'delete') {
      deleteProduct(id);
      return;
    }

    if (action === 'save-price') {
      const input = tbody.querySelector('[data-price-id="' + CSS.escape(id) + '"]');
      const product = products.find((p) => p.id === id);
      if (!input || !product) return;
      const newPrice = Number(input.value);
      if (!Number.isFinite(newPrice) || newPrice < 0) {
        setStatus('Please enter a valid price for ' + product.name + '.', 'error');
        input.focus();
        return;
      }

      try {
        const saved = await apiRequest('/products/' + encodeURIComponent(id), {
          method: 'PATCH',
          body: JSON.stringify({ price: Math.round(newPrice) })
        });
        product.price = normalizeProduct(saved).price;
        setStatus('Price updated for ' + product.name + ': ' + money(product.price), 'success');
      } catch (err) {
        product.price = Math.round(newPrice);
        setStatus('Price updated on this device (database offline).', 'success');
      }
      saveProducts(products);
      renderTable();
    }
  });

  // Save price on Enter in price input
  tbody.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const input = e.target.closest('.admin-price-input');
    if (!input) return;
    e.preventDefault();
    const id = input.getAttribute('data-price-id');
    const btn = tbody.querySelector('[data-action="save-price"][data-id="' + CSS.escape(id) + '"]');
    if (btn) btn.click();
  });

  resetDefaultsBtn.addEventListener('click', async () => {
    const ok = window.confirm('Reset menu to default Hash Resturent products? This will replace your current menu items.');
    if (!ok) return;

    try {
      const data = await apiRequest('/products/reset-defaults', { method: 'POST' });
      products = data.map(normalizeProduct);
      setStatus('Menu reset to default products.', 'success');
    } catch (err) {
      products = defaultProducts.map(normalizeProduct);
      setStatus('Menu reset on this device (database offline).', 'success');
    }
    saveProducts(products);
    clearForm();
    renderTable();
  });

  // Footer year
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  renderTable();
  refreshProducts().then((ok) => {
    if (ok && !statusEl.textContent) setStatus('Menu loaded from MongoDB.', 'success');
  });
})();
