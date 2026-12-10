/* ==========================================================================
   مساعد لوحة التحكم (نسخة تجريبية - صفحة الأدمن فقط)
   - كل شاشة أو زرار بيجي من سجل الشاشات: js/admin-assistant-screens.json
   - المساعد ممنوع يتنقل أو يعمل highlight على أي عنصر مش موجود في السجل
   - الأوامر الشائعة بتتحل محليًا من غير أي استدعاء AI (بدون تكلفة)
   - الأسئلة الحرة بتروح لـ Supabase Edge Function (admin-assistant) ومفتاح Gemini على السيرفر فقط
   ========================================================================== */
(function () {
  'use strict';
  if (window.__AA_LOADED) return;
  window.__AA_LOADED = true;

  var REGISTRY_URL = '/js/admin-assistant-screens.json?v=1';
  var FN_URL = '/api/assistant';   // Vercel serverless: مفتاح Gemini على السيرفر فقط
  var AI_DAILY_LIMIT = 40;      // حد محلي في المتصفح فوق حد السيرفر
  var HIGHLIGHT_MS = 5000;

  var state = { registry: null, index: null, open: false, busy: false, mounted: false };

  /* ------------------------------ أدوات نصية ------------------------------ */
  function norm(s) {
    return String(s || '')
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0626/g, '\u064A')
      .replace(/\u0624/g, '\u0648')
      .replace(/\u0629/g, '\u0647')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  var STOP = {};
  ('افتح افتحلي افتحلى روح روحني روحلى وريني وريه فين مكان ازاي ازاى ايه من في على الى عايز عاوز ابغى ممكن لو سمحت يا برجاء دلوقتي دلوقتى بتاع بتاعه اللي انت انا هو هي ادخل ادخلني ظهر ظهرلي جوه جوه help please show open go where the a an is').split(' ').forEach(function (w) { STOP[w] = 1; });

  function tokens(s) {
    return norm(s).split(' ').filter(function (t) { return t && !STOP[t]; });
  }

  function scoreAliases(qNorm, qTokens, aliases) {
    var best = 0;
    (aliases || []).forEach(function (alias) {
      var an = norm(alias);
      if (!an) return;
      if (an === qNorm) { best = Math.max(best, 130); return; }
      var at = an.split(' ').filter(Boolean);
      if (qNorm.indexOf(an) >= 0) { best = Math.max(best, 55 + at.length * 4 + Math.min(an.length, 12)); return; }
      var hit = at.filter(function (t) { return qTokens.indexOf(t) >= 0; }).length;
      if (hit) best = Math.max(best, 20 + hit * 16 - (at.length - hit) * 5);
    });
    return best;
  }

  /* ------------------------------ سجل الشاشات ------------------------------ */
  function buildIndex(registry) {
    var idx = [];
    (registry.pages || []).forEach(function (page) {
      (page.screens || []).forEach(function (screen) {
        idx.push({
          kind: 'screen', page: page.id, panel: screen.panel, screenId: screen.id,
          name: screen.name, desc: screen.desc || '',
          aliases: [screen.name].concat(screen.aliases || [])
        });
        (screen.elements || []).forEach(function (el) {
          idx.push({
            kind: 'element', page: page.id, panel: screen.panel, screenId: screen.id,
            elementId: el.id, name: el.name, selector: el.selector,
            aliases: [el.name].concat(el.aliases || []).concat([screen.name])
          });
        });
      });
    });
    return idx;
  }

  function screenOf(panelId) {
    var out = null;
    (state.registry.pages || []).forEach(function (p) {
      (p.screens || []).forEach(function (s) { if (s.panel === panelId) out = s; });
    });
    return out;
  }

  function selectorFor(panelId, elementId) {
    var s = screenOf(panelId);
    if (!s) return null;
    var found = null;
    (s.elements || []).forEach(function (e) { if (e.id === elementId) found = e.selector; });
    return found;
  }

  function loadRegistry() {
    if (state.registry) return Promise.resolve(state.registry);
    return fetch(REGISTRY_URL, { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('registry ' + r.status); return r.json(); })
      .then(function (data) {
        if (!data || !data.pages) throw new Error('registry empty');
        state.registry = data;
        state.index = buildIndex(data);
        return data;
      });
  }

  /* ------------------------------ مطابقة محلية ------------------------------ */
  var GREET_WORDS = ['السلام عليكم', 'السلام', 'سلام', 'هاي', 'هلا', 'اهلا', 'ازيك', 'صباح الخير', 'مساء الخير', 'hello', 'hi'];
  var IDENT = /(انت مين|مين انت|اسمك|بتعمل ايه|بتعرف تعمل ايه|تقدر تعمل ايه|مساعدة|مساعده|help)/;

  /* ---------- أسئلة بيانات: بتتجاوب من أرقام اللوحة نفسها، بدون AI وبدون مفتاح ---------- */
  var DATA_NOUNS = [
    { re: /(طالب|طلاب|طلبه|مسجل|مسجلين)/, el: 'stats-students-count', label: 'طالب مسجل على المنصة' },
    { re: /(اشتراك|اشتراكات|طلبات|معلق|دفع|فلوس|مدفوع)/, el: 'stats-pending-count', label: 'طلب اشتراك مستني الموافقة' },
    { re: /(كورس|كورسات|محاضرات|دورات)/, el: 'stats-count', label: 'كورس على المنصة' },
    { re: /(كود|اكواد|كروت|كرت|سنتر)/, el: 'stats-codes-count', label: 'كود متاح' },
    { re: /(ادمن|مشرف|مشرفين|مسوول)/, el: 'stats-admins-count', label: 'أدمن' }
  ];
  var STAGE_WORDS = /(الصف|المرحله|اعدادي|ثانوي|اولي|تانيه|ثالثه|رابعه|الاول|الثاني|الثالث|الرابع)/;

  function dataAnswer(text) {
    var q = norm(text);
    if (!/(كام|كم|عدد|اجمالي|قد ايه)/.test(q)) return null;
    if (STAGE_WORDS.test(q)) return null; // سؤال بمرحلة معينة → نسيبه للـAI
    for (var i = 0; i < DATA_NOUNS.length; i++) {
      if (DATA_NOUNS[i].re.test(q)) {
        var node = document.getElementById(DATA_NOUNS[i].el);
        var raw = node ? String(node.innerText || '').trim() : '';
        var m = raw.match(/[0-9]+/);
        if (!m) return { text: 'أرقام اللوحة لسه بتتحمل. استنى ثانية وجرّب تاني.' };
        return { text: 'في ' + m[0] + ' ' + DATA_NOUNS[i].label + '.' };
      }
    }
    return null;
  }

  /* ---------- توجيه: السؤال الطويل أو اللي بينتهي بـ؟ يروح للـAI، والأوامر القصيرة تفضل محلية ---------- */
  var ASK_PREFIX = /^(امتي|ليه|ليش|ازاي|ايه|مين|هل|ممكن|كام|كم|قد ايه|وقت ايه|هل)/;
  var WHERE_PREFIX = /^(فين|مكان|روح|افتح|ادخل|انتقل|انقل|وريني|اعرض|اظهر|خدني|وديني)/;

  function shouldAskAI(text) {
    var raw = String(text || '').trim();
    var q = norm(raw);
    var words = q ? q.split(' ').length : 0;
    var qmark = /[?؟]\s*$/.test(raw);
    if (ASK_PREFIX.test(q)) return true;
    if (words > 6) return true;
    if (qmark && !WHERE_PREFIX.test(q)) return true;
    return false;
  }

  function matchLocal(text) {
    var q = norm(text);
    var qt = tokens(text);
    if (!q) return null;

    var data = dataAnswer(text);
    if (data) return data;

    var isGreet = GREET_WORDS.some(function (w) { return q.indexOf(norm(w)) === 0; });
    if (isGreet && qt.length <= 3) {
      return { text: 'أهلاً يا مستر 👋 قوللي عايز تروح فين في لوحة التحكم وأنا أفتحهالك وأعلّم على الزرار بنفسي.' };
    }
    if (IDENT.test(q)) {
      return { text: 'أنا مساعد لوحة التحكم. بفتحلك أي تبويب في اللوحة (الطلاب، الأكواد، التنبيهات، الإحصائيات، المنافسة، الركن، المشاهدة، البث) وأعلّم على الزرار اللي محتاجه. الأوامر المباشرة بتشتغل من غير أي تكلفة.' };
    }

    // سؤال حقيقي → يسيب المطابقة المحلية ويروح للـAI
    if (shouldAskAI(text)) return null;

    var best = null, bestScore = 0;
    (state.index || []).forEach(function (c) {
      // الزرار المحدد بيكسب على التبويب لو الاتنين اتطابقوا، لأنه أدق
      var s = scoreAliases(q, qt, c.aliases) + (c.kind === 'element' ? 18 : 0);
      if (s > bestScore) { bestScore = s; best = c; }
    });

    if (best && bestScore >= (best.kind === 'element' ? 70 : 55)) {
      var scr = screenOf(best.panel);
      var scrName = scr ? scr.name : 'الشاشة';
      var target = best.kind === 'element' ? best.elementId : null;
      var sel = target ? selectorFor(best.panel, target) : null;
      var present = false;
      if (sel) { try { present = !!document.querySelector(sel); } catch (e) { present = false; } }
      if (target && present) {
        return { text: 'تمام، فتحت ' + scrName + ' وعلّمت على ' + best.name + '.', panel: best.panel, element: target };
      }
      return { text: 'تمام، فتحت ' + scrName + '.', panel: best.panel, element: null };
    }

    // صفحات تانية في المنصة: بنقول مكانها كنص بس، مفيش تنقل بره لوحة التحكم
    var links = (state.registry && state.registry.links) || [];
    for (var i = 0; i < links.length; i++) {
      if (scoreAliases(q, qt, [links[i].name].concat(links[i].aliases || [])) >= 60) {
        return { text: links[i].name + ' على المسار ' + links[i].path + ' — تقدر تفتحه في تاب جديد. أنا تنقلي جوه لوحة التحكم بس.' };
      }
    }
    return null;
  }

  /* ------------------------------ تنقل + highlight ------------------------------ */
  function openScreen(panelId, elementId) {
    var btn = document.getElementById('tab-' + panelId + '-btn');
    var panel = document.getElementById('panel-' + panelId);
    if (!btn && !panel) return false;

    var hidden = !panel || panel.classList.contains('hidden');
    if (hidden) {
      if (typeof window.switchPanel === 'function') window.switchPanel(panelId);
      else if (btn) btn.click();
    }
    var sel = elementId ? selectorFor(panelId, elementId) : null;
    highlightWhenReady(sel || '#tab-' + panelId + '-btn', '#panel-' + panelId, 0);
    return true;
  }

  function highlightWhenReady(sel, fallbackSel, tries) {
    var el = null;
    try { el = sel ? document.querySelector(sel) : null; } catch (e) { el = null; }
    if (!el && fallbackSel) { try { el = document.querySelector(fallbackSel); } catch (e2) { el = null; } }
    if (!el) {
      if (tries < 8) return setTimeout(function () { highlightWhenReady(sel, fallbackSel, tries + 1); }, 150);
      return;
    }
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e3) {}
    el.classList.remove('aa-hl');
    void el.offsetWidth;
    el.classList.add('aa-hl');
    setTimeout(function () { el.classList.remove('aa-hl'); }, HIGHLIGHT_MS);
  }

  /* ------------------------------ واجهة الشات ------------------------------ */
  var els = {};

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  function mount() {
    if (state.mounted) return;
    state.mounted = true;

    var fab = el('button', 'aa-fab');
    fab.type = 'button';
    fab.id = 'aa-fab';
    fab.setAttribute('aria-label', 'مساعد لوحة التحكم');
    fab.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i><span class="aa-fab-lbl">مساعد</span>';
    fab.addEventListener('click', togglePanel);

    var panel = el('section', 'aa-panel');
    panel.id = 'aa-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'مساعد لوحة التحكم');
    panel.setAttribute('dir', 'rtl');
    panel.innerHTML =
      '<header class="aa-head">' +
        '<div class="aa-head-txt">' +
          '<strong>مساعد لوحة التحكم</strong>' +
          '<small>اسألني وأنا أفتحلك المكان</small>' +
        '</div>' +
        '<button type="button" class="aa-close" aria-label="إغلاق"><i class="fa-solid fa-xmark"></i></button>' +
      '</header>' +
      '<div class="aa-body" id="aa-body"></div>' +
      '<div class="aa-chips" id="aa-chips"></div>' +
      '<form class="aa-form" id="aa-form">' +
        '<input id="aa-input" type="text" autocomplete="off" placeholder="اكتب سؤالك أو أمرك..." maxlength="400" aria-label="اكتب سؤالك">' +
        '<button type="submit" id="aa-send" aria-label="إرسال"><i class="fa-solid fa-paper-plane"></i></button>' +
      '</form>';

    document.body.appendChild(fab);
    document.body.appendChild(panel);

    els.fab = fab;
    els.panel = panel;
    els.body = panel.querySelector('#aa-body');
    els.chips = panel.querySelector('#aa-chips');
    els.input = panel.querySelector('#aa-input');
    els.send = panel.querySelector('#aa-send');
    els.form = panel.querySelector('#aa-form');

    panel.querySelector('.aa-close').addEventListener('click', togglePanel);
    els.form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = els.input.value;
      els.input.value = '';
      send(v);
    });

    ['افتح الطلاب', 'فين الخصومات والباقات', 'الأرشيف', 'إحصائيات المنصة', 'الركن والتحديات'].forEach(function (label) {
      var b = el('button', 'aa-chip', label);
      b.type = 'button';
      b.addEventListener('click', function () { send(label); });
      els.chips.appendChild(b);
    });

    addMsg('bot', 'أهلاً يا مستر 👋 أنا مساعد لوحة التحكم. قوللي عايز تروح فين (مثال: «افتح الطلاب» أو «فين التنبيهات») وأنا أفتحلك التبويب وأعلّم على الزرار اللي محتاجه.');
  }

  function togglePanel() {
    if (!els.panel) return;
    state.open = !state.open;
    els.panel.classList.toggle('aa-open', state.open);
    els.fab.classList.toggle('aa-fab-active', state.open);
    if (state.open) setTimeout(function () { try { els.input.focus(); } catch (e) {} }, 120);
  }

  function addMsg(who, text) {
    if (!els.body) return;
    var row = el('div', 'aa-row aa-' + who);
    var bub = el('div', 'aa-bub', escapeHtml(text).replace(/\n/g, '<br>'));
    row.appendChild(bub);
    els.body.appendChild(row);
    els.body.scrollTop = els.body.scrollHeight;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var typingEl = null;
  function showTyping(on) {
    if (!els.body) return;
    if (on) {
      if (typingEl) return;
      typingEl = el('div', 'aa-row aa-bot');
      typingEl.innerHTML = '<div class="aa-bub aa-typing"><span></span><span></span><span></span></div>';
      els.body.appendChild(typingEl);
      els.body.scrollTop = els.body.scrollHeight;
    } else if (typingEl) {
      typingEl.remove();
      typingEl = null;
    }
  }

  function setBusy(on) {
    state.busy = on;
    if (els.send) els.send.disabled = on;
    if (els.input) els.input.disabled = on;
  }

  /* ------------------------------ إرسال ------------------------------ */
  function send(raw) {
    var text = String(raw || '').trim();
    if (!text || state.busy) return;
    addMsg('user', text);

    loadRegistry().then(function () {
      var local = matchLocal(text);
      if (local) {
        addMsg('bot', local.text);
        if (local.panel) openScreen(local.panel, local.element);
        return;
      }
      askAI(text);
    }).catch(function () {
      addMsg('bot', 'سجل الشاشات مش متاح دلوقتي، فمش هقدر أتنقل بأمان. جرّب تحدّث الصفحة.');
    });
  }

  function sbClient() {
    try { if (typeof _supabase !== 'undefined' && _supabase && _supabase.auth) return _supabase; } catch (e) {}
    return null;
  }

  function aiQuota() {
    var today = new Date().toISOString().slice(0, 10);
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem('aa_ai_quota') || 'null'); } catch (e) {}
    if (!raw || raw.day !== today) raw = { day: today, used: 0 };
    return { used: raw.used, left: Math.max(0, AI_DAILY_LIMIT - raw.used), bump: function () { raw.used++; try { localStorage.setItem('aa_ai_quota', JSON.stringify(raw)); } catch (e) {} } };
  }

  function askAI(text) {
    var q = aiQuota();
    if (q.left <= 0) {
      addMsg('bot', 'وصلت لحد الأسئلة الحرة النهاردة (' + AI_DAILY_LIMIT + '). الأوامر المباشرة زي «افتح الطلاب» أو «فين الأكواد» شغالة عادي من غير أي تكلفة.');
      return;
    }
    var client = sbClient();
    var tokenP = client ? client.auth.getSession().then(function (r) { return (r && r.data && r.data.session) ? r.data.session.access_token : ''; }) : Promise.resolve('');

    setBusy(true);
    showTyping(true);

    tokenP.then(function (token) {
      return fetch(FN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + (token || '')
        },
        body: JSON.stringify({ q: text, page: 'admin' })
      });
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { status: res.status, ok: res.ok, data: data || {} };
      });
    }).then(function (r) {
      showTyping(false);
      if (r.status === 429) {
        addMsg('bot', 'محاولات كتير على الأسئلة الحرة. استنى شوية وجرّب تاني، أو استخدم أمر مباشر زي «افتح الطلاب».');
        return;
      }
      if (r.status === 401 || r.status === 403) {
        addMsg('bot', 'مش قادر أتحقق من صلاحية الأدمن. سجّل خروج ودخول تاني وجرّب.');
        return;
      }
      if (r.status === 404 || r.status === 503) {
        addMsg('bot', 'الأسئلة الحرة مش متاحة دلوقتي (إعدادات السيرفر لسه ناقصة). الأوامر المباشرة زي «افتح الطلاب» شغالة عادي.');
        return;
      }
      if (!r.ok || !r.data || !r.data.answer) {
        addMsg('bot', 'حصلت مشكلة في الرد: ' + ((r.data && r.data.error) || ('كود ' + r.status)) + '. جرّب صيغة تانية أو أمر مباشر.');
        return;
      }
      q.bump();
      addMsg('bot', r.data.answer);
      var panel = r.data.panel_id;
      var element = r.data.element_id;
      // التحقق النهائي: التنقل بس للسجل
      if (panel && screenOf(panel)) {
        if (element && !selectorFor(panel, element)) element = null;
        openScreen(panel, element || null);
      }
    }).catch(function (e) {
      showTyping(false);
      addMsg('bot', 'مش قادر أوصل للسيرفر دلوقتي. جرّب تاني، أو استخدم أمر مباشر زي «افتح التنبيهات».');
    }).then(function () {
      setBusy(false);
    });
  }

  /* ------------------------------ تشغيل ------------------------------ */
  function ensureAdmin() {
    var client = sbClient();
    if (!client) return Promise.resolve(false);
    return client.auth.getUser().then(function (r) {
      var user = r && r.data && r.data.user;
      if (!user) return false;
      return client.from('admins').select('id').eq('id', user.id).maybeSingle().then(function (row) {
        return !!(row && row.data);
      });
    }).catch(function () { return false; });
  }

  function boot() {
    ensureAdmin().then(function (ok) {
      if (!ok) return;
      loadRegistry().then(mount).catch(function () { mount(); });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
