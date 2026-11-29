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

  function initSupabase() {
    if (sbClient) return sbClient;
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    return sbClient;
  }

  function cleanDigits(val) {
    return String(val || '').replace(/\D+/g, '');
  }

  function showAdminMessage(msg, isError) {
    let box = document.getElementById('ozmoAdminToast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ozmoAdminToast';
      box.style.cssText = [
        'position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:10000;',
        'max-width:92vw;padding:11px 16px;border-radius:10px;font-size:0.88rem;font-weight:600;',
        'box-shadow:0 12px 30px rgba(0,0,0,0.45);text-align:center;direction:rtl;'
      ].join('');
      document.body.appendChild(box);
    }
    box.textContent = msg;
    box.style.background = isError ? '#7f1d1d' : '#006039';
    box.style.color = '#ffffff';
    box.style.border = isError ? '1px solid #f87171' : '1px solid #c9a75c';
    box.style.display = 'block';
    clearTimeout(box._timer);
    box._timer = setTimeout(() => {
      box.style.display = 'none';
    }, 4500);
  }

  function findLoginElements() {
    const emailInput = document.querySelector(
      'input[type="email"], #adminEmail, #loginEmail, [name="email"]'
    );
    const passwordInput = document.querySelector(
      'input[type="password"], #adminPassword, #loginPassword, [name="password"]'
    );
    const loginBtn = Array.from(document.querySelectorAll('button, input[type="submit"]')).find((el) =>
      /تسجيل الدخول|sign in|login/i.test((el.textContent || el.value || '').trim())
    );
    const form =
      (emailInput && emailInput.closest('form')) ||
      (passwordInput && passwordInput.closest('form')) ||
      (loginBtn && loginBtn.closest('form')) ||
      null;

    return { form, emailInput, passwordInput, loginBtn };
  }

  function revealDashboardAfterAuth() {
    const { form, emailInput, passwordInput, loginBtn } = findLoginElements();
    const loginCard =
      (form && form.closest('section, .card, .panel, .login-box, .auth-box, div')) || form;

    if (loginCard && emailInput && passwordInput) {
      const hasDashboardTabs = Array.from(document.querySelectorAll('button, a')).some((el) =>
        /settings|products|orders|dashboard|تسجيل الخروج/i.test((el.textContent || '').trim())
      );
      if (hasDashboardTabs) {
        loginCard.style.display = 'none';
      }
    }
    if (loginBtn) {
      loginBtn.disabled = false;
    }
  }

  function bindLoginHandler() {
    const { form, emailInput, passwordInput, loginBtn } = findLoginElements();
    if (!emailInput || !passwordInput) return;

    const performLogin = async (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }

      const email = emailInput.value.trim();
      const password = passwordInput.value;

      if (!email || !password) {
        showAdminMessage('من فضلك أدخل البريد الإلكتروني وكلمة المرور.', true);
        return;
      }

      const client = initSupabase();
      if (!client || !client.auth) {
        showAdminMessage('تعذر تهيئة خدمة تسجيل الدخول.', true);
        return;
      }

      if (loginBtn) {
        loginBtn.disabled = true;
      }

      try {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error) {
          showAdminMessage('فشل تسجيل الدخول: ' + error.message, true);
          if (loginBtn) loginBtn.disabled = false;
          return;
        }

        const user = data && data.user;
        const roleMeta =
          (user && (user.app_metadata?.role || user.user_metadata?.role)) || '';

        if (roleMeta && String(roleMeta).toLowerCase() !== 'admin') {
          await client.auth.signOut();
          showAdminMessage('هذا الحساب لا يملك صلاحية Admin.', true);
          if (loginBtn) loginBtn.disabled = false;
          return;
        }

        showAdminMessage('تم تسجيل الدخول بنجاح.', false);
        revealDashboardAfterAuth();
        await loadSettings();
      } catch (err) {
        showAdminMessage('حدث خطأ أثناء تسجيل الدخول: ' + (err.message || err), true);
        if (loginBtn) loginBtn.disabled = false;
      }
    };

    if (form) {
      form.addEventListener('submit', performLogin, true);
    }

    [emailInput, passwordInput].forEach((inp) => {
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          performLogin(e);
        }
      });
    });

    if (loginBtn) {
      loginBtn.addEventListener('click', performLogin);
    }
  }

  function findSettingsScope() {
    const saveBtn = Array.from(document.querySelectorAll('button, input[type="submit"]')).find((el) =>
      /حفظ الإعدادات|save settings/i.test((el.textContent || el.value || '').trim())
    );
    if (!saveBtn) return { saveBtn: null, inputs: [] };

    const container =
      saveBtn.closest('section, form, .card, .panel, .settings-box, [id*="settings"], [class*="settings"]') ||
      saveBtn.parentElement?.parentElement ||
      document;

    const inputs = Array.from(container.querySelectorAll('input')).filter(
      (inp) => !['hidden', 'password', 'checkbox', 'radio', 'submit', 'button'].includes(inp.type)
    );

    return { saveBtn, inputs };
  }

  function resolveInputs() {
    const { saveBtn, inputs } = findSettingsScope();

    const name =
      document.querySelector('#storeName, [name="store_name"], [data-setting="store_name"]') ||
      inputs[0] ||
      null;

    const shipping =
      document.querySelector('#shippingFee, [name="shipping_fee"], [data-setting="shipping_fee"]') ||
      inputs[1] ||
      null;

    const whatsapp =
      document.querySelector(
        '#whatsappNumber, #supportPhone, #waNumber, [name="whatsapp_number"], [name="support_phone"], [data-setting="whatsapp_number"]'
      ) ||
      inputs[2] ||
      null;

    const transfer =
      document.querySelector(
        '#transferNumber, #instapayNumber, [name="transfer_number"], [data-setting="transfer_number"]'
      ) ||
      inputs[3] ||
      null;

    return { saveBtn, name, shipping, whatsapp, transfer };
  }

  function populateForm(row) {
    const f = resolveInputs();
    if (f.name && row.store_name !== undefined && row.store_name !== null) {
      f.name.value = row.store_name;
    }
    if (f.shipping && row.shipping_fee !== undefined && row.shipping_fee !== null) {
      f.shipping.value = row.shipping_fee;
    }
    const waVal = row.whatsapp_number || row.support_phone;
    if (f.whatsapp && waVal) {
      f.whatsapp.value = waVal;
    }
    if (f.transfer && row.transfer_number) {
      f.transfer.value = row.transfer_number;
    }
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
        populateForm(data);
      }
    } catch (_) {}
  }

  function bindSave() {
    const { saveBtn, name, shipping, whatsapp, transfer } = resolveInputs();
    if (!saveBtn) return;

    const handleSave = async (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }

      const client = initSupabase();
      if (!client) {
        showAdminMessage('تعذر الاتصال بقاعدة البيانات.', true);
        return;
      }

      const f = resolveInputs();
      const rawWa = f.whatsapp ? f.whatsapp.value.trim() : currentSettings.whatsapp_number;
      const rawTr = f.transfer ? f.transfer.value.trim() : currentSettings.transfer_number;

      const payload = {
        store_name: (f.name && f.name.value.trim()) || currentSettings.store_name,
        shipping_fee: Number(
          f.shipping && f.shipping.value !== '' ? f.shipping.value : currentSettings.shipping_fee
        ),
        whatsapp_number: cleanDigits(rawWa) || currentSettings.whatsapp_number,
        transfer_number: cleanDigits(rawTr) || currentSettings.transfer_number
      };

      try {
        let res;
        if (settingsRowId !== null && settingsRowId !== undefined) {
          res = await client
            .from('store_settings')
            .update(payload)
            .eq('id', settingsRowId)
            .select('*')
            .maybeSingle();
        } else {
          res = await client
            .from('store_settings')
            .insert([payload])
            .select('*')
            .maybeSingle();
        }

        if (res.error) {
          showAdminMessage('لم يتم الحفظ: ' + res.error.message, true);
          return;
        }

        if (res.data && res.data.id !== undefined) {
          settingsRowId = res.data.id;
        }
        currentSettings = { ...payload };
        showAdminMessage('تم حفظ الإعدادات بنجاح! حدّث صفحة المتجر لمشاهدة الرقم الجديد.', false);
      } catch (err) {
        showAdminMessage('خطأ أثناء الحفظ: ' + (err.message || err), true);
      }
    };

    [name, shipping, whatsapp, transfer].forEach((inp) => {
      if (!inp) return;
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleSave(e);
        }
      });
    });

    const form = saveBtn.closest('form');
    if (form) {
      form.addEventListener('submit', handleSave, true);
    }
    saveBtn.addEventListener('click', handleSave);
  }

  document.addEventListener('DOMContentLoaded', async () => {
    initSupabase();
    bindLoginHandler();
    bindSave();
    await loadSettings();
  });
})();
