/* تحسينات رفع الكورسات: لصق أسئلة دفعة واحدة، نسخ امتحان، مسودة تلقائية، خطوات، نشر آمن */
(function () {
  'use strict';

  /* ================= 1) محلل الأسئلة المنسوخة ================= */
  var LETTERS = 'أابجدهـوزabcdefABCDEF';
  var OPT_RE = /^\s*(?:\(?\s*([أابجدهوزA-Fa-f])\s*[\)\.\-:–]|[-•●▪◦])\s*(.*)$/;
  var Q_RE = /^\s*(?:س\s*\d*\s*[:\-\.\)–]|(?:Q|q)\s*\d*\s*[:\-\.\)]|\d+\s*[\.\-\)–:])\s*(.*)$/;
  var ANS_RE = /^\s*(?:الإجابة|الاجابة|الإجابه|الاجابه|إجابة|اجابة|Answer|ANS|Ans)(?:\s*الصحيحة)?\s*[:\-–]\s*(.+)$/;
  var MARK_RE = /^\s*[\*✓✔✅]+\s*|\s*[\*✓✔✅]+\s*$|\s*\((?:صح|صحيحة|✓)\)\s*$/g;

  function letterIndex(ch) {
    ch = ch.replace(/\s/g, '');
    var ar = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
    var alt = { 'ا': 0, 'ه': 4, 'هـ': 4, 'ز': 5 };
    var i = ar.indexOf(ch);
    if (i >= 0) return i;
    if (alt[ch] !== undefined) return alt[ch];
    var l = ch.toLowerCase();
    if (/^[a-f]$/.test(l)) return l.charCodeAt(0) - 97;
    return -1;
  }

  function parseQuestions(raw, defaultPoints) {
    var pts = Math.max(1, parseInt(defaultPoints) || 1);
    var lines = String(raw || '').replace(/\r/g, '').split('\n');
    var out = [], cur = null;
    function finish() {
      if (!cur) return;
      cur.text = cur.textLines.join('\n').trim();
      delete cur.textLines;
      if (cur.text || cur.options.length) {
        if (cur.options.length) {
          cur.type = 'mcq';
          if (cur.answerLetter !== undefined && cur.answerLetter >= 0 && cur.options[cur.answerLetter]) cur.options[cur.answerLetter].correct = true;
          cur.hasCorrect = cur.options.some(function (o) { return o.correct; });
        } else { cur.type = 'essay'; cur.hasCorrect = true; }
        delete cur.answerLetter;
        out.push(cur);
      }
      cur = null;
    }
    function start() { cur = { textLines: [], options: [], points: pts }; }

    lines.forEach(function (line) {
      var t = line.trim();
      if (!t) { if (cur && cur.options.length >= 2) finish(); return; }
      var am = t.match(ANS_RE);
      if (am && cur) {
        var ai = letterIndex(am[1].replace(/[\.\)\s]+$/g, '').replace(/^[\(\s]+/, '').slice(0, 2));
        if (ai < 0) ai = letterIndex(am[1].trim().charAt(0));
        cur.answerLetter = ai;
        return;
      }
      var om = t.match(OPT_RE);
      if (om && cur && (cur.textLines.length || cur.options.length)) {
        var txt = om[2], correct = false;
        if (MARK_RE.test(txt) || MARK_RE.test(t.replace(/^\s*\(?\s*[أابجدهوزA-Fa-f]\s*[\)\.\-:–]/, ''))) correct = true;
        MARK_RE.lastIndex = 0;
        txt = txt.replace(MARK_RE, '').trim();
        if (txt) { cur.options.push({ text: txt, correct: correct }); return; }
      }
      var qm = t.match(Q_RE);
      if (qm && qm[1] !== undefined) {
        if (cur && !cur.options.length && cur.textLines.length && !/^\s*\d/.test(t) && false) { /* لا شيء */ }
        finish(); start();
        if (qm[1].trim()) cur.textLines.push(qm[1].trim());
        return;
      }
      if (!cur) start();
      if (cur.options.length) { finish(); start(); }
      cur.textLines.push(t);
    });
    finish();
    return out;
  }

  /* ================= 2) نافذة اللصق ================= */
  function ensureModal(id, html) {
    var old = document.getElementById(id); if (old) old.remove();
    var m = document.createElement('div');
    m.id = id;
    m.className = 'fixed inset-0 z-[100001] bg-slate-950/80 flex items-end sm:items-center justify-center p-0 sm:p-4';
    m.innerHTML = '<div class="bg-white w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3 max-h-[92vh] overflow-y-auto" dir="rtl">' + html + '</div>';
    document.body.appendChild(m);
    return m;
  }


  /* ================= 2.5) استيراد من ملف (Word / PDF / صورة) ================= */
  var LIBS = {
    mammoth: 'https://cdn.jsdelivr.net/npm/mammoth@1.6.0/mammoth.browser.min.js',
    pdfjs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
    pdfworker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
    tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.0/dist/tesseract.min.js'
  };
  var loaded = {};
  function loadScript(key) {
    if (loaded[key]) return loaded[key];
    loaded[key] = new Promise(function (res, rej) {
      var sc = document.createElement('script'); sc.src = LIBS[key]; sc.onload = res;
      sc.onerror = function () { delete loaded[key]; rej(new Error('تعذر تحميل أداة القراءة، تأكد من النت')); };
      document.head.appendChild(sc);
    });
    return loaded[key];
  }
  function cleanText(t) {
    return String(t || '').normalize('NFKC').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n');
  }
  var AR_LET = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

  // Word: نحوّل لـ HTML عشان نحافظ على القوائم المرقمة (الخيارات غالبًا بتبقى قائمة تلقائية)
  async function readDocx(file) {
    await loadScript('mammoth');
    var buf = await file.arrayBuffer();
    var r = await mammoth.convertToHtml({ arrayBuffer: buf });
    var doc = new DOMParser().parseFromString('<div id="r">' + r.value + '</div>', 'text/html').getElementById('r');
    var lines = [], prevPara = false;
    function liText(li) { var c = li.cloneNode(true); [].forEach.call(c.querySelectorAll('ol,ul'), function (x) { x.remove(); }); return c.textContent.trim(); }
    function list(el, asOptions) {
      [].forEach.call(el.children, function (li, i) {
        if (li.tagName !== 'LI') return;
        var t = liText(li);
        if (asOptions) lines.push((AR_LET[i] || (i + 1)) + ') ' + t); else if (t) lines.push('س: ' + t);
        [].forEach.call(li.children, function (n) { if (n.tagName === 'OL' || n.tagName === 'UL') list(n, true); });
      });
    }
    [].forEach.call(doc.children, function (el) {
      if (el.tagName === 'OL' || el.tagName === 'UL') { list(el, prevPara); prevPara = false; lines.push(''); }
      else if (el.tagName === 'TABLE') { lines.push(el.textContent.trim()); prevPara = false; }
      else { var t = el.textContent.trim(); if (t) { lines.push(t); prevPara = true; } else { lines.push(''); prevPara = false; } }
    });
    return { text: cleanText(lines.join('\n')), note: 'ملف Word: القراءة دقيقة لو الأسئلة مكتوبة كنص. الجداول والصور جوه الملف مش بتتقرأ.' };
  }

  async function ocrCanvas(canvas, onStatus) {
    await loadScript('tesseract');
    onStatus('تشغيل OCR عربي (أول مرة بينزّل ملفات اللغة وممكن ياخد دقيقة)...');
    var r = await Tesseract.recognize(canvas, 'ara', { logger: function (m) { if (m.status === 'recognizing text') onStatus('جاري قراءة الصورة... ' + Math.round((m.progress || 0) * 100) + '%'); } });
    var low = [];
    (r.data.words || []).forEach(function (w) { if (w.text && w.text.length > 1 && w.confidence < 72 && !/^[\s\d\W]+$/.test(w.text) && low.indexOf(w.text) < 0) low.push(w.text); });
    LAST.low = (LAST.low || []).concat(low);
    try { LAST.images = (LAST.images || []).concat([canvas.toDataURL('image/jpeg', 0.7)]); } catch (e) { }
    return r.data.text || '';
  }
  var LAST = {};
  async function imageToCanvas(file) {
    var bmp = await createImageBitmap(file);
    var max = 2200, sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
    var c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    var d = g.getImageData(0, 0, c.width, c.height), a = d.data;
    for (var i = 0; i < a.length; i += 4) { var y = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]; y = y > 170 ? 255 : (y < 90 ? 0 : y); a[i] = a[i + 1] = a[i + 2] = y; }
    g.putImageData(d, 0, 0); return c;
  }
  async function plainCanvas(source, max) {
    var c = document.createElement('canvas'), w, h, src;
    if (source instanceof Blob) { src = await createImageBitmap(source); } else src = source;
    w = src.width; h = src.height; var sc = Math.min(1, max / Math.max(w, h));
    c.width = Math.round(w * sc); c.height = Math.round(h * sc);
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  async function aiReadCanvas(canvas, onStatus) {
    onStatus('جاري القراءة بالذكاء الاصطناعي (Gemini)...');
    var dataUrl = canvas.toDataURL('image/jpeg', 0.85), b64 = dataUrl.split(',')[1];
    var sess = await _supabase.auth.getSession(), tok = sess && sess.data && sess.data.session && sess.data.session.access_token;
    if (!tok) throw new Error('سجّل دخول تاني');
    var ctrl = new AbortController(), to = setTimeout(function () { ctrl.abort(); }, 100000);
    try {
      var resp = await fetch(SUPABASE_URL + '/functions/v1/ai-import-questions', { method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok, 'apikey': SUPABASE_ANON_KEY }, body: JSON.stringify({ mime: 'image/jpeg', data: b64 }) });
      var j = await resp.json().catch(function () { return {}; });
      if (!resp.ok || !j.text) { var e = new Error(j.error === 'daily_cap' ? 'وصلت للحد اليومي للقراءة بالذكاء الاصطناعي' : (j.error || ('خطأ ' + resp.status))); e.code = j.error; throw e; }
      LAST.images = (LAST.images || []).concat([dataUrl]);
      return j.text.replace(/^```\w*\n?|```$/g, '');
    } finally { clearTimeout(to); }
  }
  async function readImage(file, onStatus) {
    try {
      var pc = await plainCanvas(file, 2000);
      var at = await aiReadCanvas(pc, onStatus);
      return { text: cleanText(at), note: 'صورة اتقرت بالذكاء الاصطناعي (Gemini). دقيقة جدًا في النص، لكن راجع كل سؤال والإجابات الصحيحة المتعلّم عليها قبل الإضافة.', approx: true, ai: true };
    } catch (e) { onStatus('الذكاء الاصطناعي مش متاح دلوقتي (' + e.message + ')، بنستخدم القراءة العادية (أقل دقة)...'); LAST.aiError = e.message; }
    var c = await imageToCanvas(file);
    var t = await ocrCanvas(c, onStatus);
    return { text: cleanText(t).replace(/^(\s*)آ(\s*[\)\.\-:])/gm, '$1أ$2'), note: 'صورة: قراءة تقريبية (OCR عادي' + (LAST.aiError ? '، لأن الذكاء الاصطناعي مش متاح: ' + LAST.aiError : '') + '). راجع كل سؤال، خصوصًا التشكيل والحروف المتشابهة.', approx: true };
  }
  async function readPdf(file, onStatus) {
    await loadScript('pdfjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc = LIBS.pdfworker;
    var pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    var out = [], ocrPages = 0, aiPages = 0;
    for (var n = 1; n <= pdf.numPages; n++) {
      onStatus('قراءة صفحة ' + n + ' من ' + pdf.numPages + '...');
      var page = await pdf.getPage(n), tc = await page.getTextContent(), lines = [], cur = '', lastY = null;
      tc.items.forEach(function (it) {
        if (!it.str && !it.hasEOL) return;
        var y = it.transform ? Math.round(it.transform[5]) : 0;
        if (lastY !== null && Math.abs(y - lastY) > 3 && cur) { lines.push(cur); cur = ''; }
        cur += it.str; lastY = y;
        if (it.hasEOL && cur) { lines.push(cur); cur = ''; }
      });
      if (cur) lines.push(cur);
      var txt = lines.join('\n');
      if (txt.replace(/\s/g, '').length < 20) {
        var vp = page.getViewport({ scale: 2 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: g, viewport: vp }).promise;
        try { txt = await aiReadCanvas(c, onStatus); aiPages++; } catch (e) { txt = await ocrCanvas(c, onStatus); }
        ocrPages++;
      }
      out.push(txt);
    }
    return { text: cleanText(out.join('\n\n')), approx: ocrPages > 0,
      note: ocrPages ? ('PDF ممسوح ضوئيًا: ' + ocrPages + ' صفحة (' + aiPages + ' بالذكاء الاصطناعي والباقي OCR عادي أقل دقة).') : 'PDF نصي: القراءة غالبًا دقيقة، بس لو الحروف العربي طلعت مقطعة أو مقلوبة فده من طريقة تصدير الملف، استخدم نسخ ولصق أو ملف Word.' };
  }
  async function extractFromFile(file, onStatus) {
    LAST = {};
    var n = (file.name || '').toLowerCase();
    if (/\.docx$/.test(n)) return readDocx(file);
    if (/\.doc$/.test(n)) throw new Error('صيغة .doc القديمة مش مدعومة، احفظ الملف كـ .docx من Word');
    if (/\.pdf$/.test(n) || file.type === 'application/pdf') return readPdf(file, onStatus);
    if (/^image\//.test(file.type) || /\.(png|jpe?g|webp|bmp)$/.test(n)) return readImage(file, onStatus);
    throw new Error('نوع الملف مش مدعوم (Word أو PDF أو صورة)');
  }
  window.__extractFromFile = extractFromFile; window.__lastExtract = function () { return LAST; };

  var EXAMPLE = 'س: ما هو الفاعل في جملة "جاء الطالب"؟\nأ) جاء\nب) *الطالب\nج) الجملة كلها\n\nس: اذكر مثالا على اسم المفعول\nأ) مكتوب\nب) كاتب\nج) كتابة\nالإجابة: أ\n\nسؤال مقالي بدون خيارات يتحول لمقالي تلقائيا';

  function openBulkPaste(container) {
    var m = ensureModal('bulk-paste-modal',
      '<div class="flex justify-between items-center"><h3 class="font-black text-slate-900 text-sm">لصق أسئلة كتير مرة واحدة</h3><button id="bp-x" class="text-gray-400 text-lg px-2">✕</button></div>' +
      '<p class="text-[11px] font-semibold text-gray-500 leading-6">الصق الأسئلة بأي ترتيب: السؤال في سطر (يبدأ بـ س: أو رقم)، وكل خيار في سطر (أ) ب) ج) د))، وحط * قبل الخيار الصحيح، أو اكتب سطر "الإجابة: ب". سؤال من غير خيارات بيبقى مقالي.</p>' +
      '<div class="flex flex-wrap gap-2"><button id="bp-ex" type="button" class="text-[11px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">حط مثال</button>' +
      '<button id="bp-file" type="button" class="text-[11px] font-black text-sky-700 bg-sky-50 border border-sky-200 px-3 py-1.5 rounded-lg"><i class="fa-solid fa-file-arrow-up"></i> رفع ملف (Word / PDF / صورة)</button>' +
      '<input id="bp-file-in" type="file" accept=".docx,.pdf,image/*" class="hidden"></div>' +
      '<div id="bp-side" class="hidden space-y-2"><div class="flex justify-between items-center"><span class="text-[11px] font-black text-gray-600">الصورة الأصلية للمقارنة (دوس عليها للتكبير)</span><button id="bp-sidex" type="button" class="text-[11px] text-gray-400 font-bold">إخفاء</button></div><div id="bp-imgs" class="max-h-56 overflow-auto rounded-xl border border-gray-200 bg-gray-50"></div><div id="bp-low" class="hidden"></div></div>' +
      '<div id="bp-status" class="hidden text-[11px] font-bold rounded-xl p-2.5"></div>' +
      '<textarea id="bp-text" rows="10" class="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold leading-6" placeholder="الصق الأسئلة هنا..."></textarea>' +
      '<div class="flex items-center gap-2"><label class="text-[11px] font-bold text-gray-600">درجة كل سؤال</label><input id="bp-pts" type="number" min="1" value="1" class="w-16 px-2 py-1.5 border border-gray-200 rounded-lg text-xs font-bold"></div>' +
      '<div id="bp-prev" class="text-[11px] font-bold text-gray-500 bg-gray-50 rounded-xl p-3 max-h-40 overflow-y-auto">لسه ما فيش أسئلة.</div>' +
      '<button id="bp-add" type="button" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-3 rounded-xl text-xs">إضافة الأسئلة للامتحان</button>');
    var ta = m.querySelector('#bp-text'), pts = m.querySelector('#bp-pts'), prev = m.querySelector('#bp-prev'), cur = [];
    function refresh() {
      cur = parseQuestions(ta.value, pts.value);
      if (!cur.length) { prev.textContent = 'لسه ما فيش أسئلة.'; return; }
      var noAns = cur.filter(function (q) { return !q.hasCorrect; }).length;
      var ess = cur.filter(function (q) { return q.type === 'essay'; }).length;
      prev.innerHTML = '<div class="text-emerald-700 font-black mb-1">اتعرّف على ' + cur.length + ' سؤال' + (ess ? ' (منها ' + ess + ' مقالي)' : '') + '</div>' +
        (noAns ? '<div class="text-red-600 mb-1">⚠️ ' + noAns + ' سؤال من غير إجابة صحيحة محددة، حدّدها بعد الإضافة.</div>' : '') +
        cur.map(function (q, i) { return '<div class="truncate">' + (i + 1) + '. ' + escapeHtml(q.text) + ' <span class="text-gray-400">(' + (q.type === 'essay' ? 'مقالي' : q.options.length + ' خيارات') + (q.hasCorrect ? '' : ' - بدون إجابة') + ')</span></div>'; }).join('');
    }
    ta.oninput = refresh; pts.oninput = refresh;
    m.querySelector('#bp-x').onclick = function () { m.remove(); };
    m.querySelector('#bp-ex').onclick = function () { ta.value = EXAMPLE; refresh(); };
    var stEl = m.querySelector('#bp-status'), fin = m.querySelector('#bp-file-in');
    function status(t, cls) { stEl.className = 'text-[11px] font-bold rounded-xl p-2.5 ' + (cls || 'bg-sky-50 text-sky-800'); stEl.textContent = t; }
    function showSide(x) {
      var side = m.querySelector('#bp-side'), box = m.querySelector('#bp-imgs'), low = m.querySelector('#bp-low');
      box.innerHTML = ''; low.innerHTML = '';
      if (!x.images || !x.images.length) { side.classList.add('hidden'); return; }
      side.classList.remove('hidden');
      x.images.forEach(function (u) {
        var im = document.createElement('img'); im.src = u; im.style.cssText = 'width:100%;cursor:zoom-in;display:block';
        im.onclick = function () { var z = im.style.width === '100%'; im.style.width = z ? '260%' : '100%'; im.style.cursor = z ? 'zoom-out' : 'zoom-in'; };
        box.appendChild(im);
      });
      if (x.low && x.low.length) {
        low.className = 'text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5';
        low.innerHTML = 'كلمات القراءة فيها مش متأكدة (دوس على الكلمة تلاقيها في النص): ';
        x.low.slice(0, 40).forEach(function (w) {
          var b = document.createElement('button'); b.type = 'button'; b.textContent = w;
          b.className = 'inline-block m-0.5 px-2 py-0.5 bg-white border border-amber-300 rounded-lg text-[11px] font-black';
          b.onclick = function () { var i = ta.value.indexOf(w); if (i >= 0) { ta.focus(); ta.setSelectionRange(i, i + w.length); } };
          low.appendChild(b);
        });
      }
    }
    m.querySelector('#bp-sidex').onclick = function () { m.querySelector('#bp-side').classList.add('hidden'); };
    m.querySelector('#bp-file').onclick = function () { fin.click(); };
    fin.onchange = async function () {
      var f = fin.files[0]; if (!f) return;
      status('جاري قراءة الملف...');
      try {
        var r = await extractFromFile(f, function (t) { status(t); });
        ta.value = r.text; refresh(); showSide(window.__lastExtract());
        if (!cur.length) status('اتقرأ الملف لكن مفيش أسئلة اتعرّفت. راجع النص تحت وعدّل الصياغة (س: / أ) ب) ج)) أو الصق الأسئلة بإيدك.', 'bg-amber-50 text-amber-800');
        else status('✔️ ' + r.note + ' راجع النص والأسئلة تحت قبل الإضافة. مفيش حاجة بتتحفظ لحد ما تضغط "إضافة".', r.approx ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800');
      } catch (err) { console.error(err); status('تعذر قراءة الملف: ' + err.message, 'bg-red-50 text-red-700'); }
      fin.value = '';
    };
    m.querySelector('#bp-add').onclick = function () {
      if (!cur.length) { showNotification('الصق الأسئلة الأول', 'error'); return; }
      var skipEmpty = container.querySelectorAll('.question-block');
      // لو الامتحان فيه سؤال فاضي واحد فقط نشيله
      if (skipEmpty.length === 1 && !skipEmpty[0].querySelector('.q-text').value.trim() && ![].some.call(skipEmpty[0].querySelectorAll('.opt-text'), function (o) { return o.value.trim(); })) skipEmpty[0].remove();
      cur.forEach(function (q) { addQuestionToContainer(container, { text: q.text, points: q.points, type: q.type, options: q.options.slice(0, MAX_OPTIONS) }); });
      m.remove();
      showNotification('تمت إضافة ' + cur.length + ' سؤال', 'success');
      scheduleSave();
    };
  }

  /* ================= 3) نسخ امتحان ================= */
  function questionsOf(container) {
    return [].map.call(container.querySelectorAll('.question-block'), function (b) { return readQuestionBlock(b); })
      .filter(function (q) { return q.text; });
  }
  function copyInto(container, qs) {
    var blocks = container.querySelectorAll('.question-block');
    if (blocks.length === 1 && !blocks[0].querySelector('.q-text').value.trim()) blocks[0].remove();
    qs.forEach(function (q) {
      addQuestionToContainer(container, { text: q.text, passage: q.passage, points: q.points, type: q.type,
        options: (q.options || []).map(function (o) { return { text: o.text, correct: !!o.correct }; }) });
    });
    scheduleSave();
  }

  async function openCopyExam(container, partEl) {
    var parts = partsEls().filter(function (p) { return p !== partEl && p.querySelector('.questions-container .question-block'); });
    var m = ensureModal('copy-exam-modal',
      '<div class="flex justify-between items-center"><h3 class="font-black text-slate-900 text-sm">نسخ أسئلة من امتحان</h3><button id="ce-x" class="text-gray-400 text-lg px-2">✕</button></div>' +
      '<div id="ce-local" class="space-y-1.5"></div>' +
      '<div class="text-[11px] font-black text-gray-500 pt-1">أو من امتحان موجود في المنصة:</div>' +
      '<input id="ce-q" placeholder="ابحث باسم الامتحان أو الكورس..." class="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold">' +
      '<div id="ce-db" class="space-y-1.5 text-xs font-bold text-gray-500">جاري التحميل...</div>');
    m.querySelector('#ce-x').onclick = function () { m.remove(); };
    var loc = m.querySelector('#ce-local');
    loc.innerHTML = parts.length ? '<div class="text-[11px] font-black text-gray-500">من أجزاء تانية في نفس الكورس:</div>' : '';
    parts.forEach(function (p) {
      var idx = partsEls().indexOf(p) + 1, n = p.querySelectorAll('.questions-container .question-block').length;
      var b = document.createElement('button'); b.type = 'button';
      b.className = 'w-full text-right px-3 py-2.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl text-xs font-black text-emerald-800';
      b.textContent = 'الجزء ' + idx + ' (' + (p.querySelector('.part-exam-title').value || 'بدون عنوان') + ') - ' + n + ' سؤال';
      b.onclick = function () { copyInto(container, questionsOf(p.querySelector('.questions-container'))); m.remove(); showNotification('تم نسخ الأسئلة', 'success'); };
      loc.appendChild(b);
    });
    var dbEl = m.querySelector('#ce-db'), all = [];
    try {
      var r = await _supabase.from('exams').select('id, title, created_at, courses(title)').order('created_at', { ascending: false }).limit(150);
      if (r.error) throw r.error; all = r.data || [];
    } catch (e) { dbEl.textContent = 'تعذر تحميل الامتحانات: ' + e.message; return; }
    function draw() {
      var q = m.querySelector('#ce-q').value.trim().toLowerCase();
      var list = all.filter(function (x) { return !q || (x.title || '').toLowerCase().includes(q) || ((x.courses && x.courses.title) || '').toLowerCase().includes(q); }).slice(0, 40);
      dbEl.innerHTML = '';
      if (!list.length) { dbEl.textContent = 'لا توجد نتائج.'; return; }
      list.forEach(function (x) {
        var b = document.createElement('button'); b.type = 'button';
        b.className = 'w-full text-right px-3 py-2.5 bg-gray-50 hover:bg-blue-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800';
        b.innerHTML = escapeHtml(x.title || 'امتحان') + '<span class="block text-[10px] text-gray-400 font-semibold">' + escapeHtml((x.courses && x.courses.title) || 'بدون كورس') + '</span>';
        b.onclick = async function () {
          b.textContent = 'جاري النسخ...';
          try {
            var qr = await _supabase.rpc('admin_get_exam_questions', { p_exam_id: x.id });
            if (qr.error) throw qr.error;
            var qs = (qr.data || []).map(function (q) {
              return { text: q.question_text, points: q.points, passage: q.passage, type: q.question_type === 'essay' ? 'essay' : 'mcq',
                options: (q.options || []).sort(function (a, b2) { return String(a.id) < String(b2.id) ? -1 : 1; }).map(function (o) { return { text: o.option_text, correct: o.is_correct }; }) };
            });
            if (!qs.length) { showNotification('الامتحان ده مفيهوش أسئلة', 'info'); b.textContent = x.title; return; }
            copyInto(container, qs);
            m.remove(); showNotification('تم نسخ ' + qs.length + ' سؤال', 'success');
          } catch (e) { showNotification('تعذر النسخ: ' + e.message, 'error'); }
        };
        dbEl.appendChild(b);
      });
    }
    m.querySelector('#ce-q').oninput = draw; draw();
  }

  /* ================= 4) أدوات على الأسئلة والأجزاء ================= */
  var style = document.createElement('style');
  style.textContent = '.opt-correct{width:1.3rem!important;height:1.3rem!important}.q-tool{min-width:1.9rem;height:1.9rem}#courseForm textarea,#courseForm input[type=text],#courseForm input[type=url],#courseForm input[type=number]{font-size:16px}@media(min-width:640px){#courseForm textarea,#courseForm input[type=text],#courseForm input[type=url],#courseForm input[type=number]{font-size:inherit}}';
  style.textContent += '@media(max-width:639px){#panel-course>div{padding:.75rem!important}#step-builder{padding:.65rem!important}#lecture-parts-container>div{padding:.6rem!important}#lecture-parts-container .question-block>div:last-child{padding:.5rem!important}}';
  document.head.appendChild(style);

  var origCreateQ = window.createQuestionBlock;
  window.createQuestionBlock = function (q) {
    var b = origCreateQ(q);
    var bar = b.querySelector('.flex.items-center.gap-2');
    if (bar) {
      var mk = function (icon, title, fn) {
        var x = document.createElement('button'); x.type = 'button'; x.title = title;
        x.className = 'q-tool text-slate-300 hover:text-white bg-slate-700/70 hover:bg-slate-600 rounded-lg text-[11px] font-black px-1.5';
        x.innerHTML = '<i class="fa-solid ' + icon + '"></i>'; x.onclick = fn; return x;
      };
      bar.insertBefore(mk('fa-arrow-up', 'تحريك لأعلى', function () { var p = b.previousElementSibling; if (p) { b.parentElement.insertBefore(b, p); renumberQuestions(b.parentElement); scheduleSave(); } }), bar.firstChild);
      bar.insertBefore(mk('fa-arrow-down', 'تحريك لأسفل', function () { var n = b.nextElementSibling; if (n && n.classList.contains('question-block')) { b.parentElement.insertBefore(n, b); renumberQuestions(b.parentElement); scheduleSave(); } }), bar.children[1]);
      bar.insertBefore(mk('fa-copy', 'تكرار السؤال', function () {
        var d = readQuestionBlock(b);
        var nb = createQuestionBlock({ text: d.text, passage: d.passage, points: d.points, type: d.type, options: d.options.map(function (o) { return { text: o.text, correct: o.correct }; }) });
        b.parentElement.insertBefore(nb, b.nextSibling); renumberQuestions(b.parentElement); scheduleSave();
      }), bar.children[2]);
    }
    return b;
  };
  // Enter في خيار = الانتقال للخيار التالي أو إضافة خيار جديد
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target.classList || !e.target.classList.contains('opt-text')) return;
    e.preventDefault();
    var row = e.target.closest('.opt-row'), next = row.nextElementSibling;
    if (!next) { var blk = row.closest('.question-block'); if (!e.target.value.trim()) return; addOptionRow(blk); next = row.nextElementSibling; }
    if (next) next.querySelector('.opt-text').focus();
  });

  function partsEls() { return [].slice.call(document.querySelectorAll('#lecture-parts-container > div.bg-slate-800\\/90')); }

  function renumberParts() {
    var ps = partsEls();
    ps.forEach(function (p, i) {
      var head = p.firstElementChild && p.firstElementChild.querySelector('span.text-xs');
      if (head) head.innerHTML = '<span class="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center text-[10px] font-black">' + (i + 1) + '</span> الجزء رقم (' + (i + 1) + ') من المحاضرة';
    });
  }

  function decoratePart(p) {
    if (p.dataset.plus) return; p.dataset.plus = '1';
    var head = p.firstElementChild;
    head.classList.add('flex-wrap', 'gap-2');
    var tools = document.createElement('div');
    tools.className = 'flex items-center gap-1.5 flex-nowrap order-3 w-full sm:w-auto sm:order-none';
    var mk = function (icon, label, fn, cls) {
      var x = document.createElement('button'); x.type = 'button'; x.title = label;
      x.className = 'q-tool text-slate-200 bg-slate-700/70 hover:bg-slate-600 rounded-lg text-[11px] font-black px-2 ' + (cls || '');
      x.innerHTML = '<i class="fa-solid ' + icon + '"></i>'; x.onclick = fn; return x;
    };
    tools.appendChild(mk('fa-arrow-up', 'تحريك الجزء لأعلى', function () { var pr = p.previousElementSibling; if (pr) { p.parentElement.insertBefore(p, pr); renumberParts(); scheduleSave(); } }));
    tools.appendChild(mk('fa-arrow-down', 'تحريك الجزء لأسفل', function () { var n = p.nextElementSibling; if (n) { p.parentElement.insertBefore(n, p); renumberParts(); scheduleSave(); } }));
    tools.appendChild(mk('fa-copy', 'تكرار الجزء', function () { duplicatePart(p); }));
    var del = head.querySelector('button[onclick^="removeLecturePart"]');
    head.insertBefore(tools, del || null);
    if (!del) {
      var d2 = document.createElement('button'); d2.type = 'button';
      d2.className = 'text-red-400 hover:text-red-300 text-xs font-bold flex items-center gap-1 bg-red-500/10 px-2.5 py-1 rounded-lg border border-red-500/20';
      d2.innerHTML = '<i class="fa-solid fa-trash-can"></i> حذف الجزء';
      d2.onclick = function () { if (partsEls().length <= 1) { showNotification('لازم يفضل جزء واحد على الأقل', 'info'); return; } removeLecturePart(p.id); renumberParts(); scheduleSave(); };
      head.appendChild(d2);
    } else {
      del.addEventListener('click', function () { setTimeout(function () { renumberParts(); scheduleSave(); }, 0); });
    }
    // أزرار الامتحان
    var addBtn = p.querySelector('button[onclick^="addQuestionToPart"]');
    if (addBtn) {
      var qc = p.querySelector('.questions-container');
      var row = document.createElement('div'); row.className = 'grid grid-cols-2 gap-2 mt-2';
      var b1 = document.createElement('button'); b1.type = 'button';
      b1.className = 'text-xs font-black bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-3 py-2.5 rounded-lg flex items-center gap-1.5 justify-center';
      b1.innerHTML = '<i class="fa-solid fa-paste"></i> لصق أسئلة'; b1.onclick = function () { openBulkPaste(qc); };
      var b2 = document.createElement('button'); b2.type = 'button';
      b2.className = 'text-xs font-black bg-sky-500/15 text-sky-300 border border-sky-500/30 px-3 py-2.5 rounded-lg flex items-center gap-1.5 justify-center';
      b2.innerHTML = '<i class="fa-solid fa-clone"></i> نسخ امتحان'; b2.onclick = function () { openCopyExam(qc, p); };
      row.appendChild(b1); row.appendChild(b2);
      addBtn.parentElement.insertBefore(row, addBtn);
      addBtn.classList.remove('mt-2');
    }
  }

  function duplicatePart(p) {
    addNewLecturePart();
    var ps = partsEls(), np = ps[ps.length - 1];
    np.querySelector('.part-title').value = p.querySelector('.part-title').value + ' (نسخة)';
    np.querySelector('.part-video-url').value = p.querySelector('.part-video-url').value;
    np.querySelector('.part-exam-title').value = p.querySelector('.part-exam-title').value;
    np.querySelector('.part-exam-duration').value = p.querySelector('.part-exam-duration').value;
    var src = questionsOf(p.querySelector('.questions-container'));
    var dst = np.querySelector('.questions-container');
    src.forEach(function (q) { addQuestionToContainer(dst, { text: q.text, passage: q.passage, points: q.points, type: q.type, options: q.options.map(function (o) { return { text: o.text, correct: o.correct }; }) }); });
    p.parentElement.insertBefore(np, p.nextSibling);
    renumberParts(); scheduleSave();
    showNotification('تم تكرار الجزء (الـ PDF لا يتكرر، ارفعه تاني لو محتاجه)', 'success');
  }

  var origAddPart = window.addNewLecturePart;
  window.addNewLecturePart = function () {
    origAddPart();
    var ps = partsEls(); decoratePart(ps[ps.length - 1]); renumberParts(); scheduleSave();
  };
  window.openBulkPaste = openBulkPaste; window.openCopyExam = openCopyExam;
  window.__parseQuestions = parseQuestions;

  /* ================= 5) مسودة تلقائية ================= */
  var DRAFT_KEY = 'courseDraft_v2', saveTimer = null, restoring = false;
  function snapshot() {
    return {
      at: Date.now(),
      f: { title: val('titleInput'), desc: val('descInput'), price: val('priceInput'), stage: val('stageInput'), term: val('termInput') },
      parts: partsEls().map(function (p) {
        return { title: p.querySelector('.part-title').value, video: p.querySelector('.part-video-url').value,
          examTitle: p.querySelector('.part-exam-title').value, examDur: p.querySelector('.part-exam-duration').value,
          qs: [].map.call(p.querySelectorAll('.questions-container .question-block'), function (b) { return readQuestionBlock(b); }) };
      })
    };
  }
  function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  function isEmpty(s) {
    return !s.f.title && !s.f.desc && !s.f.price && s.parts.every(function (p) { return !p.title && !p.video && !p.examTitle && !p.qs.length; });
  }
  function scheduleSave() {
    if (restoring) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { var s = snapshot(); if (isEmpty(s)) localStorage.removeItem(DRAFT_KEY); else localStorage.setItem(DRAFT_KEY, JSON.stringify(s)); setSavedLabel(); } catch (e) { /* ignore */ }
    }, 600);
  }
  function setSavedLabel() {
    var l = document.getElementById('draft-label'); if (l) l.textContent = 'تم حفظ المسودة تلقائيًا ' + new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }
  function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ } }
  function restoreDraft(s) {
    restoring = true;
    try {
      var set = function (id, v) { var e = document.getElementById(id); if (e && v != null) e.value = v; };
      set('titleInput', s.f.title); set('descInput', s.f.desc); set('priceInput', s.f.price); set('stageInput', s.f.stage); set('termInput', s.f.term);
      document.getElementById('lecture-parts-container').innerHTML = ''; lectureParts = [];
      (s.parts.length ? s.parts : [{ qs: [] }]).forEach(function (pd) {
        addNewLecturePart();
        var ps = partsEls(), p = ps[ps.length - 1];
        p.querySelector('.part-title').value = pd.title || ''; p.querySelector('.part-video-url').value = pd.video || '';
        p.querySelector('.part-exam-title').value = pd.examTitle || ''; p.querySelector('.part-exam-duration').value = pd.examDur || '';
        var qc = p.querySelector('.questions-container');
        (pd.qs || []).forEach(function (q) { addQuestionToContainer(qc, { text: q.text, passage: q.passage, points: q.points, type: q.type, options: (q.options || []).map(function (o) { return { text: o.text, correct: o.correct }; }) }); });
      });
      renumberParts();
    } finally { restoring = false; }
  }
  function showDraftBanner() {
    var raw; try { raw = localStorage.getItem(DRAFT_KEY); } catch (e) { return; }
    if (!raw) return;
    var s; try { s = JSON.parse(raw); } catch (e) { return; }
    if (isEmpty(s)) return;
    var form = document.getElementById('courseForm');
    var bar = document.createElement('div');
    bar.id = 'draft-banner';
    bar.className = 'bg-amber-50 border border-amber-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2';
    bar.innerHTML = '<div class="text-xs font-black text-amber-800">📝 فيه مسودة كورس محفوظة' + (s.f.title ? ': ' + escapeHtml(s.f.title) : '') + ' <span class="font-semibold text-amber-700">(' + new Date(s.at).toLocaleString('ar-EG') + ')</span></div>' +
      '<div class="flex gap-2"><button type="button" id="dr-restore" class="bg-amber-600 text-white text-xs font-black px-3 py-2 rounded-xl">استرجاع</button><button type="button" id="dr-drop" class="bg-white border border-amber-300 text-amber-800 text-xs font-black px-3 py-2 rounded-xl">تجاهل ومسح</button></div>';
    form.parentElement.insertBefore(bar, form);
    bar.querySelector('#dr-restore').onclick = function () { restoreDraft(s); bar.remove(); showNotification('تم استرجاع المسودة (الصور وملفات الـ PDF لازم تترفع تاني)', 'success'); goStep(1); };
    bar.querySelector('#dr-drop').onclick = function () { clearDraft(); bar.remove(); };
  }

  /* ================= 6) خطوات + مراجعة ================= */
  var step = 1;
  function secs() {
    var f = document.getElementById('courseForm');
    return { info: document.getElementById('step-info'), builder: document.getElementById('step-builder'), submit: document.getElementById('submitBtn'), review: document.getElementById('review-box'), nav: document.getElementById('step-nav'), bar: document.getElementById('step-bar') };
  }
  function goStep(n) {
    n = Math.min(3, Math.max(1, n)); step = n; var s = secs();
    s.info.classList.toggle('hidden', n !== 1);
    s.builder.classList.toggle('hidden', n !== 2);
    s.review.classList.toggle('hidden', n !== 3);
    s.submit.classList.toggle('hidden', n !== 3);
    document.getElementById('publish-progress').classList.toggle('hidden', n !== 3);
    s.nav.querySelector('#st-prev').classList.toggle('invisible', n === 1);
    s.nav.querySelector('#st-next').classList.toggle('hidden', n === 3);
    [].forEach.call(s.bar.querySelectorAll('[data-st]'), function (e) {
      var k = +e.dataset.st, on = k === n, done = k < n;
      e.className = 'flex-1 text-center py-2 rounded-xl text-[11px] font-black transition-all ' + (on ? 'bg-emerald-600 text-white shadow' : done ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-gray-100 text-gray-400');
    });
    if (n === 3) renderReview();
    window.scrollTo({ top: Math.max(0, secs().bar.getBoundingClientRect().top + window.scrollY - 70), behavior: 'smooth' });
  }

  function validateInfo() {
    var errs = [];
    if (!val('titleInput').trim()) errs.push('اكتب اسم الكورس');
    if (!val('descInput').trim()) errs.push('اكتب وصف الكورس');
    var pr = parseFloat(val('priceInput')); if (isNaN(pr) || pr < 0) errs.push('اكتب سعر الكورس (0 للمجاني)');
    return errs;
  }
  function validateParts() {
    var errs = [], ps = partsEls();
    if (!ps.length) errs.push('أضف جزء واحد على الأقل');
    ps.forEach(function (p, i) {
      var n = 'الجزء ' + (i + 1);
      if (!p.querySelector('.part-title').value.trim()) errs.push(n + ': اكتب عنوان الجزء');
      var v = p.querySelector('.part-video-url').value.trim();
      if (!v) errs.push(n + ': رابط الفيديو مطلوب'); else if (!/^https?:\/\/\S+\.\S+/.test(v)) errs.push(n + ': رابط الفيديو غير صالح (لازم يبدأ بـ https://)');
      var qc = p.querySelector('.questions-container'), nq = qc.querySelectorAll('.question-block').length;
      var et = p.querySelector('.part-exam-title').value.trim();
      if (nq && !et) errs.push(n + ': اكتب عنوان الامتحان');
      if (et && !nq) errs.push(n + ': الامتحان "' + et + '" ملوش أسئلة، أضف أسئلة أو امسح العنوان');
      var e = validateQuestionBlocks(qc); if (e) errs.push(n + ' - ' + e);
    });
    return errs;
  }
  function renderReview() {
    var ps = partsEls(), nQ = 0, nE = 0;
    ps.forEach(function (p) { var q = p.querySelectorAll('.questions-container .question-block').length; nQ += q; if (q) nE++; });
    var errs = validateInfo().concat(validateParts());
    var img = document.getElementById('imageFileInput').files[0];
    secs().review.innerHTML =
      '<div class="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 space-y-2">' +
      '<h3 class="text-sm font-black text-slate-900">مراجعة قبل النشر</h3>' +
      '<div class="text-xs font-bold text-slate-700 leading-7">📚 ' + escapeHtml(val('titleInput') || '---') + '<br>🎓 ' + escapeHtml(val('stageInput')) + ' | ' + escapeHtml(val('termInput')) + ' | 💵 ' + (window.isLimitedAdmin && window.isLimitedAdmin() ? '—' : (parseFloat(val('priceInput')) > 0 ? val('priceInput') + ' ج.م' : 'مجاني')) + '<br>🖼️ ' + (img ? 'صورة غلاف مرفقة' : 'بدون صورة غلاف') + '<br>🎬 ' + ps.length + ' جزء | 📝 ' + nE + ' امتحان | ❓ ' + nQ + ' سؤال</div>' +
      '<div class="space-y-1">' + ps.map(function (p, i) { return '<div class="text-[11px] font-bold text-gray-600 truncate">' + (i + 1) + '. ' + escapeHtml(p.querySelector('.part-title').value || 'بدون عنوان') + ' <span class="text-gray-400">(' + p.querySelectorAll('.questions-container .question-block').length + ' سؤال' + (p.querySelector('.part-pdf-file').files.length ? ' + PDF' : '') + ')</span></div>'; }).join('') + '</div>' +
      (errs.length ? '<div class="bg-red-50 border border-red-200 rounded-xl p-3 text-[11px] font-black text-red-700 space-y-1"><div>لازم تصلح قبل النشر:</div>' + errs.map(function (e) { return '<div>• ' + escapeHtml(e) + '</div>'; }).join('') + '</div>' : '<div class="text-[11px] font-black text-emerald-700">✔️ كل البيانات تمام. الكورس هيترفع مخفي وبعد ما كل حاجة تنجح بيظهر للطلاب.</div>') +
      '</div>';
    secs().submit.disabled = errs.length > 0;
    secs().submit.classList.toggle('opacity-50', errs.length > 0);
  }

  function setupWizard() {
    var form = document.getElementById('courseForm');
    if (!form || document.getElementById('step-bar')) return;
    form.children[0].id = 'step-info'; form.children[1].id = 'step-builder';
    var bar = document.createElement('div'); bar.id = 'step-bar'; bar.className = 'flex gap-2';
    bar.innerHTML = '<div data-st="1">١ بيانات الكورس</div><div data-st="2">٢ الأجزاء والامتحانات</div><div data-st="3">٣ مراجعة ونشر</div>';
    var label = document.createElement('div'); label.id = 'draft-label'; label.className = 'text-[10px] font-bold text-gray-400 text-left';
    form.insertBefore(label, form.firstChild); form.insertBefore(bar, form.firstChild);
    var review = document.createElement('div'); review.id = 'review-box'; review.className = 'hidden';
    var prog = document.createElement('div'); prog.id = 'publish-progress'; prog.className = 'hidden space-y-1';
    prog.innerHTML = '<div id="pp-text" class="text-[11px] font-black text-gray-500"></div><div class="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden"><div id="pp-bar" class="h-full bg-emerald-500 transition-all" style="width:0%"></div></div>';
    var submit = document.getElementById('submitBtn');
    form.insertBefore(review, submit); form.insertBefore(prog, submit);
    var nav = document.createElement('div'); nav.id = 'step-nav'; nav.className = 'flex gap-2';
    nav.innerHTML = '<button type="button" id="st-prev" class="flex-1 bg-gray-100 text-gray-700 font-black py-3.5 rounded-xl text-xs">السابق</button><button type="button" id="st-next" class="flex-[2] bg-slate-900 text-white font-black py-3.5 rounded-xl text-xs">التالي</button>';
    form.insertBefore(nav, submit.nextSibling);
    // الزرار الرئيسي يبقى بعد المراجعة والتنقل تحته
    nav.querySelector('#st-prev').onclick = function () { goStep(Math.max(1, step - 1)); };
    nav.querySelector('#st-next').onclick = function () {
      var errs = step === 1 ? validateInfo() : validateParts();
      if (errs.length) { Swal.fire({ icon: 'warning', title: 'محتاج تكمل', html: errs.map(escapeHtml).join('<br>'), confirmButtonText: 'تمام', didOpen: function () { Swal.getContainer().style.zIndex = 999999; } }); return; }
      goStep(step + 1);
    };
    form.addEventListener('input', scheduleSave); form.addEventListener('change', scheduleSave);
    var firstNew = partsEls(); firstNew.forEach(decoratePart); renumberParts();
    goStep(1);
  }

  /* ================= 7) نشر آمن مع شريط تقدم واستكمال ================= */
  var pub = null; // حالة النشر الجارية لاستكمالها لو حصل خطأ
  function progress(done, total, text) {
    var b = document.getElementById('pp-bar'), t = document.getElementById('pp-text');
    if (b) b.style.width = Math.round(done * 100 / Math.max(1, total)) + '%';
    if (t) t.textContent = text;
  }
  async function retry(fn, label) {
    var last;
    for (var i = 0; i < 3; i++) {
      try { return await fn(); } catch (e) { last = e; await new Promise(function (r) { setTimeout(r, 1200 * (i + 1)); }); }
    }
    throw new Error(label + ': ' + (last && last.message ? last.message : 'فشل'));
  }

  window.handleCourseUpload = async function (e) {
    e.preventDefault();
    var btn = document.getElementById('submitBtn');
    var errs = validateInfo().concat(validateParts());
    if (errs.length) { goStep(3); return; }
    btn.disabled = true;
    var ps = partsEls();
    var total = 2 + ps.length * 2;
    var done = 0;
    var sig = JSON.stringify([val('titleInput'), ps.length]);
    if (!pub || pub.sig !== sig) pub = { sig: sig, courseId: null, parts: {} };
    try {
      btn.innerHTML = '<i class="fa-solid fa-spinner animate-spin"></i> جاري النشر... لا تقفل الصفحة';
      if (!pub.courseId) {
        progress(done, total, 'إنشاء الكورس (مخفي مؤقتًا)...');
        var img = document.getElementById('imageFileInput').files[0], imageUrl = null;
        if (img) imageUrl = await retry(function () { return uploadToSupabase(img, 'courses'); }, 'رفع صورة الغلاف');
        var r = await _supabase.from('courses').insert({
          title: val('titleInput').trim(), description: val('descInput').trim(), price: parseFloat(val('priceInput')),
          stage: val('stageInput'), term: val('termInput'), image_url: imageUrl, is_visible: false, created_at: new Date().toISOString()
        }).select().single();
        if (r.error) throw new Error('إنشاء الكورس: ' + r.error.message);
        pub.courseId = r.data.id;
      }
      done = 1;
      for (var i = 0; i < ps.length; i++) {
        var el = ps[i], st = pub.parts[i] || (pub.parts[i] = {});
        if (st.lecture) { done += 2; continue; }
        var label = 'الجزء ' + (i + 1) + ' من ' + ps.length;
        var pdf = el.querySelector('.part-pdf-file').files[0];
        if (pdf && !st.pdfUrl) { progress(done, total, label + ': رفع الـ PDF...'); st.pdfUrl = await retry(function () { return uploadToSupabase(pdf, 'lectures'); }, label + ' - رفع الـ PDF'); }
        var et = el.querySelector('.part-exam-title').value.trim();
        var qc = el.querySelector('.questions-container');
        if (et && !st.examId) {
          progress(done, total, label + ': إنشاء الامتحان...');
          var ex = await _supabase.from('exams').insert({ title: et, duration_minutes: parseInt(el.querySelector('.part-exam-duration').value) || 15,
            course_id: pub.courseId, is_active: true, exam_type: 'lecture_prerequisite', created_at: new Date().toISOString() }).select().single();
          if (ex.error) throw new Error(label + ' - إنشاء الامتحان: ' + ex.error.message);
          st.examId = ex.data.id;
        }
        done += 1;
        if (st.examId && !st.qDone) { progress(done, total, label + ': رفع الأسئلة...'); await persistQuestionBlocks(st.examId, qc); st.qDone = true; }
        progress(done, total, label + ': حفظ الجزء...');
        var lr = await _supabase.from('lectures').insert({ course_id: pub.courseId, title: el.querySelector('.part-title').value.trim(),
          video_url: el.querySelector('.part-video-url').value.trim(), pdf_url: st.pdfUrl || null, sort_order: i + 1, is_visible: true,
          prerequisite_exam_id: st.examId || null, created_at: new Date().toISOString() });
        if (lr.error) throw new Error(label + ' - حفظ الجزء: ' + lr.error.message);
        st.lecture = true; done += 1;
      }
      progress(done, total, 'إظهار الكورس للطلاب...');
      var vr = await _supabase.from('courses').update({ is_visible: true }).eq('id', pub.courseId);
      if (vr.error) throw new Error('إظهار الكورس: ' + vr.error.message);
      progress(total, total, 'تم النشر ✔️');
      showNotification('تم نشر الكورس بنجاح 🎉', 'success');
      pub = null; clearDraft();
      document.getElementById('courseForm').reset();
      document.getElementById('lecture-parts-container').innerHTML = ''; lectureParts = [];
      addNewLecturePart(); updateFileImagePreview(document.getElementById('imageFileInput'));
      fetchCoursesList(); loadDashboardStats(); goStep(1);
    } catch (err) {
      console.error('Course upload failed:', err);
      progress(done, total, 'توقف النشر');
      Swal.fire({ icon: 'error', title: 'توقف النشر', html: escapeHtml(err.message) + '<br><br>الكورس لسه مخفي عن الطلاب ومفيش حاجة ضاعت. اضغط "نشر" تاني وهيكمل من نفس المكان.', confirmButtonText: 'تمام', didOpen: function () { Swal.getContainer().style.zIndex = 999999; } });
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> <span>' + (pub ? 'استكمال النشر' : 'نشر الكورس') + '</span>';
    }
  };

  function init() { setupWizard(); showDraftBanner(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
