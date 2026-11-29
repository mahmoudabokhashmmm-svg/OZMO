(function () {
  const SUPABASE_URL = 'https://phgkvxzehqcntdkbmica.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_3x722HC1dDuSEJFdfpB2Kw_N08eivN0';

  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    return;
  }

  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  let settingsRowId = null;
  let allProducts = [];
  let isResettingOrders = false;

  const $ = (id) => document.getElementById(id);

  function showNotice(text, isError = false) {
    const el = $('globalNotice');
    if (!el) return;
    el.textContent = text;
    el.className = isError ? 'msg err' : 'msg ok';
    el.classList.remove('hidden');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('hidden'), 4500);
  }

  function showLoginError(text) {
    const el = $('loginMsg');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('hidden');
  }

  function hideLoginError() {
    const el = $('loginMsg');
    if (el) el.classList.add('hidden');
  }

  function switchScreen(isLoggedIn) {
    const loginScreen = $('loginScreen');
    const adminApp = $('adminApp');
    if (!loginScreen || !adminApp) return;

    if (isLoggedIn) {
      loginScreen.classList.add('hidden');
      adminApp.classList.remove('hidden');
    } else {
      adminApp.classList.add('hidden');
      loginScreen.classList.remove('hidden');
    }
  }

  function cleanDigits(val) {
    return String(val || '').replace(/\D+/g, '');
  }

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function formatPaymentStatusLabel(status) {
    const map = {
      pending: 'في انتظار الدفع (pending)',
      awaiting_verification: 'قيد المراجعة (awaiting_verification)',
      paid: 'مدفوع (paid)',
      rejected: 'مرفوض (rejected)',
      failed: 'مرفوض (failed)',
      refunded: 'مسترد (refunded)'
    };
    return map[status] || status || 'pending';
  }

  function formatPaymentMethodLabel(method) {
    const map = {
      cod: 'الدفع عند الاستلام (COD)',
      instapay: 'InstaPay',
      wallet: 'محفظة إلكترونية',
      visa: 'Visa / Mastercard'
    };
    return map[method] || method || '-';
  }

  function hasAdminRole(user) {
    const role = user?.app_metadata?.role;
    return typeof role === 'string' && role.toLowerCase() === 'admin';
  }

  async function checkSessionAndInit() {
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    const session = sessionData?.session;
    if (sessionError || !session) {
      switchScreen(false);
      return;
    }

    // Never trust a cached session alone: verify the authenticated user and
    // require an admin role assigned in app_metadata (not user-editable metadata).
    const { data: userData, error: userError } = await db.auth.getUser();
    if (userError || !hasAdminRole(userData?.user)) {
      await db.auth.signOut();
      switchScreen(false);
      showLoginError('هذا الحساب لا يملك صلاحية Admin.');
      return;
    }

    switchScreen(true);
    await refreshAllData();
  }

  $('loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideLoginError();

    const email = $('loginEmail').value.trim();
    const password = $('loginPassword').value;
    const btn = e.target.querySelector('button[type="submit"]');

    if (!email || !password) {
      showLoginError('أدخل البريد الإلكتروني وكلمة المرور.');
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'جاري الدخول...';
    }

    try {
      const { data, error } = await db.auth.signInWithPassword({ email, password });
      if (error) {
        showLoginError('خطأ في الدخول: ' + error.message);
        return;
      }

      if (!hasAdminRole(data.user)) {
        await db.auth.signOut();
        showLoginError('هذا الحساب لا يملك صلاحية Admin.');
        return;
      }

      switchScreen(true);
      await refreshAllData();
    } catch (err) {
      showLoginError('حدث خطأ غير متوقع: ' + (err.message || err));
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'تسجيل الدخول';
      }
    }
  });

  $('logoutBtn')?.addEventListener('click', async () => {
    await db.auth.signOut();
    switchScreen(false);
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.add('secondary'));
      btn.classList.remove('secondary');

      document.querySelectorAll('.tab-panel').forEach((panel) => {
        panel.classList.toggle('hidden', panel.id !== 'tab-' + target);
      });
    });
  });

  async function resetAllOrdersAndData() {
    if (isResettingOrders) return;

    const ok = confirm(
      'تأكيد التصفير: سيتم حذف جميع الطلبات وأصنافها وتصفير إحصائيات المبيعات والعملاء إلى 0، ولن يتم حذف الساعات أو إعدادات المتجر. هل تريد المتابعة؟'
    );
    if (!ok) return;

    isResettingOrders = true;
    const resetButtons = Array.from(document.querySelectorAll('.reset-orders-btn'));
    const previousLabels = resetButtons.map((b) => b.textContent);

    resetButtons.forEach((b) => {
      b.disabled = true;
      b.textContent = 'جاري التصفير...';
    });

    try {
      const { error: itemsErr } = await db.from('order_items').delete().not('id', 'is', null);
      if (itemsErr) {
        showNotice('فشل حذف أصناف الطلبات: ' + itemsErr.message, true);
        return;
      }

      const { error: ordersErr } = await db.from('orders').delete().not('id', 'is', null);
      if (ordersErr) {
        showNotice('فشل حذف الطلبات: ' + ordersErr.message, true);
        return;
      }

      await loadOrdersAndCustomers();
      showNotice('تم تصفير الطلبات وإرجاع أرقام لوحة التحكم إلى الصفر بنجاح.', false);
    } catch (err) {
      showNotice('حدث خطأ أثناء التصفير: ' + (err.message || err), true);
    } finally {
      resetButtons.forEach((b, idx) => {
        b.disabled = false;
        b.textContent = previousLabels[idx];
      });
      isResettingOrders = false;
    }
  }

  document.querySelectorAll('.reset-orders-btn').forEach((btn) => {
    btn.addEventListener('click', resetAllOrdersAndData);
  });

  async function deleteSingleOrder(orderId, labelText, btnEl) {
    if (!orderId) return;
    const ok = confirm(`هل أنت متأكد من حذف الطلب (${labelText}) نهائياً؟`);
    if (!ok) return;

    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = 'جاري الحذف...';
    }

    try {
      const { error: itemsErr } = await db.from('order_items').delete().eq('order_id', orderId);
      if (itemsErr) {
        showNotice('تعذر حذف أصناف الطلب: ' + itemsErr.message, true);
        return;
      }

      const { error: orderErr } = await db.from('orders').delete().eq('id', orderId);
      if (orderErr) {
        showNotice('تعذر حذف الطلب: ' + orderErr.message, true);
        return;
      }

      await loadOrdersAndCustomers();
      showNotice('تم حذف الطلب بنجاح.', false);
    } catch (err) {
      showNotice('حدث خطأ أثناء حذف الطلب: ' + (err.message || err), true);
    } finally {
      if (btnEl && btnEl.isConnected) {
        btnEl.disabled = false;
        btnEl.textContent = 'حذف';
      }
    }
  }

  async function loadSettings() {
    const { data, error } = await db
      .from('store_settings')
      .select('*')
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn('loadSettings error:', error.message);
      return;
    }

    if (data) {
      settingsRowId = data.id;
      if ($('setStoreName') && data.store_name) $('setStoreName').value = data.store_name;
      if ($('setShippingDefault') && data.shipping_fee !== null && data.shipping_fee !== undefined) {
        $('setShippingDefault').value = data.shipping_fee;
      }
      const wa = data.whatsapp_number || data.support_phone || '';
      if ($('setSupportPhone') && wa) $('setSupportPhone').value = wa;
      const walletVal = data.wallet_number || data.transfer_number || '';
      if ($('setTransferNumber') && walletVal) $('setTransferNumber').value = walletVal;
      if ($('setInstapayHandle')) $('setInstapayHandle').value = data.instapay_handle || '';
      if ($('setPaymentNotes')) $('setPaymentNotes').value = data.payment_notes || '';

      if ($('payCodEnabled')) $('payCodEnabled').checked = data.cod_enabled !== false;
      if ($('payInstapayEnabled')) $('payInstapayEnabled').checked = data.instapay_enabled !== false;
      if ($('payWalletEnabled')) $('payWalletEnabled').checked = data.wallet_enabled !== false;
      if ($('payVisaEnabled')) $('payVisaEnabled').checked = data.visa_enabled === true;
    }
  }

  $('settingsForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'جاري الحفظ...';
    }

    const storeName = $('setStoreName').value.trim() || 'OZMO';
    const shippingFee = Number($('setShippingDefault').value || 150);
    const whatsappNum = cleanDigits($('setSupportPhone').value);
    const walletNum = cleanDigits($('setTransferNumber').value);
    const instapayHandle = $('setInstapayHandle')?.value.trim() || '';
    const paymentNotes = $('setPaymentNotes')?.value.trim() || '';

    const payload = {
      store_name: storeName,
      shipping_fee: shippingFee,
      whatsapp_number: whatsappNum,
      transfer_number: walletNum,
      wallet_number: walletNum,
      instapay_handle: instapayHandle,
      payment_notes: paymentNotes,
      cod_enabled: Boolean($('payCodEnabled')?.checked),
      instapay_enabled: Boolean($('payInstapayEnabled')?.checked),
      wallet_enabled: Boolean($('payWalletEnabled')?.checked),
      visa_enabled: Boolean($('payVisaEnabled')?.checked)
    };

    try {
      let res;
      if (settingsRowId !== null && settingsRowId !== undefined) {
        res = await db
          .from('store_settings')
          .update(payload)
          .eq('id', settingsRowId)
          .select('*')
          .maybeSingle();
      } else {
        res = await db
          .from('store_settings')
          .insert([payload])
          .select('*')
          .maybeSingle();
      }

      if (res.error) {
        showNotice('فشل حفظ الإعدادات: ' + res.error.message, true);
        return;
      }

      if (res.data && res.data.id !== undefined) {
        settingsRowId = res.data.id;
      }

      showNotice('تم حفظ إعدادات المتجر ووسائل الدفع بنجاح.', false);
    } catch (err) {
      showNotice('حدث خطأ: ' + (err.message || err), true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'حفظ الإعدادات';
      }
    }
  });

  function resetProductForm() {
    $('prodId').value = '';
    $('productForm').reset();
    $('prodStock').value = 10;
    $('prodActive').checked = true;
    $('productFormTitle').textContent = 'إضافة منتج جديد';
  }

  $('resetProductForm')?.addEventListener('click', resetProductForm);

  $('productForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('prodId').value.trim();

    const payload = {
      name: $('prodName').value.trim(),
      category: $('prodCategory').value.trim() || 'Oyster Perpetual',
      price: Number($('prodPrice').value || 0),
      stock: Number($('prodStock').value || 0),
      image_url: $('prodImage').value.trim() || 'm126000-0001.avif',
      description: $('prodDesc').value.trim(),
      is_active: $('prodActive').checked
    };

    const compareVal = $('prodComparePrice').value;
    if (compareVal !== '') {
      payload.compare_at_price = Number(compareVal);
    }

    let res;
    if (id) {
      res = await db.from('products').update(payload).eq('id', id);
    } else {
      res = await db.from('products').insert([payload]);
    }

    if (res.error && /compare_at_price/i.test(res.error.message)) {
      delete payload.compare_at_price;
      res = id
        ? await db.from('products').update(payload).eq('id', id)
        : await db.from('products').insert([payload]);
    }

    if (res.error) {
      showNotice('خطأ في حفظ المنتج: ' + res.error.message, true);
      return;
    }

    resetProductForm();
    await loadProducts();
    showNotice(id ? 'تم تعديل المنتج بنجاح.' : 'تمت إضافة المنتج بنجاح.', false);
  });

  async function loadProducts() {
    const { data, error } = await db.from('products').select('*').order('id', { ascending: false });
    if (error) return;
    allProducts = data || [];

    const tbody = $('productsTableBody');
    if (tbody) {
      tbody.innerHTML = allProducts
        .map(
          (p) => `
          <tr>
            <td><strong>${escapeHtml(p.name || '')}</strong><div class="muted">${escapeHtml(p.category || '')}</div></td>
            <td>${Number(p.price || 0).toLocaleString('en-US')} EGP</td>
            <td>${Number(p.stock ?? 0)}</td>
            <td>${p.is_active === false ? 'مخفي' : 'نشط'}</td>
            <td>
              <div class="row-actions">
                <button type="button" class="small secondary" data-edit-prod="${escapeHtml(p.id)}">تعديل</button>
                <button type="button" class="small danger" data-del-prod="${escapeHtml(p.id)}">حذف</button>
              </div>
            </td>
          </tr>`
        )
        .join('');

      tbody.querySelectorAll('[data-edit-prod]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const p = allProducts.find((item) => String(item.id) === String(btn.dataset.editProd));
          if (!p) return;
          $('prodId').value = p.id;
          $('prodName').value = p.name || '';
          $('prodCategory').value = p.category || '';
          $('prodPrice').value = p.price ?? '';
          $('prodComparePrice').value = p.compare_at_price ?? '';
          $('prodStock').value = p.stock ?? 0;
          $('prodImage').value = p.image_url || '';
          $('prodDesc').value = p.description || '';
          $('prodActive').checked = p.is_active !== false;
          $('productFormTitle').textContent = 'تعديل المنتج: ' + (p.name || '');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      });

      tbody.querySelectorAll('[data-del-prod]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('حذف هذا المنتج نهائياً؟')) return;
          const { error: delErr } = await db.from('products').delete().eq('id', btn.dataset.delProd);
          if (delErr) {
            showNotice('تعذر الحذف: ' + delErr.message, true);
            return;
          }
          await loadProducts();
          showNotice('تم حذف المنتج.', false);
        });
      });
    }

    const lowStock = allProducts.filter((p) => Number(p.stock ?? 0) <= 3).length;
    const activeCount = allProducts.filter((p) => p.is_active !== false).length;
    if ($('statLowStock')) $('statLowStock').textContent = lowStock;
    if ($('statActiveProducts')) {
      $('statActiveProducts').textContent = `إجمالي المنتجات المعروضة في المتجر حالياً: ${activeCount} من أصل ${allProducts.length} منتج.`;
    }
  }

  async function toggleOrderItemsRow(orderObj, detailRowEl, btnEl) {
    const isHidden = detailRowEl.classList.contains('hidden');
    if (!isHidden) {
      detailRowEl.classList.add('hidden');
      btnEl.textContent = 'الأصناف';
      return;
    }

    detailRowEl.classList.remove('hidden');
    btnEl.textContent = 'إخفاء';
    const box = detailRowEl.querySelector('.order-items-box');
    box.innerHTML = '<span class="muted">جاري تحميل الأصناف وبيانات الدفع...</span>';

    const { data: items, error } = await db
      .from('order_items')
      .select('*')
      .eq('order_id', orderObj.id);

    const paymentInfoLines = [];
    if (orderObj.payment_reference) {
      paymentInfoLines.push(`مرجع التحويل: <strong>${escapeHtml(orderObj.payment_reference)}</strong>`);
    }
    if (orderObj.payment_proof_url) {
      paymentInfoLines.push(
        `إثبات التحويل: <a href="${escapeHtml(orderObj.payment_proof_url)}" target="_blank" rel="noopener" style="color:var(--accent);">عرض المرفق</a>`
      );
    }
    if (orderObj.payment_verified_at) {
      paymentInfoLines.push(
        `تاريخ التحقق: ${escapeHtml(new Date(orderObj.payment_verified_at).toLocaleString('ar-EG'))}`
      );
    }
    if (orderObj.address_details) {
      paymentInfoLines.push(`العنوان التفصيلي: ${escapeHtml(orderObj.address_details)}`);
    }
    if (orderObj.notes) {
      paymentInfoLines.push(`ملاحظات: ${escapeHtml(orderObj.notes)}`);
    }

    const metaHtml =
      paymentInfoLines.length > 0
        ? `<div class="muted" style="margin-bottom:8px;line-height:1.7;">${paymentInfoLines.join(' | ')}</div>`
        : '';

    if (error) {
      box.innerHTML = `${metaHtml}<span class="muted">تعذر جلب الأصناف: ${escapeHtml(error.message)}</span>`;
      return;
    }

    if (!items || items.length === 0) {
      box.innerHTML = `${metaHtml}<span class="muted">لا توجد أصناف مسجلة لهذا الطلب.</span>`;
      return;
    }

    const rowsHtml = items
      .map(
        (it) => `
        <li>
          <strong>${escapeHtml(it.product_name || 'ساعة')}</strong> —
          الكمية: <strong>${Number(it.quantity || 1)}</strong> —
          سعر الوحدة: ${Number(it.unit_price || 0).toLocaleString('en-US')} EGP —
          الإجمالي: <strong>${Number(it.line_total || 0).toLocaleString('en-US')} EGP</strong>
        </li>`
      )
      .join('');

    box.innerHTML = `${metaHtml}<ul style="margin:0;padding-right:18px;line-height:1.8;">${rowsHtml}</ul>`;
  }

  async function loadOrdersAndCustomers() {
    const { data: orders } = await db.from('orders').select('*').order('id', { ascending: false });
    const list = orders || [];

    const totalSales = list.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    if ($('statSales')) $('statSales').textContent = totalSales.toLocaleString('en-US') + ' EGP';
    if ($('statOrders')) $('statOrders').textContent = list.length;

    const ordersBody = $('ordersTableBody');
    if (ordersBody) {
      ordersBody.innerHTML = list
        .map((o) => {
          const payStatus = o.payment_status || 'pending';
          return `
          <tr>
            <td>${escapeHtml(o.order_number || o.id)}</td>
            <td>${escapeHtml(o.customer_name || '')}<div class="muted">${escapeHtml(o.customer_phone || '')}</div></td>
            <td>${escapeHtml(o.governorate || '')} - ${escapeHtml(o.city || '')}</td>
            <td>${Number(o.total_amount || 0).toLocaleString('en-US')} EGP</td>
            <td>${escapeHtml(formatPaymentMethodLabel(o.payment_method))}</td>
            <td>
              <div>${escapeHtml(formatPaymentStatusLabel(payStatus))}</div>
              <select class="pay-select" data-order-id="${escapeHtml(o.id)}" style="padding:4px 6px;font-size:12px;margin-top:4px;">
                <option value="pending" ${payStatus === 'pending' ? 'selected' : ''}>في انتظار الدفع (pending)</option>
                <option value="awaiting_verification" ${payStatus === 'awaiting_verification' ? 'selected' : ''}>قيد المراجعة (awaiting_verification)</option>
                <option value="paid" ${payStatus === 'paid' ? 'selected' : ''}>مدفوع (paid)</option>
                <option value="rejected" ${payStatus === 'rejected' || payStatus === 'failed' ? 'selected' : ''}>مرفوض (rejected)</option>
                <option value="refunded" ${payStatus === 'refunded' ? 'selected' : ''}>مسترد (refunded)</option>
              </select>
            </td>
            <td>${escapeHtml(o.shipping_status || 'pending')}</td>
            <td>
              <div class="row-actions">
                <button type="button" class="small secondary toggle-items-btn" data-order-id="${escapeHtml(o.id)}">الأصناف</button>
                <select class="ship-select" data-order-id="${escapeHtml(o.id)}" style="padding:4px 6px;font-size:12px;width:auto;">
                  <option value="pending" ${o.shipping_status === 'pending' ? 'selected' : ''}>pending</option>
                  <option value="shipped" ${o.shipping_status === 'shipped' ? 'selected' : ''}>shipped</option>
                  <option value="delivered" ${o.shipping_status === 'delivered' ? 'selected' : ''}>delivered</option>
                  <option value="cancelled" ${o.shipping_status === 'cancelled' ? 'selected' : ''}>cancelled</option>
                </select>
                <button
                  type="button"
                  class="small danger del-order-btn"
                  data-order-id="${escapeHtml(o.id)}"
                  data-order-label="${escapeHtml(o.order_number || o.customer_name || o.id)}"
                >حذف</button>
              </div>
            </td>
          </tr>
          <tr class="order-detail-row hidden" data-detail-for="${escapeHtml(o.id)}">
            <td colspan="8">
              <div class="order-items-box"></div>
            </td>
          </tr>`;
        })
        .join('');

      ordersBody.querySelectorAll('.toggle-items-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const oid = btn.dataset.orderId;
          const orderObj = list.find((item) => String(item.id) === String(oid));
          const detailRow = ordersBody.querySelector(`.order-detail-row[data-detail-for="${CSS.escape(oid)}"]`);
          if (orderObj && detailRow) toggleOrderItemsRow(orderObj, detailRow, btn);
        });
      });

      ordersBody.querySelectorAll('.pay-select').forEach((sel) => {
        sel.addEventListener('change', async () => {
          const nextStatus = sel.value;
          const updatePayload = {
            payment_status: nextStatus,
            payment_verified_at: nextStatus === 'paid' ? new Date().toISOString() : null
          };
          const { error } = await db
            .from('orders')
            .update(updatePayload)
            .eq('id', sel.dataset.orderId);
          if (error) {
            showNotice('فشل تحديث حالة الدفع: ' + error.message, true);
          } else {
            await loadOrdersAndCustomers();
            showNotice('تم تحديث حالة الدفع بنجاح.', false);
          }
        });
      });

      ordersBody.querySelectorAll('.ship-select').forEach((sel) => {
        sel.addEventListener('change', async () => {
          const { error } = await db
            .from('orders')
            .update({ shipping_status: sel.value })
            .eq('id', sel.dataset.orderId);
          if (error) showNotice('فشل تحديث حالة الشحن: ' + error.message, true);
          else showNotice('تم تحديث حالة الشحن.', false);
        });
      });

      ordersBody.querySelectorAll('.del-order-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          deleteSingleOrder(btn.dataset.orderId, btn.dataset.orderLabel, btn);
        });
      });
    }

    const uniqueCustomers = new Map();
    list.forEach((o) => {
      const key = o.customer_phone || o.customer_name;
      if (key && !uniqueCustomers.has(key)) {
        uniqueCustomers.set(key, {
          name: o.customer_name || 'عميل',
          phone: o.customer_phone || '-',
          date: o.created_at ? new Date(o.created_at).toLocaleDateString('ar-EG') : '-'
        });
      }
    });

    if ($('statCustomers')) $('statCustomers').textContent = uniqueCustomers.size;
    const custBody = $('customersTableBody');
    if (custBody) {
      custBody.innerHTML = Array.from(uniqueCustomers.values())
        .map(
          (c) => `
          <tr>
            <td>${escapeHtml(c.name)}</td>
            <td>${escapeHtml(c.phone)}</td>
            <td>عميل</td>
            <td>${escapeHtml(c.date)}</td>
          </tr>`
        )
        .join('');
    }
  }

  async function refreshAllData() {
    await Promise.all([loadSettings(), loadProducts(), loadOrdersAndCustomers()]);
  }

  checkSessionAndInit();
})();
