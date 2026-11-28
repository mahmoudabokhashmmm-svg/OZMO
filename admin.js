<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>OZMO — لوحة التحكم</title>
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>
  <style>
    * { box-sizing: border-box; font-family: Tahoma, Arial, sans-serif; }
    body { margin: 0; background: #0f1318; color: #f3f5f7; padding: 16px; }
    .hidden { display: none !important; }
    .card { background: #171d24; border: 1px solid #28323e; border-radius: 10px; padding: 16px; margin-bottom: 14px; }
    .login-box { max-width: 400px; margin: 48px auto; }
    h1, h2, h3 { margin-top: 0; }
    label { display: block; margin: 10px 0 4px; font-size: 14px; color: #cfd7e0; }
    input, select, textarea { width: 100%; padding: 10px; border-radius: 7px; border: 1px solid #33404f; background: #0f1318; color: #fff; }
    button { cursor: pointer; border: none; border-radius: 7px; padding: 10px 14px; background: #d4af37; color: #111; font-weight: bold; }
    button.secondary { background: #26303c; color: #eef2f6; }
    button.danger { background: #9b2c2c; color: #fff; }
    button.small { padding: 6px 10px; font-size: 13px; }
    .topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 14px; }
    .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }
    .stat { background: #12171d; border: 1px solid #252f3a; border-radius: 8px; padding: 12px; }
    .stat-val { font-size: 20px; font-weight: bold; margin-top: 6px; color: #f0cf65; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border-bottom: 1px solid #26303b; padding: 8px; text-align: right; font-size: 14px; vertical-align: middle; }
    .row-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .msg { padding: 10px 12px; border-radius: 8px; margin-bottom: 12px; font-size: 14px; }
    .msg.ok { background: #163826; border: 1px solid #276749; color: #9ae6b4; }
    .msg.err { background: #3b191d; border: 1px solid #9b2c2c; color: #feb2b2; }
    .muted { color: #9aa6b2; font-size: 12px; }
    .check-row { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
    .check-row input { width: auto; }
  </style>
</head>
<body>
  <div id="loginScreen" class="card login-box">
    <h2>OZMO ADMIN</h2>
    <p class="muted">تسجيل الدخول المخصص لإدارة المتجر (يتطلب صلاحية Admin).</p>
    <div id="loginMsg" class="msg err hidden"></div>
    <form id="loginForm">
      <label for="loginEmail">البريد الإلكتروني</label>
      <input id="loginEmail" type="email" required autocomplete="username" />
      <label for="loginPassword">كلمة المرور</label>
      <input id="loginPassword" type="password" required autocomplete="current-password" />
      <div style="margin-top: 14px;">
        <button id="loginSubmitBtn" type="submit" style="width: 100%;">تسجيل الدخول</button>
      </div>
    </form>
  </div>

  <div id="adminApp" class="hidden">
    <div class="topbar">
      <div>
        <h1>لوحة تحكم OZMO</h1>
        <span class="muted">إدارة المنتجات والطلبات والعملاء والإعدادات</span>
      </div>
      <button id="logoutBtn" type="button" class="secondary">تسجيل الخروج</button>
    </div>

    <div id="globalNotice" class="msg hidden"></div>

    <div class="tabs">
      <button type="button" class="tab-btn" data-tab="dashboard">Dashboard</button>
      <button type="button" class="tab-btn secondary" data-tab="products">Products</button>
      <button type="button" class="tab-btn secondary" data-tab="orders">Orders</button>
      <button type="button" class="tab-btn secondary" data-tab="customers">Customers</button>
      <button type="button" class="tab-btn secondary" data-tab="settings">Settings</button>
    </div>

    <section id="tab-dashboard" class="tab-panel card">
      <h2>الإحصائيات العامة</h2>
      <div class="grid">
        <div class="stat">
          <div class="muted">إجمالي المبيعات</div>
          <div id="statSales" class="stat-val">0 EGP</div>
        </div>
        <div class="stat">
          <div class="muted">عدد الطلبات</div>
          <div id="statOrders" class="stat-val">0</div>
        </div>
        <div class="stat">
          <div class="muted">عدد العملاء</div>
          <div id="statCustomers" class="stat-val">0</div>
        </div>
        <div class="stat">
          <div class="muted">مخزون منخفض (≤ 3)</div>
          <div id="statLowStock" class="stat-val">0</div>
        </div>
      </div>
      <p id="statActiveProducts" class="muted" style="margin-top: 12px;"></p>
    </section>

    <section id="tab-products" class="tab-panel card hidden">
      <h2 id="productFormTitle">إضافة منتج جديد</h2>
      <form id="productForm">
        <input id="prodId" type="hidden" />
        <label for="prodName">اسم المنتج</label>
        <input id="prodName" type="text" required />
        <label for="prodCategory">التصنيف</label>
        <input id="prodCategory" type="text" />
        <label for="prodPrice">السعر (EGP)</label>
        <input id="prodPrice" type="number" step="0.01" min="0" required />
        <label for="prodComparePrice">السعر قبل الخصم (اختياري)</label>
        <input id="prodComparePrice" type="number" step="0.01" min="0" />
        <label for="prodStock">الكمية في المخزون</label>
        <input id="prodStock" type="number" min="0" required />
        <label for="prodImage">رابط الصورة (اختياري)</label>
        <input id="prodImage" type="text" />
        <label for="prodDesc">الوصف (اختياري)</label>
        <textarea id="prodDesc" rows="2"></textarea>
        <div class="check-row">
          <input id="prodActive" type="checkbox" checked />
          <label for="prodActive" style="margin: 0;">منتج نشط ظاهر في المتجر</label>
        </div>
        <div class="row-actions" style="margin-top: 14px;">
          <button type="submit">حفظ المنتج</button>
          <button type="button" id="resetProductForm" class="secondary">تفريغ النموذج</button>
        </div>
      </form>

      <h3 style="margin-top: 22px;">قائمة المنتجات</h3>
      <div style="overflow-x: auto;">
        <table>
          <thead>
            <tr>
              <th>المنتج</th>
              <th>السعر</th>
              <th>المخزون</th>
              <th>الحالة</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody id="productsTableBody"></tbody>
        </table>
      </div>
    </section>

    <section id="tab-orders" class="tab-panel card hidden">
      <h2>الطلبات</h2>
      <div style="overflow-x: auto;">
        <table>
          <thead>
            <tr>
              <th>رقم</th>
              <th>العميل</th>
              <th>العنوان</th>
              <th>الإجمالي</th>
              <th>الدفع</th>
              <th>حالة الشحن</th>
              <th>تحديث</th>
            </tr>
          </thead>
          <tbody id="ordersTableBody"></tbody>
        </table>
      </div>
    </section>

    <section id="tab-customers" class="tab-panel card hidden">
      <h2>العملاء والحسابات</h2>
      <div style="overflow-x: auto;">
        <table>
          <thead>
            <tr>
              <th>الاسم</th>
              <th>الهاتف</th>
              <th>الدور</th>
              <th>تاريخ التسجيل</th>
            </tr>
          </thead>
          <tbody id="customersTableBody"></tbody>
        </table>
      </div>
    </section>

    <section id="tab-settings" class="tab-panel card hidden">
      <h2>إعدادات المتجر</h2>
      <form id="settingsForm">
        <label for="setStoreName">اسم المتجر</label>
        <input id="setStoreName" type="text" value="OZMO" required />

        <label for="setShippingDefault">رسوم الشحن الافتراضية (EGP)</label>
        <input id="setShippingDefault" type="number" min="0" value="150" required />

        <label for="setSupportPhone">رقم واتساب الطلبات والصور (مثال: 0100 582 3798)</label>
        <input id="setSupportPhone" type="text" value="0100 582 3798" required />

        <label for="setTransferNumber">رقم تحويل الأموال (InstaPay / محفظة إلكترونية)</label>
        <input id="setTransferNumber" type="text" value="01010143989" required />

        <div class="check-row">
          <input id="setCodEnabled" type="checkbox" checked />
          <label for="setCodEnabled" style="margin: 0;">تفعيل الدفع عند الاستلام (COD)</label>
        </div>
        <div class="check-row">
          <input id="setInstapayEnabled" type="checkbox" checked />
          <label for="setInstapayEnabled" style="margin: 0;">تفعيل InstaPay</label>
        </div>
        <div style="margin-top: 14px;">
          <button type="submit">حفظ الإعدادات</button>
        </div>
      </form>
    </section>
  </div>

  <script src="./admin.js?v=3"></script>
</body>
</html>
