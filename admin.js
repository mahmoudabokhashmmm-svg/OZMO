(function () {
  const SUPABASE_URL = 'https://phgkvxzehqcntdkbmica.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_3x722HC1dDuSEJFdfpB2Kw_N08eivN0';

  const DEFAULT_SETTINGS = {
    store_name: 'OZMO',
    shipping_fee: 150,
    whatsapp_number: '01005823798',
    transfer_number: '01010143989'
  };

  let sbClient = null;
  let currentSettings = { ...DEFAULT_SETTINGS };
  let settingsRowId = null;
  let productsCache = [];
  let ordersCache = [];

  function initSupabase() {
    if (sbClient) return sbClient;
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    return sbClient;
  }

  function formatEgp(amount) {
    const num = Number(amount || 0);
    return num.toLocaleString('en-US') + ' EGP';
  }

  function cleanDigits(val) {
    return String(val || '').replace(/\D+/g, '');
  }

  function ensureAdminModal() {
    let modal = document.getElementById('ozmoAdminEditModal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'ozmoAdminEditModal';
    modal.style.cssText = [
      'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.78);',
      'backdrop-filter:blur(4px);display:none;align-items:center;justify-content:center;padding:16px;'
    ].join('');

    modal.innerHTML = `
      <div style="background:#111613;color:#f5f4ef;border:1px solid rgba(201,167,92,0.45);border-radius:12px;width:min(100%,480px);max-height:90vh;overflow-y:auto;padding:20px;font-family:inherit;direction:rtl;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;border-bottom:1px solid rgba(255,255,255,0.12);padding-bottom:10px;">
          <strong id="ozmoEditModalTitle" style="font-size:1.05rem;color:#c9a75c;">تعديل الساعة</strong>
          <button type="button" id="ozmoEditModalClose" style="background:transparent;border:1px solid rgba(255,255,255,0.2);color:#fff;width:30px;height:30px;border-radius:50%;cursor:pointer;">✕</button>
        </div>
        <form id="ozmoEditProductForm" style="display:grid;gap:12px;">
          <input type="hidden" id="editProdId" />
          <div>
            <label style="display:block;font-size:0.82rem;margin-bottom:4px;color:rgba(245,244,239,0.8);">اسم الساعة</label>
            <input type="text" id="editProdName" required style="width:100%;padding:9px 11px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);background:#080b09;color:#fff;" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <label style="display:block;font-size:0.82rem;margin-bottom:4px;color:rgba(245,244,239,0.8);">السعر (EGP)</label>
              <input type="number" id="editProdPrice" min="0" step="1" required style="width:100%;padding:9px 11px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);background:#080b09;color:#fff;" />
            </div>
            <div>
              <label style="display:block;font-size:0.82rem;margin-bottom:4px;color:rgba(245,244,239,0.8);">المخزون (Stock)</label>
              <input type="number" id="editProdStock" min="0" step="1" required style="width:100%;padding:9px 11px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);background:#080b09;color:#fff;" />
            </div>
          </div>
          <div>
            <label style="display:block;font-size:0.82rem;margin-bottom:4px;color:rgba(245,244,239,0.8);">المجموعة / الفئة</label>
            <input type="text" id="editProdCategory" style="width:100%;padding:9px 11px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);background:#080b09;color:#fff;" />
          </div>
          <div>
            <label style="display:block;font-size:0.82rem;margin-bottom:4px;color:rgba(245,244,239,0.8);">رابط الصورة أو اسم الملف</label>
            <input type="text" id="editProdImage" style="width:100%;padding:9px 11px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);background:#080b09;color:#fff;" />
          </div>
          <div>
            <label style="display:block;font-size:0.82rem;margin-bottom:4px;color:rgba(245,244,239,0.8);">الوصف</label>
            <textarea id="editProdDesc" rows="3" style="width:100%;padding:9px 11px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);background:#080b09;color:#fff;resize:vertical;"></textarea>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:0.85rem;cursor:pointer;">
            <input type="checkbox" id="editProdActive" style="width:16px;height:16px;accent-color:#006039;" />
            <span>نشطة وتظهر في المتجر</span>
          </label>
          <div style="display:flex;gap:8px;margin-top:6px;">
            <button type="submit" style="flex:1;padding:10px;border:none;border-radius:8px;background:#006039;color:#fff;font-weight:700;cursor:pointer;">حفظ التعديلات</button>
            <button type="button" id="ozmoEditModalCancel" style="padding:10px 14px;border:1px solid rgba(255,255,255,0.2);border-radius:8px;background:transparent;color:#fff;cursor:pointer;">إلغاء</button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);

    const closeFn = () => {
      modal.style.display = 'none';
    };
    document.getElementById('ozmoEditModalClose').addEventListener('click', closeFn);
    document.getElementById('ozmoEditModalCancel').addEventListener('click', closeFn);
    modal.addEventListener('click', (ev) => {
      if (ev.target === modal) closeFn();
    });

    document.getElementById('ozmoEditProductForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const id = document.getElementById('editProdId').value;
      const payload = {
        name: document.getElementById('editProdName').value.trim(),
        price: Number(document.getElementById('editProdPrice').value || 0),
        stock: Number(document.getElementById('editProdStock').value || 0),
        category: document.getElementById('editProdCategory').value.trim() || 'Oyster Perpetual',
        image_url: document.getElementById('editProdImage').value.trim() || 'm126000-0001.avif',
        description: document.getElementById('editProdDesc').value.trim(),
        is_active: document.getElementById('editProdActive').checked
      };

      const client = initSupabase();
      if (!client || !id) return;

      const { error } = await client.from('products').update(payload).eq('id', id);
      if (error) {
        alert('تعذر حفظ تعديل الساعة: ' + error.message);
        return;
      }

      closeFn();
      await loadAllAdminData();
      alert('تم تحديث بيانات الساعة بنجاح.');
    });

    return modal;
  }

  function populateSettingsForm(row) {
    const nameInput = document.querySelector('#storeName, [name="store_name"], [data-setting="store_name"]');
    const shipInput = document.querySelector('#shippingFee, [name="shipping_fee"], [data-setting="shipping_fee"]');
    const waInput = document.querySelector('#whatsappNumber, #supportPhone, [name="whatsapp_number"], [name="support_phone"], [data-setting="whatsapp_number"]');
    const trInput = document.querySelector('#transferNumber, [name="transfer_number"], [data-setting="transfer_number"]');

    const waVal = row.whatsapp_number || row.support_phone || currentSettings.whatsapp_number;
    const trVal = row.transfer_number || currentSettings.transfer_number;
    const shipVal = row.shipping_fee ?? currentSettings.shipping_fee;
    const nameVal = row.store_name || currentSettings.store_name;

    if (nameInput && !nameInput.value) nameInput.value = nameVal;
    if (shipInput && !shipInput.value) shipInput.value = shipVal;
    if (waInput) waInput.value = waVal;
    if (trInput) trInput.value = trVal;
  }

  async function loadSettings() {
    const client = initSupabase();
    if (!client) return;

    try {
      const { data, error } = await client
        .from('store_settings')
        .select('*')
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data) {
        settingsRowId = data.id ?? null;
        currentSettings = {
          store_name: data.store_name || DEFAULT_SETTINGS.store_name,
          shipping_fee: data.shipping_fee ?? DEFAULT_SETTINGS.shipping_fee,
          whatsapp_number: data.whatsapp_number || data.support_phone || DEFAULT_SETTINGS.whatsapp_number,
          transfer_number: data.transfer_number || DEFAULT_SETTINGS.transfer_number
        };
        populateSettingsForm(data);
      }
    } catch (_) {}
  }

  function bindSettingsSaveHandler() {
    const saveBtn = Array.from(document.querySelectorAll('button, input[type="submit"]')).find((el) =>
      /حفظ الإعدادات|save settings/i.test((el.textContent || el.value || '').trim())
    );
    const targetForm = saveBtn ? saveBtn.closest('form') : null;

    const doSave = async (e) => {
      if (e) e.preventDefault();
      const client = initSupabase();
      if (!client) {
        alert('تعذر الاتصال بقاعدة البيانات.');
        return;
      }

      const inputs = Array.from(document.querySelectorAll('input')).filter(
        (inp) => !['hidden', 'password', 'checkbox', 'radio', 'submit', 'button'].includes(inp.type)
      );

      const nameInp = document.querySelector('#storeName, [name="store_name"]') || inputs[0];
      const shipInp = document.querySelector('#shippingFee, [name="shipping_fee"]') || inputs[1];
      const waInp = document.querySelector('#whatsappNumber, #supportPhone, [name="whatsapp_number"], [name="support_phone"]') || inputs[2];
      const trInp = document.querySelector('#transferNumber, [name="transfer_number"]') || inputs[3];

      const payload = {
        store_name: (nameInp && nameInp.value.trim()) || currentSettings.store_name,
        shipping_fee: Number((shipInp && shipInp.value) || currentSettings.shipping_fee),
        whatsapp_number: cleanDigits((waInp && waInp.value) || currentSettings.whatsapp_number),
        transfer_number: cleanDigits((trInp && trInp.value) || currentSettings.transfer_number)
      };

      let saveError = null;
      if (settingsRowId !== null && settingsRowId !== undefined) {
        const res = await client.from('store_settings').update(payload).eq('id', settingsRowId);
        saveError = res.error;
      } else {
        const res = await client.from('store_settings').insert([payload]).select('id').maybeSingle();
        saveError = res.error;
        if (res.data && res.data.id) settingsRowId = res.data.id;
      }

      if (saveError) {
        alert('حصل خطأ أثناء حفظ الإعدادات: ' + saveError.message);
        return;
      }

      currentSettings = { ...payload };
      alert('تم حفظ الإعدادات بنجاح وسيظهر الرقم الجديد في المتجر.');
    };

    if (targetForm) {
      targetForm.addEventListener('submit', doSave);
    } else if (saveBtn) {
      saveBtn.addEventListener('click', doSave);
    }
  }

  function renderProductsTable() {
    const tbody = document.querySelector('#productsTableBody, [data-products-body], table tbody');
    if (!tbody || !Array.isArray(productsCache)) return;

    const looksLikeProductsTable =
      document.getElementById('productsTableBody') ||
      document.querySelector('[data-products-body]') ||
      document.querySelector('#productsSection table tbody');

    if (!looksLikeProductsTable) return;

    tbody.innerHTML = productsCache
      .map((p) => {
        const activeLabel = p.is_active === false ? 'مخفي' : 'نشط';
        return `
          <tr data-prod-id="${p.id}">
            <td>${p.name || ''}</td>
            <td>${p.category || 'Oyster Perpetual'}</td>
            <td>${formatEgp(p.price)}</td>
            <td>${Number(p.stock ?? 0)}</td>
            <td>${activeLabel}</td>
            <td>
              <button type="button" data-ozmo-edit="${p.id}" style="padding:5px 10px;border-radius:6px;border:1px solid #c9a75c;background:transparent;color:#c9a75c;cursor:pointer;margin-inline-end:6px;">تعديل</button>
              <button type="button" data-ozmo-delete="${p.id}" style="padding:5px 10px;border-radius:6px;border:1px solid #ef4444;background:transparent;color:#f87171;cursor:pointer;">حذف</button>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('[data-ozmo-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prod = productsCache.find((item) => String(item.id) === String(btn.dataset.ozmoEdit));
        if (!prod) return;
        ensureAdminModal();
        document.getElementById('editProdId').value = prod.id;
        document.getElementById('editProdName').value = prod.name || '';
        document.getElementById('editProdPrice').value = prod.price ?? 0;
        document.getElementById('editProdStock').value = prod.stock ?? 0;
        document.getElementById('editProdCategory').value = prod.category || '';
        document.getElementById('editProdImage').value = prod.image_url || '';
        document.getElementById('editProdDesc').value = prod.description || '';
        document.getElementById('editProdActive').checked = prod.is_active !== false;
        document.getElementById('ozmoAdminEditModal').style.display = 'flex';
      });
    });

    tbody.querySelectorAll('[data-ozmo-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.ozmoDelete;
        if (!confirm('هل أنت متأكد من حذف هذه الساعة؟')) return;
        const client = initSupabase();
        if (!client) return;
        const { error } = await client.from('products').delete().eq('id', id);
        if (error) {
          alert('تعذر الحذف: ' + error.message);
          return;
        }
        await loadAllAdminData();
      });
    });
  }

  async function loadProducts() {
    const client = initSupabase();
    if (!client) return;
    const { data, error } = await client.from('products').select('*').order('id', { ascending: false });
    if (!error && Array.isArray(data)) {
      productsCache = data;
      renderProductsTable();
    }
  }

  async function loadOrders() {
    const client = initSupabase();
    if (!client) return;
    const { data, error } = await client.from('orders').select('*').order('id', { ascending: false });
    if (!error && Array.isArray(data)) {
      ordersCache = data;
    }
  }

  async function loadAllAdminData() {
    await Promise.all([loadSettings(), loadProducts(), loadOrders()]);
  }

  document.addEventListener('DOMContentLoaded', () => {
    initSupabase();
    bindSettingsSaveHandler();
    loadAllAdminData();
  });
})();
