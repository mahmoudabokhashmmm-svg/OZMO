const SUPABASE_URL = "https://phgkvxzehqcntdkbmica.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBoZ2t2eHplaHFjbnRka2JtaWNhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzM3MjEsImV4cCI6MjA4OTUwOTcyMX0.f6cI2V5j4462Y_aT1J79092229b31196215c2551b2c";
const SALES_RESET_KEY = "ozmo_sales_reset_offset";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const loginScreen = document.getElementById("loginScreen");
const adminApp = document.getElementById("adminApp");
const loginForm = document.getElementById("loginForm");
const loginMsg = document.getElementById("loginMsg");
const logoutBtn = document.getElementById("logoutBtn");
const globalNotice = document.getElementById("globalNotice");

let cachedProducts = [];
let cachedOrders = [];
let cachedCustomers = [];
let rawSalesTotal = 0;

function showNotice(text, isError = false) {
  if (!globalNotice) return;
  globalNotice.textContent = text;
  globalNotice.className = isError ? "msg err" : "msg ok";
  globalNotice.classList.remove("hidden");
  clearTimeout(showNotice._timer);
  showNotice._timer = setTimeout(() => {
    globalNotice.classList.add("hidden");
  }, 3500);
}

function getSalesResetOffset() {
  const saved = localStorage.getItem(SALES_RESET_KEY);
  const num = Number(saved);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function renderSalesStat() {
  const statSalesEl = document.getElementById("statSales");
  if (!statSalesEl) return;

  const offset = getSalesResetOffset();
  const displayTotal = Math.max(0, rawSalesTotal - offset);
  statSalesEl.textContent = `${displayTotal.toLocaleString("en-US")} EGP`;
}

function bindSalesActionButtons() {
  const resetBtn = document.getElementById("resetSalesBtn");
  const restoreBtn = document.getElementById("restoreSalesBtn");

  if (resetBtn && !resetBtn.dataset.ozmoBound) {
    resetBtn.dataset.ozmoBound = "1";
    resetBtn.addEventListener("click", (e) => {
      e.preventDefault();
      localStorage.setItem(SALES_RESET_KEY, String(rawSalesTotal));
      renderSalesStat();
      showNotice("تم تصفير عرض إجمالي المبيعات.");
    });
  }

  if (restoreBtn && !restoreBtn.dataset.ozmoBound) {
    restoreBtn.dataset.ozmoBound = "1";
    restoreBtn.addEventListener("click", (e) => {
      e.preventDefault();
      localStorage.removeItem(SALES_RESET_KEY);
      renderSalesStat();
      showNotice("تمت استعادة إجمالي المبيعات الفعلي.");
    });
  }
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("hidden", panel.id !== `tab-${tabName}`);
  });
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle("secondary", !active);
  });
}

async function ensureAdmin(user) {
  if (!user) return false;
  const { data, error } = await sb
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (error || !data) return false;
  return data.role === "admin";
}

function renderDashboard() {
  rawSalesTotal = cachedOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
  renderSalesStat();
  bindSalesActionButtons();

  document.getElementById("statOrders").textContent = String(cachedOrders.length);
  document.getElementById("statCustomers").textContent = String(cachedCustomers.length);

  const lowStockCount = cachedProducts.filter((p) => (Number(p.stock) || 0) <= 3).length;
  document.getElementById("statLowStock").textContent = String(lowStockCount);

  const activeCount = cachedProducts.filter((p) => Boolean(p.is_active)).length;
  document.getElementById("statActiveProducts").textContent =
    `إجمالي المنتجات: ${cachedProducts.length} | المنتجات النشطة: ${activeCount}`;
}

function renderProducts() {
  const tbody = document.getElementById("productsTableBody");
  tbody.innerHTML = "";

  cachedProducts.forEach((prod) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${prod.name || "-"}</strong><div class="muted">${prod.category || ""}</div></td>
      <td>${Number(prod.price || 0).toLocaleString("en-US")} EGP</td>
      <td>${Number(prod.stock || 0)}</td>
      <td>${prod.is_active ? "نشط" : "متوقف"}</td>
      <td>
        <div class="row-actions">
          <button type="button" class="small secondary edit-prod-btn" data-id="${prod.id}">تعديل</button>
          <button type="button" class="small danger del-prod-btn" data-id="${prod.id}">حذف</button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll(".edit-prod-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prod = cachedProducts.find((p) => String(p.id) === String(btn.dataset.id));
      if (!prod) return;
      document.getElementById("productFormTitle").textContent = "تعديل منتج";
      document.getElementById("prodId").value = prod.id;
      document.getElementById("prodName").value = prod.name || "";
      document.getElementById("prodCategory").value = prod.category || "";
      document.getElementById("prodPrice").value = prod.price ?? "";
      document.getElementById("prodComparePrice").value = prod.compare_at_price ?? "";
      document.getElementById("prodStock").value = prod.stock ?? 0;
      document.getElementById("prodImage").value = prod.image_url || "";
      document.getElementById("prodDesc").value = prod.description || "";
      document.getElementById("prodActive").checked = Boolean(prod.is_active);
      switchTab("products");
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  tbody.querySelectorAll(".del-prod-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("هل أنت متأكد من حذف هذا المنتج؟")) return;
      const { error } = await sb.from("products").delete().eq("id", btn.dataset.id);
      if (error) {
        showNotice("تعذر حذف المنتج: " + error.message, true);
        return;
      }
      showNotice("تم حذف المنتج.");
      await loadAllData();
    });
  });
}

function renderOrders() {
  const tbody = document.getElementById("ordersTableBody");
  tbody.innerHTML = "";

  cachedOrders.forEach((order) => {
    const tr = document.createElement("tr");
    const shipVal = order.shipping_status || "pending";
    tr.innerHTML = `
      <td>#${String(order.id).slice(0, 8)}</td>
      <td>${order.customer_name || "-"}<div class="muted">${order.customer_phone || ""}</div></td>
      <td>${order.governorate || "-"} / ${order.city || "-"}</td>
      <td>${Number(order.total_amount || 0).toLocaleString("en-US")} EGP</td>
      <td>${order.payment_method || "cod"} (${order.payment_status || "pending"})</td>
      <td>
        <select class="ship-select" data-id="${order.id}">
          <option value="pending" ${shipVal === "pending" ? "selected" : ""}>pending</option>
          <option value="processing" ${shipVal === "processing" ? "selected" : ""}>processing</option>
          <option value="shipped" ${shipVal === "shipped" ? "selected" : ""}>shipped</option>
          <option value="delivered" ${shipVal === "delivered" ? "selected" : ""}>delivered</option>
          <option value="cancelled" ${shipVal === "cancelled" ? "selected" : ""}>cancelled</option>
        </select>
      </td>
      <td>
        <div class="row-actions">
          <button type="button" class="small save-ship-btn" data-id="${order.id}">حفظ</button>
          <button type="button" class="small danger del-order-btn" data-id="${order.id}">حذف</button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll(".save-ship-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.id;
      const select = tbody.querySelector(`.ship-select[data-id="${id}"]`);
      const nextStatus = select ? select.value : "pending";
      const { error } = await sb
        .from("orders")
        .update({ shipping_status: nextStatus })
        .eq("id", id);

      if (error) {
        showNotice("تعذر تحديث حالة الطلب: " + error.message, true);
        return;
      }
      showNotice("تم تحديث حالة الشحن.");
      await loadAllData();
    });
  });

  tbody.querySelectorAll(".del-order-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("حذف هذا الطلب نهائيًا؟")) return;
      const { error } = await sb.from("orders").delete().eq("id", btn.dataset.id);
      if (error) {
        showNotice("تعذر حذف الطلب: " + error.message, true);
        return;
      }
      showNotice("تم حذف الطلب.");
      await loadAllData();
    });
  });
}

function renderCustomers() {
  const tbody = document.getElementById("customersTableBody");
  tbody.innerHTML = "";

  cachedCustomers.forEach((cust) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${cust.full_name || "-"}</td>
      <td>${cust.phone || "-"}</td>
      <td>${cust.role || "customer"}</td>
      <td>${cust.created_at ? new Date(cust.created_at).toLocaleDateString("ar-EG") : "-"}</td>
    `;
    tbody.appendChild(tr);
  });
}

async function loadSettings() {
  const { data } = await sb
    .from("store_settings")
    .select("*")
    .eq("id", 1)
    .single();

  if (!data) return;
  if (data.store_name) document.getElementById("setStoreName").value = data.store_name;
  if (data.shipping_fee !== undefined && data.shipping_fee !== null) {
    document.getElementById("setShippingDefault").value = data.shipping_fee;
  }
  if (data.support_phone) document.getElementById("setSupportPhone").value = data.support_phone;
  if (data.transfer_number) document.getElementById("setTransferNumber").value = data.transfer_number;
}

async function loadAllData() {
  const [prodsRes, ordersRes, custsRes] = await Promise.all([
    sb.from("products").select("*").order("created_at", { ascending: false }),
    sb.from("orders").select("*").order("created_at", { ascending: false }),
    sb.from("profiles").select("*").order("created_at", { ascending: false })
  ]);

  cachedProducts = prodsRes.data || [];
  cachedOrders = ordersRes.data || [];
  cachedCustomers = custsRes.data || [];

  renderDashboard();
  renderProducts();
  renderOrders();
  renderCustomers();
  await loadSettings();
}

function resetProductForm() {
  document.getElementById("productFormTitle").textContent = "إضافة منتج جديد";
  document.getElementById("prodId").value = "";
  document.getElementById("productForm").reset();
  document.getElementById("prodStock").value = 10;
  document.getElementById("prodActive").checked = true;
}

document.getElementById("productForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("prodId").value.trim();
  const payload = {
    name: document.getElementById("prodName").value.trim(),
    category: document.getElementById("prodCategory").value.trim() || null,
    price: Number(document.getElementById("prodPrice").value),
    compare_at_price: document.getElementById("prodComparePrice").value
      ? Number(document.getElementById("prodComparePrice").value)
      : null,
    stock: Number(document.getElementById("prodStock").value),
    image_url: document.getElementById("prodImage").value.trim() || null,
    description: document.getElementById("prodDesc").value.trim() || null,
    is_active: document.getElementById("prodActive").checked
  };

  const res = id
    ? await sb.from("products").update(payload).eq("id", id)
    : await sb.from("products").insert(payload);

  if (res.error) {
    showNotice("تعذر حفظ المنتج: " + res.error.message, true);
    return;
  }

  showNotice("تم حفظ المنتج بنجاح.");
  resetProductForm();
  await loadAllData();
});

document.getElementById("resetProductForm").addEventListener("click", resetProductForm);

document.getElementById("settingsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    id: 1,
    store_name: document.getElementById("setStoreName").value.trim() || "OZMO",
    shipping_fee: Number(document.getElementById("setShippingDefault").value) || 150,
    support_phone: document.getElementById("setSupportPhone").value.trim(),
    transfer_number: document.getElementById("setTransferNumber").value.trim()
  };

  const { error } = await sb.from("store_settings").upsert(payload);
  if (error) {
    showNotice("تعذر حفظ الإعدادات: " + error.message, true);
    return;
  }
  showNotice("تم حفظ إعدادات المتجر.");
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginMsg.classList.add("hidden");

  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    loginMsg.textContent = error.message || "بيانات الدخول غير صحيحة.";
    loginMsg.classList.remove("hidden");
    return;
  }

  const isAdmin = await ensureAdmin(data.user);
  if (!isAdmin) {
    await sb.auth.signOut();
    loginMsg.textContent = "هذا الحساب لا يملك صلاحية Admin.";
    loginMsg.classList.remove("hidden");
    return;
  }

  loginScreen.classList.add("hidden");
  adminApp.classList.remove("hidden");
  await loadAllData();
});

logoutBtn.addEventListener("click", async () => {
  await sb.auth.signOut();
  adminApp.classList.add("hidden");
  loginScreen.classList.remove("hidden");
});

(async function init() {
  bindSalesActionButtons();
  const { data } = await sb.auth.getSession();
  const user = data?.session?.user;
  if (user && (await ensureAdmin(user))) {
    loginScreen.classList.add("hidden");
    adminApp.classList.remove("hidden");
    await loadAllData();
  }
})();
