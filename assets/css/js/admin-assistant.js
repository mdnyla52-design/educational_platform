/* ==========================================================================
   مساعد لوحة التحكم — منصة العلم والإيمان (صفحة الأدمن فقط)
   - كل شاشة أو زرار بيجي من سجل الشاشات: js/admin-assistant-screens.json
   - المساعد ممنوع يتنقل أو يعمل highlight على أي عنصر مش موجود في السجل
   - الأوامر والأسئلة الشائعة (تنقل / أرقام / شرح خطوات) بتتحل محليًا من غير أي AI
   - لو مش متأكد: بيقول "مش فاهم قصدك" ويقترح أقرب اختيارين — مفيش تخمين
   - الأسئلة الحرة اللي مالهاش أي علاقة باللوحة بتروح لـ /api/assistant (Gemini) لو المفتاح متظبط
   ========================================================================== */
(function () {
  'use strict';
  if (window.__AA_LOADED) return;
  window.__AA_LOADED = true;

  var REGISTRY_URL = '/js/admin-assistant-screens.json?v=2';
  var FN_URL = '/api/assistant';
  var AI_DAILY_LIMIT = 40;
  var HIGHLIGHT_MS = 5000;

  /* عتبات القرار: واثق / محتاج توضيح / مفيش علاقة */
  var ACT = 0.72;     // أقل درجة نقبلها كإجابة واثقة
  var MARGIN = 0.10;  // لازم تكسب أقرب منافس بفرق واضح
  var WEAK = 0.34;    // فوق كده فيه احتمال بس مش كفاية → نسأل

  var state = { registry: null, index: null, open: false, busy: false, mounted: false };

  /* ============================ 1) أدوات نصية ============================ */
  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, function (d) {
        var c = d.charCodeAt(0);
        return String(c >= 0x06F0 ? c - 0x06F0 : c - 0x0660);
      })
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

  /* أشكال الكلمة: بنشيل "ال" و"لل" و"بال" ... علشان "الأكواد" و"للأكواد" و"أكواد" تتطابق */
  var PREFIXES = ['وبال', 'وكال', 'وفال', 'وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ف', 'ب', 'ل'];
  function forms(w) {
    var out = {};
    out[w] = 1;
    for (var i = 0; i < PREFIXES.length; i++) {
      var p = PREFIXES[i];
      var need = p.length >= 2 ? 2 : 3; // "للصف" → "صف" لازم تتشال
      if (w.length - p.length >= need && w.indexOf(p) === 0) out[w.slice(p.length)] = 1;
    }
    return Object.keys(out);
  }
  function intersects(a, b) {
    for (var i = 0; i < a.length; i++) if (b.indexOf(a[i]) >= 0) return true;
    return false;
  }

  var STOP = {};
  ('افتح افتحلي افتحلى افتحلنا وريني وريه وريها وديني ودينا فين مكان ازاي ازاى ايه من في على الى عايز عاوز عايزه عايزين عايزة ابغى ممكن لو سمحت يا برجاء مين دلوقتي دلوقتى بتاع بتاعه بتاعته اللي انت انا احنا هو هي هما ادخل ادخلني ظهر ظهرلي جوه و او لكن كمان يعني شويه حابب اقدر تقدر تقولي قوللي اعمل اعملي اضيف اضف ازود خلي خليك بقي بقى طيب ماشي تمام اوكي اوكيه نفسي اشوف شوف نشوف شوفلي عرض اعرض اظهر بين قايمه قائمة كل جميع موجود موجوده متاح متاحه جديده القديم القديمه كذا برضو تاني تانيين حاجه حاجات دلوقت help please show open go where the a an is the me you i').split(/\s+/).forEach(function (w) { if (w) STOP[norm(w)] = 1; });

  function tokens(s) {
    return norm(s).split(' ').filter(function (t) { return t && !STOP[t]; }).map(forms);
  }

  /* ============================ 2) المطابقة ============================ */
  function buildIndex(registry) {
    var idx = [];
    (registry.pages || []).forEach(function (page) {
      (page.screens || []).forEach(function (screen) {
        idx.push({
          kind: 'screen', panel: screen.panel, name: screen.name,
          aliases: [screen.name].concat(screen.aliases || []),
          steps: screen.steps || [], desc: screen.desc || ''
        });
        (screen.elements || []).forEach(function (el) {
          idx.push({
            kind: 'element', panel: screen.panel, element: el.id, name: el.name, selector: el.selector,
            aliases: [el.name].concat(el.aliases || [])
          });
        });
      });
    });
    (registry.links || []).forEach(function (l) {
      idx.push({ kind: 'link', path: l.path, name: l.name, aliases: [l.name].concat(l.aliases || []) });
    });
    var known = {};
    idx.forEach(function (c) {
      (c.aliases || []).forEach(function (a) {
        norm(a).split(' ').filter(Boolean).forEach(function (t) { forms(t).forEach(function (f) { known[f] = 1; }); });
      });
    });
    /* كلمات الصفوف والترم بتتستخدم في الأسئلة من غير ما تكون أسماء شاشات */
    'صف مرحله ترم اول اولي تاني تالته ثالث ثاني اعدادي ثانوي ابتدائي 1 2 3'.split(' ').forEach(function (w) {
      if (w) forms(norm(w)).forEach(function (f) { known[f] = 1; });
    });
    idx.knownForms = Object.keys(known);
    return idx;
  }

  var LINK_WORD = /(صفحه|صفحة|رابط|لينك|لينك الصفحه)/;

  /* بترجع درجة التطابق + عدد كلمات السؤال اللي التطابق ده فسّرها */
  function aliasMatch(qn, qTok, alias) {
    var an = norm(alias);
    if (!an) return { s: 0, hit: 0 };
    if (an === qn) return { s: 1, hit: qTok.length };
    if (an.length >= 4 && (' ' + qn + ' ').indexOf(' ' + an + ' ') >= 0) {
      var hits0 = 0;
      an.split(' ').filter(Boolean).forEach(function (t) {
        var f = forms(t);
        for (var j = 0; j < qTok.length; j++) { if (intersects(qTok[j], f)) { hits0++; break; } }
      });
      /* كل ما العبارة تغطي كلام أكتر من السؤال، كل ما هي أدق (زرار "فلتر الصف في الطلاب" أدق من تبويب "الطلاب") */
      var cover = qTok.length ? hits0 / qTok.length : 1;
      return { s: Math.min(0.95, 0.85 + 0.10 * cover), hit: hits0 };
    }
    var at = an.split(' ').filter(Boolean);
    var hit = 0;
    for (var i = 0; i < at.length; i++) {
      var f = forms(at[i]);
      for (var j = 0; j < qTok.length; j++) { if (intersects(qTok[j], f)) { hit++; break; } }
    }
    if (!hit) return { s: 0, hit: 0 };
    var cov = hit / at.length;
    if (cov === 1) return { s: at.length >= 2 ? 0.84 : 0.78, hit: hit };
    if (cov >= 0.5) return { s: 0.45 + 0.2 * cov, hit: hit };
    return { s: 0.15, hit: hit };
  }

  function candidateScore(qn, qTok, c) {
    var best = 0, bestHit = 0;
    var al = c.aliases || [];
    for (var i = 0; i < al.length; i++) {
      var m = aliasMatch(qn, qTok, al[i]);
      if (m.s > best) { best = m.s; bestHit = m.hit; }
    }
    if (!best) return null;
    var s = best;
    if (c.kind === 'screen') s += 0.04;
    else if (c.kind === 'element') s += (best >= 0.9 ? 0.03 : -0.03); // عبارة كاملة للزرار = أدق من التبويب
    else {
      s -= 0.02;
      if (LINK_WORD.test(qn)) s += 0.10; // "فين صفحة كذا" → صفحة مش تبويب
    }
    return { s: Math.max(0, Math.min(1, s)), hit: bestHit };
  }

  function rank(qn, qTok) {
    var out = [];
    (state.index || []).forEach(function (c) {
      var r = candidateScore(qn, qTok, c);
      if (r && r.s > 0) out.push({ c: c, s: r.s, hit: r.hit });
    });
    out.sort(function (a, b) { return b.s - a.s; });
    return out;
  }

  function screenName(panelId) {
    var found = null;
    (state.registry.pages || []).forEach(function (p) {
      (p.screens || []).forEach(function (s) { if (s.panel === panelId) found = s; });
    });
    return found ? found : null;
  }

  function selectorFor(panelId, elementId) {
    var s = screenName(panelId);
    if (!s) return null;
    var found = null;
    (s.elements || []).forEach(function (e) { if (e.id === elementId) found = e.selector; });
    return found;
  }

  /* ---------- كلمات السؤال ---------- */
  var GREET = /^(السلام عليكم|السلام|سلام|هاي|هلا|اهلا|ازيك|صباح الخير|مساء الخير|hello|hi)( |$)/;
  var IDENT = /(انت مين|مين انت|اسمك|بتعمل ايه|بتعرف تعمل ايه|تقدر تعمل ايه|مساعدة|مساعده|help)/;
  var HOWTO = /(ازاي|ازاى|كيف|طريقه|طريقة|خطوات|خطوه|خطوة|بتتعمل|بتعمل ايه|ازود|اضيف|اضف)/;

  var METRICS = [
    { id: 'pending', re: /(طلب اشتراك|طلبات اشتراك|طلبات|معلق|معلقه|مستني|مستنيه|فواتير|مدفوعات|تفعيل)/, label: 'طلب اشتراك مستني الموافقة' },
    { id: 'students', re: /(طالب|طلاب|طلبه|طالبه|مسجل|مسجلين|حساب)/, label: 'طالب مسجل على المنصة' },
    { id: 'courses', re: /(كورس|كورسات|محاضره|محاضرات|دورات)/, label: 'كورس على المنصة' },
    { id: 'codes', re: /(كود|اكواد|كرت|كروت|كوبون)/, label: 'كود متاح للبيع' },
    { id: 'admins', re: /(ادمن|مشرف|مشرفين|مسوول)/, label: 'أدمن' }
  ];

  var STAGES = [
    ['الصف الأول الإعدادي', /(اول|الاول|اولي|اولى|1).*(اعدادي|اعدادى)/],
    ['الصف الثاني الإعدادي', /(تاني|الثاني|تانيه|تانية|2).*(اعدادي|اعدادى)/],
    ['الصف الثالث الإعدادي', /(تالت|الثالث|تالته|تالته|3).*(اعدادي|اعدادى)/],
    ['الصف الأول الثانوي', /(اول|الاول|اولي|اولى|1).*(ثانوي|ثانوى)/],
    ['الصف الثاني الثانوي', /(تاني|الثاني|تانيه|تانية|2).*(ثانوي|ثانوى)/],
    ['الصف الثالث الثانوي', /(تالت|الثالث|تالته|3).*(ثانوي|ثانوى)/]
  ];

  function wantsCount(qn) {
    if (qn.indexOf('قد ايه') >= 0) return true;
    var t = qn.split(' ');
    return t.indexOf('كام') >= 0 || t.indexOf('كم') >= 0 || t.indexOf('عدد') >= 0 ||
      t.indexOf('اجمالي') >= 0 || t.indexOf('اجمالى') >= 0 || t.indexOf('مجموع') >= 0;
  }

  function metricOf(qn) {
    for (var i = 0; i < METRICS.length; i++) { if (METRICS[i].re.test(qn)) return METRICS[i]; }
    return null;
  }

  function stageOf(qn) {
    for (var i = 0; i < STAGES.length; i++) { if (STAGES[i][1].test(qn)) return STAGES[i][0]; }
    return null;
  }

  /* ---------- أقرب اختيارين للتوضيح ---------- */
  function suggestionsFrom(scored) {
    var out = [], seen = {};
    for (var i = 0; i < scored.length && out.length < 2; i++) {
      var c = scored[i].c;
      var key = c.kind === 'link' ? 'link:' + c.path : 'panel:' + c.panel;
      if (seen[key]) continue;
      seen[key] = 1;
      if (c.kind === 'link') out.push({ label: c.name, send: 'افتح ' + c.name });
      else out.push({ label: screenName(c.panel) ? screenName(c.panel).name : c.name, send: 'افتح ' + (screenName(c.panel) ? screenName(c.panel).name : c.name) });
    }
    return out;
  }

  /* ============================ 3) فهم السؤال ============================ */
  function resolveText(registry, text) {
    var raw = String(text == null ? '' : text).trim();
    var qn = norm(raw);
    var qTok = tokens(raw);

    if (!qn) return { type: 'say', text: 'اكتب سؤالك أو أمرك وأنا أنفذه.' };

    if (GREET.test(qn) && qn.split(' ').length <= 4) {
      return { type: 'say', text: 'أهلاً يا مستر 👋 قوللي عايز تروح فين في لوحة التحكم، أو اسألني على رقم، وأنا أجاوبك من اللوحة نفسها.' };
    }
    if (IDENT.test(qn) && !wantsCount(qn)) {
      return { type: 'say', text: 'أنا مساعد لوحة التحكم. بفتحلك أي تبويب (الطلاب، الأكواد، التنبيهات، الإحصائيات، المنافسة، الركن، المشاهدة، البث)، أعلّم على الزرار اللي محتاجه، أقولك خطوات أي شاشة، وأجيب أرقام اللوحة (طلاب، طلبات، كورسات، أكواد، أدمن).' };
    }

    /* (أ) أسئلة الأرقام */
    if (wantsCount(qn)) {
      var metric = metricOf(qn);
      var stage = stageOf(qn);
      if (metric) {
        if (stage && (metric.id === 'students')) return { type: 'count', metric: 'students', stage: stage };
        if (stage && metric.id !== 'students') {
          /* "كام كورس في الصف الثالث" → الرقم مش في اللوحة، بنقول بصراحة */
          return {
            type: 'say',
            text: 'عدد ' + metric.label.replace(' على المنصة', '') + ' في صف معين مش ظاهر في اللوحة. الأرقام بالصف في تبويب الإحصائيات (قسم الطلاب).'
          };
        }
        if (/(باقه|باقة|باكدج)/.test(qn)) {
          return {
            type: 'open', panel: 'offers',
            text: 'عدد الطلاب في باقة معينة مش في اللوحة، بس الباقات وأسعارها وخصوماتها في تبويب الخصومات والباقات — فتحتهولك.'
          };
        }
        if (/(كورس معين|كورس محدد|محاضرة معينة)/.test(qn)) {
          return { type: 'say', text: 'عدد الطلاب في كورس معين مش في اللوحة. افتح تبويب الطلاب وفلتر بالكورس، أو شوف قسم الاشتراكات في الإحصائيات.' };
        }
        return { type: 'count', metric: metric.id };
      }
      if (stage) return { type: 'count', metric: 'students', stage: stage };
      return {
        type: 'clarify',
        text: 'مش فاهم تقصد عدد إيه بالظبط. الأرقام اللي عندي: عدد الطلاب، طلبات الاشتراك المعلقة، الكورسات، الأكواد المتاحة، والأدمن.',
        suggestions: [{ label: 'كام طالب مسجل', send: 'كام طالب مسجل' }, { label: 'كام كود متاح', send: 'كام كود متاح' }]
      };
    }

    /* (ب) مطابقة الشاشات والزراير */
    var scored = rank(qn, qTok);
    var top = scored[0] || null;
    var second = null;
    if (top) {
      for (var i = 1; i < scored.length; i++) {
        var c2 = scored[i].c;
        var sameTarget = (top.c.kind === 'link')
          ? (c2.kind === 'link' && c2.path === top.c.path)
          : (c2.kind !== 'link' && c2.panel === top.c.panel);
        if (!sameTarget) { second = scored[i]; break; }
      }
    }
    var conf = top ? top.s : 0;
    var gap = second ? conf - second.s : 1;
    var moreExplained = !!top && top.hit > (second ? second.hit : 0);
    var sure = !!top && (conf >= 0.95 || (conf >= ACT && (gap >= MARGIN || (moreExplained && gap >= 0.04))));

    /* لو نص السؤال فيه كلام السجل ميعرفهوش (زي "بايثون" أو "بوست") يبقى التطابق مش كفاية */
    if (sure && conf < 0.95 && qTok.length >= 2) {
      var known = (state.index && state.index.knownForms) || [];
      var unknown = 0;
      qTok.forEach(function (t) { if (!intersects(t, known)) unknown++; });
      if (unknown / qTok.length > 0.5) sure = false;
    }

    if (!sure && conf >= WEAK) {
      var sugg = suggestionsFrom(scored);
      var q = sugg.length === 2
        ? 'تقصد «' + sugg[0].label + '» ولا «' + sugg[1].label + '»؟'
        : 'تقدر تقولي أقرب حاجة من اللي في اللوحة؟';
      return { type: 'clarify', text: 'مش فاهم قصدك بالظبط. ' + q, suggestions: sugg };
    }

    if (sure) {
      if (top.c.kind === 'link') {
        return { type: 'say', text: top.c.name + ' على المسار ' + top.c.path + ' — تقدر تفتحه في تاب جديد. أنا تنقلي جوه لوحة التحكم بس.' };
      }
      var scr = screenName(top.c.panel);
      var scrName = scr ? scr.name : 'الشاشة';

      /* (ج) "ازاي أعمل كذا" → خطوات الشاشة (حتى لو المطابقة كانت على زرار جواها) */
      var stepsScreen = top.c.kind === 'screen' ? top.c : scr;
      if (HOWTO.test(qn) && stepsScreen && (stepsScreen.steps || []).length) {
        var lines = stepsScreen.steps.map(function (s, i) { return (i + 1) + ') ' + s; }).join('\n');
        var elNote = top.c.kind === 'element' ? '\n(الزرار اللي محتاجه: ' + top.c.name + ')' : '';
        return { type: 'open', panel: top.c.panel, element: top.c.kind === 'element' ? top.c.element : null, text: scrName + ':\n' + lines + elNote };
      }

      if (top.c.kind === 'element') {
        return { type: 'open', panel: top.c.panel, element: top.c.element, text: 'تمام، فتحت ' + scrName + ' وعلّمت على ' + top.c.name + '.' };
      }
      return { type: 'open', panel: top.c.panel, text: 'تمام، فتحت ' + scrName + '.' };
    }

    /* (د) مفيش علاقة باللوحة → AI لو متاح، وإلا توضيح */
    var near = suggestionsFrom(scored);
    return {
      type: 'ai',
      text: near.length === 2
        ? 'مش فاهم قصدك، وأنا مساعد لوحة التحكم بس (بفتح التبويبات وأجيب أرقام اللوحة). تقصد «' + near[0].label + '» ولا «' + near[1].label + '»؟'
        : 'مش فاهم قصدك، وأنا مساعد لوحة التحكم بس. جرّب مثلًا: «افتح الطلاب» أو «كام طالب مسجل» أو «ازاي أضيف كورس».',
      suggestions: near
    };
  }

  /* ============================ 4) سجل الشاشات ============================ */
  // الأدمن المحدود: نشيل شاشات الإحصائيات والأرشيف وطباعة الكروت من السجل نفسه
  function filterRegistryForLimited(data) {
    var blocked = { stats: 1, archive: 1 };
    var pages = (data.pages || []).map(function (p) {
      var copy = {};
      for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) copy[k] = p[k];
      copy.screens = (p.screens || []).filter(function (sc) { return !blocked[sc.panel]; });
      return copy;
    });
    var links = (data.links || []).filter(function (l) { return String(l.path || '').indexOf('cards-print') === -1; });
    var out = {};
    for (var k2 in data) if (Object.prototype.hasOwnProperty.call(data, k2)) out[k2] = data[k2];
    out.pages = pages;
    out.links = links;
    return out;
  }

  function loadRegistry() {
    if (state.registry) return Promise.resolve(state.registry);
    return fetch(REGISTRY_URL, { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('registry ' + r.status); return r.json(); })
      .then(function (data) {
        if (!data || !data.pages) throw new Error('registry empty');
        if (window.isLimitedAdmin && window.isLimitedAdmin()) data = filterRegistryForLimited(data);
        state.registry = data;
        state.index = buildIndex(data);
        return data;
      });
  }

  /* ============================ 5) أرقام اللوحة ============================ */
  var COUNTS = {
    students: { sel: '#stats-students-count', label: 'طالب مسجل على المنصة' },
    pending: { sel: '#stats-pending-count', label: 'طلب اشتراك مستني الموافقة' },
    courses: { sel: '#stats-count', label: 'كورس على المنصة' },
    codes: { sel: '#stats-codes-count', label: 'كود متاح للبيع' },
    admins: { sel: '#stats-admins-count', label: 'أدمن' }
  };

  function nodeText(node) {
    if (!node) return '';
    return String(node.innerText != null ? node.innerText : (node.textContent || ''));
  }

  function numberIn(sel) {
    var node = null;
    try { node = document.querySelector(sel); } catch (e) { node = null; }
    var m = nodeText(node).match(/[0-9]+/);
    return m ? Number(m[0]) : null;
  }

  function waitNumber(sel, tries) {
    return new Promise(function (resolve) {
      var left = tries;
      (function tick() {
        var n = numberIn(sel);
        if (n != null) return resolve(n);
        if (left-- <= 0) return resolve(null);
        setTimeout(tick, 250);
      })();
    });
  }

  function stageChips() {
    try { return document.querySelectorAll('#stage-breakdown-chips button') || []; } catch (e) { return []; }
  }

  function readStageCount(stage) {
    var chips = stageChips();
    var want = norm(stage);
    for (var i = 0; i < chips.length; i++) {
      var t = nodeText(chips[i]);
      if (norm(t).indexOf(want) !== 0) continue;
      var m = t.match(/([0-9]+)\s*$/);
      if (m) return Number(m[1]);
    }
    return null;
  }

  function waitStageCount(stage, tries) {
    return new Promise(function (resolve) {
      var left = tries;
      (function tick() {
        var n = readStageCount(stage);
        if (n != null) return resolve(n);
        if (left-- <= 0) return resolve(null);
        setTimeout(tick, 250);
      })();
    });
  }

  /* ============================ 6) تنقل + highlight ============================ */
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

  /* ============================ 7) واجهة الشات ============================ */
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

    var chips = (state.registry && state.registry.examples) || ['كام طالب مسجل', 'فين طلبات الاشتراك', 'ازاي أضيف كورس', 'فين كروت الشحن'];
    chips.slice(0, 5).forEach(function (label) {
      var b = el('button', 'aa-chip', label);
      b.type = 'button';
      b.addEventListener('click', function () { send(label); });
      els.chips.appendChild(b);
    });

    addMsg('bot', 'أهلاً يا مستر 👋 أنا مساعد لوحة التحكم. قوللي عايز تروح فين (مثال: «افتح الطلاب» أو «فين التنبيهات»)، أو اسألني على رقم زي «كام طالب مسجل»، أو اسأل «ازاي أضيف كورس».');
  }

  function togglePanel() {
    if (!els.panel) return;
    state.open = !state.open;
    els.panel.classList.toggle('aa-open', state.open);
    els.fab.classList.toggle('aa-fab-active', state.open);
    if (state.open) setTimeout(function () { try { els.input.focus(); } catch (e) {} }, 120);
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function addMsg(who, text, suggestions) {
    if (!els.body) return;
    var row = el('div', 'aa-row aa-' + who);
    var bub = el('div', 'aa-bub', escapeHtml(text).replace(/\n/g, '<br>'));
    row.appendChild(bub);
    if (suggestions && suggestions.length) {
      var box = el('div', 'aa-sugg');
      suggestions.forEach(function (s) {
        var b = el('button', 'aa-sugg-btn', escapeHtml(s.label));
        b.type = 'button';
        b.addEventListener('click', function () { send(s.send || s.label); });
        box.appendChild(b);
      });
      row.appendChild(box);
    }
    els.body.appendChild(row);
    els.body.scrollTop = els.body.scrollHeight;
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

  /* ============================ 8) تنفيذ القرار ============================ */
  function runCount(it) {
    if (it.stage) {
      openScreen('student', null);
      waitStageCount(it.stage, 16).then(function (n) {
        if (n == null) addMsg('bot', 'فتحت تبويب الطلاب. أعداد كل مرحلة ظاهرة في الشرائط تحت خانة البحث، ولسه بتتحسب دلوقتي.');
        else addMsg('bot', 'في ' + n + ' طالب في ' + it.stage + '.');
      });
      return;
    }
    var m = COUNTS[it.metric];
    if (!m) { addMsg('bot', 'الرقم ده مش ظاهر في اللوحة.'); return; }
    waitNumber(m.sel, 16).then(function (n) {
      if (n == null) { addMsg('bot', 'الرقم لسه بيتحمل. استنى ثانية وجرّب تاني.'); return; }
      var extra = (it.metric === 'pending' && n > 0) ? ' راجعهم من تبويب الطلاب.' : '';
      addMsg('bot', 'في ' + n + ' ' + m.label + '.' + extra);
    });
  }

  // كلمات أي سؤال مالي: للأدمن المحدود بنرد محليًا قبل أي حاجة تانية
  var MONEY_WORDS = /(فلوس|مبلغ|مدفوع|مدفوعات|دفعت|إيراد|ايراد|إيرادات|ايرادات|سعر|أسعار|اسعار|بكام|بكم|تكلفة|كوبون|كوبونات|خصم|خصومات|كارت|كروت|كارنيه|إجمالي|اجمالي|حصيلة|تحصيل|قيمة|قيم|ميزانية|دخل|أرباح|ارباح|فاتورة|فواتير|إيصال|ايصال|إيصالات|ايسالات)/i;

  function runIntent(it, rawText) {
    if (window.isLimitedAdmin && window.isLimitedAdmin() && MONEY_WORDS.test(String(rawText || ''))) {
      addMsg('bot', 'الأرقام المالية مش متاحة للأدمن المحدود.');
      return;
    }
    if (it.type === 'say') { addMsg('bot', it.text); return; }
    if (it.type === 'open') {
      var opened = openScreen(it.panel, it.element || null);
      addMsg('bot', opened ? it.text : 'الشاشة دي مش متاحة للأدمن المحدود.');
      return;
    }
    if (it.type === 'clarify') { addMsg('bot', it.text, it.suggestions); return; }
    if (it.type === 'count') { runCount(it); return; }
    // الأدمن المحدود: شاشة الإحصائيات والأرشيف مقفولة، بنرد محليًا من غير أي استهلاك
    if (window.isLimitedAdmin && window.isLimitedAdmin() &&
        /إحصائيات|احصائيات|الإحصاء|الاحصاء|أرشيف|ارشيف|الأرشيف/.test(rawText)) {
      addMsg('bot', 'شاشة الإحصائيات والأرشيف مش متاحة للأدمن المحدود.');
      return;
    }
    askAI(it, rawText);
  }

  /* ============================ 9) إرسال ============================ */
  function send(raw) {
    var text = String(raw || '').trim();
    if (!text || state.busy) return;
    addMsg('user', text);

    loadRegistry().then(function () {
      runIntent(resolveText(state.registry, text), text);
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
    return {
      used: raw.used,
      left: Math.max(0, AI_DAILY_LIMIT - raw.used),
      bump: function () { raw.used++; try { localStorage.setItem('aa_ai_quota', JSON.stringify(raw)); } catch (e) {} }
    };
  }

  /* السؤال اللي مالوش علاقة باللوحة: بنجرب AI، ولو مش متاح بنوضح ونقترح */
  function askAI(it, rawText) {
    var q = aiQuota();
    if (q.left <= 0) {
      fallbackClarify(it, 'وصلت لحد الأسئلة الحرة النهاردة (' + AI_DAILY_LIMIT + ').');
      return;
    }
    var client = sbClient();
    var tokenP = client
      ? client.auth.getSession().then(function (r) { return (r && r.data && r.data.session) ? r.data.session.access_token : ''; })
      : Promise.resolve('');

    setBusy(true);
    showTyping(true);

    tokenP.then(function (token) {
      return fetch(FN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (token || '') },
        body: JSON.stringify({ q: rawText || '', page: 'admin' })
      });
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { status: res.status, ok: res.ok, data: data || {} };
      });
    }).then(function (r) {
      showTyping(false);
      if (r.status === 404 || r.status === 503) { fallbackClarify(it, 'الأسئلة الحرة لسه مش متفعلة (إعداد المفتاح على السيرفر ناقص).'); return; }
      if (r.status === 429) { fallbackClarify(it, 'الأسئلة الحرة مش متاحة دلوقتي (محاولات كتير)، استنى شوية وجرّب تاني.'); return; }
      if (r.status === 401 || r.status === 403) { addMsg('bot', 'مش قادر أتحقق من صلاحية الأدمن. سجّل خروج ودخول تاني وجرّب.'); return; }
      if (!r.ok || !r.data || !r.data.answer) { fallbackClarify(it, 'السؤال ده مش من شغل اللوحة.'); return; }
      q.bump();
      addMsg('bot', r.data.answer);
      var panel = r.data.panel_id;
      var element = r.data.element_id;
      if (panel && screenName(panel)) {
        if (element && !selectorFor(panel, element)) element = null;
        openScreen(panel, element || null);
      }
    }).catch(function () {
      showTyping(false);
      fallbackClarify(it, 'مش قادر أوصل للسيرفر دلوقتي.');
    }).then(function () {
      setBusy(false);
    });
  }

  function fallbackClarify(it, note) {
    var text = it.text || 'مش فاهم قصدك.';
    if (note) text += '\n(' + note + ')';
    addMsg('bot', text, it.suggestions || null);
  }

  /* ============================ 10) تشغيل ============================ */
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

  /* واجهة صغيرة للتجربة والقياس (بتتنادي من سكربت الاختبار بس) */
  window.__AA_API = {
    norm: norm,
    tokens: tokens,
    buildIndex: buildIndex,
    resolve: function (registry, text) {
      var prev = state.registry, prevIdx = state.index;
      state.registry = registry;
      state.index = buildIndex(registry);
      try { return resolveText(registry, text); }
      finally { state.registry = prev; state.index = prevIdx; }
    },
    resolveLive: function (text) { return resolveText(state.registry, text); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
