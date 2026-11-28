const SUPABASE_URL = "https://phgkvxzehqcntdkbmica.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_3x722HC1dDuSEJFdfpB2Kw_N08eivN0";

const loginScreen = document.getElementById("loginScreen");
const adminApp = document.getElementById("adminApp");
const loginForm = document.getElementById("loginForm");
const loginMsg = document.getElementById("loginMsg");
const logoutBtn = document.getElementById("logoutBtn");
const globalNotice = document.getElementById("globalNotice");

function showNotice(text, isError = false) {
  if (!globalNotice) return;
  globalNotice.textContent = text;
  globalNotice.className = isError ? "msg err" : "msg ok";
  globalNotice.classList.remove("hidden");
}

function showLoginError(text) {
  if (!loginMsg) {
    alert(text);
    return;
  }
  loginMsg.textContent = text;
  loginMsg.classList.remove("hidden");
}

const supabaseClient = (window.supabase && typeof window.supabase.createClient === "function")
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false
      }
    })
  : null;

let isLoadingAdmin = false;

async function isCurrentUserAdmin(userId) {
  if (!supabaseClient || !userId) return false;
  const { data, error } = await supabaseClient
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) return false;
  return data.role === "admin";
}

async function openAdminPanel() {
  loginMsg.classList.add("hidden");
  loginScreen.classList.add("hidden");
  adminApp.classList.remove("hidden");
  await loadSettings();
  await refreshAllData();
}

async function checkSessionOnce() {
  if (!supabaseClient || isLoadingAdmin) return;
  isLoadingAdmin = true;
  try {
    const { data } = await supabaseClient.auth.getSession();
    const session = data && data.session;
    if (!session || !session.user) {
      adminApp.classList.add("hidden");
      loginScreen.classList.remove("hidden");
      return;
    }

    const allowed = await isCurrentUserAdmin(session.user.id);
    if (!allowed) {
      await supabaseClient.auth.signOut();
      adminApp.classList.add("hidden");
      loginScreen.classList.remove("hidden");
      showLoginError("هذا الحساب لا يملك صلاحية Admin.");
      return;
    }

    await openAdminPanel();
  } finally {
    isLoadingAdmin = false;
  }
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!supabaseClient) {
    showLoginError("تعذر تحميل Supabase. جرّب تحديث الصفحة.");
    return;
  }
  loginMsg.classList.add("hidden");
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  if (!email || password.length < 6) {
    showLoginError("أدخل بريدًا إلكترونيًا صحيحًا وكلمة مرور صالحة.");
    return;
  }

  const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error || !data || !data.session || !data.session.user) {
    showLoginError(error?.message || "بيانات الدخول غير صحيحة.");
    return;
  }

  const allowed = await isCurrentUserAdmin(data.session.user.id);
  if (!allowed) {
    await supabaseClient.auth.signOut();
    showLoginError("هذا الحساب لا يملك صلاحية Admin.");
    return;
  }

  await openAdminPanel();
});

logoutBtn.addEventListener("click", async () => {
  if (supabaseClient) await supabaseClient.auth.signOut();
  adminApp.classList.add("hidden");
  loginScreen.classList.remove("hidden");
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.add("secondary"));
    btn.classList.remove("secondary");
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("hidden", panel.id !== `tab-${target}`);
    });
  });
});

async function refreshAllData() {
  if (!supabaseClient) return;
  try {
    const [productsRes, ordersRes, profilesRes] = await Promise.all([
      supabaseClient.from("products").select("*").order("created_at", { ascending: false }),
      supabaseClient.from("orders").select("*").order("created_at", { ascending: false }),
      supabaseClient.from("profiles").select("*")
    ]);

    const products = productsRes.data || [];
    const orders = ordersRes.data || [];
    const profiles = profilesRes.data || [];

    renderDashboard(products, orders, profiles);
    renderProducts(products);
    renderOrders(orders);
    renderCustomers(profiles);
  } catch (_) {
    showNotice("حدث خطأ أثناء تحميل البيانات.", true);
  }
}

function renderDashboard(products, orders, profiles) {
  const totalSales = orders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const lowStock = products.filter((p) => Number(p.stock ?? 0) <= 3).length;
  const activeCount = products.filter((p) => p.is_active !== false).length;

  document.getElementById("statSales").textContent = `${totalSales.toLocaleString("ar-EG")} EGP`;
  document.getElementById("statOrders").textContent = String(orders.length);
  document.getElementById("statCustomers").textContent = String(profiles.length);
  document.getElementById("statLowStock").textContent = String(lowStock);
  document.getElementById("statActiveProducts").textContent =
    `المنتجات النشطة: ${activeCount} من إجمالي ${products.length} منتج.`;
}

function renderProducts(products) {
  const tbody = document.getElementById("productsTableBody");
  tbody.innerHTML = "";

  products.forEach((p) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(p.name || "")}</td>
      <td>${Number(p.price || 0).toLocaleString("ar-EG")} EGP</td>
      <td>${Number(p.stock ?? 0)}</td>
      <td>${p.is_active !== false ? "نشط" : "مخفي"}</td>
      <td class="row-actions">
        <button type="button" class="small secondary" data-edit="${escapeHtml(p.id)}">تعديل</button>
        <button type="button" class="small danger" data-del="${escapeHtml(p.id)}">حذف</button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prod = products.find((item) => String(item.id) === String(btn.dataset.edit));
      if (!prod) return;
      document.getElementById("productFormTitle").textContent = "تعديل منتج";
      document.getElementById("prodId").value = prod.id;
      document.getElementById("prodName").value = prod.name || "";
      document.getElementById("prodCategory").value = prod.category || "";
      document.getElementById("prodPrice").value = prod.price ?? 0;
      document.getElementById("prodComparePrice").value = prod.compare_at_price ?? "";
      document.getElementById("prodStock").value = prod.stock ?? 0;
      document.getElementById("prodImage").value = prod.image_url || "";
      document.getElementById("prodDesc").value = prod.description || "";
      document.getElementById("prodActive").checked = prod.is_active !== false;
    });
  });

  tbody.querySelectorAll("[data-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("هل أنت متأكد من حذف هذا المنتج؟")) return;
      const { error } = await supabaseClient.from("products").delete().eq("id", btn.dataset.del);
      if (error) {
        showNotice("تعذر حذف المنتج.", true);
        return;
      }
      showNotice("تم حذف المنتج.");
      await refreshAllData();
    });
  });
}

document.getElementById("resetProductForm").addEventListener("click", resetProductForm);
function resetProductForm() {
  document.getElementById("productFormTitle").textContent = "إضافة منتج جديد";
  document.getElementById("productForm").reset();
  document.getElementById("prodId").value = "";
  document.getElementById("prodActive").checked = true;
}

document.getElementById("productForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!supabaseClient) return;
  const id = document.getElementById("prodId").value.trim();
  const priceVal = Number(document.getElementById("prodPrice").value || 0);
  const stockVal = Math.max(0, Math.floor(Number(document.getElementById("prodStock").value || 0)));
  const compareVal = document.getElementById("prodComparePrice").value
    ? Number(document.getElementById("prodComparePrice").value)
    : null;

  if (priceVal < 0 || (compareVal !== null && compareVal < 0)) {
    showNotice("السعر لا يمكن أن يكون سالبًا.", true);
    return;
  }

  const payload = {
    name: document.getElementById("prodName").value.trim().slice(0, 120),
    category: document.getElementById("prodCategory").value.trim().slice(0, 60) || null,
    price: priceVal,
    compare_at_price: compareVal,
    stock: stockVal,
    image_url: document.getElementById("prodImage").value.trim().slice(0, 300) || null,
    description: document.getElementById("prodDesc").value.trim().slice(0, 500) || null,
    is_active: document.getElementById("prodActive").checked
  };

  const query = id
    ? supabaseClient.from("products").update(payload).eq("id", id)
    : supabaseClient.from("products").insert([payload]);

  const { error } = await query;
  if (error) {
    showNotice("تعذر حفظ بيانات المنتج.", true);
    return;
  }
  showNotice("تم حفظ المنتج بنجاح.");
  resetProductForm();
  await refreshAllData();
});

const ALLOWED_SHIP_STATUSES = new Set(["pending", "confirmed", "shipped", "delivered", "cancelled"]);

function renderOrders(orders) {
  const tbody = document.getElementById("ordersTableBody");
  tbody.innerHTML = "";

  orders.forEach((o) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(String(o.id || "").slice(0, 8))}</td>
      <td>${escapeHtml(o.customer_name || "")}<br><span class="muted">${escapeHtml(o.customer_phone || "")}</span></td>
      <td>${escapeHtml(o.governorate || "")} - ${escapeHtml(o.city || "")}</td>
      <td>${Number(o.total_amount || 0).toLocaleString("ar-EG")} EGP</td>
      <td>${escapeHtml(o.payment_method || "")} (${escapeHtml(o.payment_status || "pending")})</td>
      <td>
        <select data-ship="${escapeHtml(o.id)}">
          <option value="pending" ${o.shipping_status === "pending" ? "selected" : ""}>قيد الانتظار</option>
          <option value="confirmed" ${o.shipping_status === "confirmed" ? "selected" : ""}>مؤكد</option>
          <option value="shipped" ${o.shipping_status === "shipped" ? "selected" : ""}>تم الشحن</option>
          <option value="delivered" ${o.shipping_status === "delivered" ? "selected" : ""}>تم التسليم</option>
          <option value="cancelled" ${o.shipping_status === "cancelled" ? "selected" : ""}>ملغي</option>
        </select>
      </td>
      <td><button type="button" class="small" data-save-order="${escapeHtml(o.id)}">حفظ</button></td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll("[data-save-order]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const orderId = btn.dataset.saveOrder;
      const selectEl = tbody.querySelector(`[data-ship="${orderId}"]`);
      const nextStatus = selectEl ? selectEl.value : "pending";
      if (!ALLOWED_SHIP_STATUSES.has(nextStatus)) {
        showNotice("حالة شحن غير صالحة.", true);
        return;
      }
      const { error } = await supabaseClient
        .from("orders")
        .update({ shipping_status: nextStatus })
        .eq("id", orderId);
      if (error) {
        showNotice("تعذر تحديث حالة الطلب.", true);
        return;
      }
      showNotice("تم تحديث حالة الطلب.");
      await refreshAllData();
    });
  });
}

function renderCustomers(profiles) {
  const tbody = document.getElementById("customersTableBody");
  tbody.innerHTML = "";
  profiles.forEach((p) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(p.full_name || "—")}</td>
      <td>${escapeHtml(p.phone || "—")}</td>
      <td>${escapeHtml(p.role || "customer")}</td>
      <td>${p.created_at ? new Date(p.created_at).toLocaleDateString("ar-EG") : "—"}</td>
    `;
    tbody.appendChild(tr);
  });
}

const SETTINGS_KEY = "ozmo_admin_settings_v1";

function normalizeWaDigits(rawPhone) {
  let digits = String(rawPhone || "").replace(/\D+/g, "");
  if (!digits) return "201005823798";
  if (digits.startsWith("0")) digits = "2" + digits;
  return digits.slice(0, 15);
}

function sanitizePhoneDisplay(rawPhone) {
  const cleaned = String(rawPhone || "").replace(/[^\d+\s-]/g, "").trim().slice(0, 25);
  return cleaned || "0100 582 3798";
}

function sanitizeTransferNumber(rawNum) {
  const cleaned = String(rawNum || "").replace(/[^\d+\s-]/g, "").trim().slice(0, 25);
  return cleaned || "01010143989";
}

async function loadSettings() {
  try {
    if (supabaseClient) {
      const { data, error } = await supabaseClient
        .from("store_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle();

      if (!error && data) {
        document.getElementById("setStoreName").value = data.store_name || "OZMO";
        document.getElementById("setShippingDefault").value = data.shipping_fee ?? 150;
        document.getElementById("setSupportPhone").value = data.whatsapp_display || "0100 582 3798";
        const trEl = document.getElementById("setTransferNumber");
        if (trEl) trEl.value = data.transfer_number || "01010143989";
        return;
      }
    }
  } catch (_) {}
}

document.getElementById("settingsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const storeName = document.getElementById("setStoreName").value.trim().slice(0, 60) || "OZMO";
  const shippingFee = Math.max(0, Number(document.getElementById("setShippingDefault").value || 0));
  const supportPhoneDisplay = sanitizePhoneDisplay(document.getElementById("setSupportPhone").value);
  const supportWaNumber = normalizeWaDigits(supportPhoneDisplay);
  const trEl = document.getElementById("setTransferNumber");
  const transferNumber = sanitizeTransferNumber(trEl ? trEl.value : "01010143989");

  localStorage.setItem(SETTINGS_KEY, JSON.stringify({
    storeName,
    shippingDefault: shippingFee,
    supportPhone: supportPhoneDisplay,
    transferNumber
  }));

  if (supabaseClient) {
    const { error } = await supabaseClient
      .from("store_settings")
      .upsert([{
        id: 1,
        store_name: storeName,
        whatsapp_number: supportWaNumber,
        whatsapp_display: supportPhoneDisplay,
        transfer_number: transferNumber,
        shipping_fee: shippingFee,
        updated_at: new Date().toISOString()
      }], { onConflict: "id" });

    if (error) {
      showNotice("تعذر حفظ الإعدادات في قاعدة البيانات.", true);
      return;
    }
  }

  showNotice("تم حفظ إعدادات المتجر وتحديثها بأمان.");
});

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

checkSessionOnce();
