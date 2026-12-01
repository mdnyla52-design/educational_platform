(function(){if(document.getElementById('fab-css'))return;var s=document.createElement('style');s.id='fab-css';s.textContent='@media(max-width:640px){#chat-fab,#push-fab,#ap-fab{padding:0!important;width:46px;height:46px;display:flex!important;align-items:center;justify-content:center;font-size:21px!important;border-radius:50%!important;opacity:.93}.fab-lbl{display:none}}';document.head.appendChild(s);})();
(function(){
  var URL_='https://qevjftfnxcelrlsunagq.supabase.co/functions/v1/push';
  var STAGES=['الصف الأول الإعدادي','الصف الثاني الإعدادي','الصف الثالث الإعدادي','الصف الأول الثانوي','الصف الثاني الثانوي','الصف الثالث الثانوي'];
  function sb(){ try{return _supabase;}catch(e){return null;} }
  function open(){
    var c=sb(); if(!c) return;
    var m=document.createElement('div'); m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;font-family:Cairo,sans-serif';
    m.innerHTML='<div dir="rtl" style="background:#fff;border-radius:18px;padding:20px;width:100%;max-width:420px;max-height:90vh;overflow:auto"><h3 style="margin:0 0 12px;font-weight:800">🔔 إرسال إشعار</h3>'+
    '<label style="font-size:13px">إلى مين؟</label><select id="ap-t" style="width:100%;padding:10px;margin:4px 0 10px;border:1px solid #ddd;border-radius:10px"><option value="all">كل الطلاب</option><option value="stage">صف معين</option><option value="course">طلاب كورس معين</option></select>'+
    '<select id="ap-s" style="display:none;width:100%;padding:10px;margin-bottom:10px;border:1px solid #ddd;border-radius:10px"></select>'+
    '<input id="ap-title" placeholder="العنوان" style="width:100%;padding:10px;margin-bottom:10px;border:1px solid #ddd;border-radius:10px">'+
    '<textarea id="ap-body" rows="3" placeholder="نص الإشعار" style="width:100%;padding:10px;margin-bottom:10px;border:1px solid #ddd;border-radius:10px"></textarea>'+
    '<div id="ap-msg" style="font-size:13px;min-height:18px;margin-bottom:8px"></div>'+
    '<div style="display:flex;gap:8px"><button id="ap-send" style="flex:1;background:#0f766e;color:#fff;border:0;border-radius:12px;padding:12px;font-weight:800">إرسال</button><button id="ap-x" style="background:#eee;border:0;border-radius:12px;padding:12px 18px">إغلاق</button></div></div>';
    document.body.appendChild(m);
    var $=function(i){return m.querySelector('#'+i);};
    $('ap-x').onclick=function(){m.remove();};
    var courses=null;
    $('ap-t').onchange=async function(){
      var v=this.value, s=$('ap-s'); s.style.display=v==='all'?'none':'block';
      if(v==='stage') s.innerHTML=STAGES.map(function(x){return '<option>'+x+'</option>';}).join('');
      if(v==='course'){ if(!courses){ var r=await c.from('courses').select('id,title').order('id',{ascending:false}); courses=r.data||[]; } s.innerHTML=courses.map(function(x){return '<option value="'+x.id+'">'+x.title+'</option>';}).join(''); }
    };
    $('ap-send').onclick=async function(){
      var t=$('ap-title').value.trim(), b=$('ap-body').value.trim(), v=$('ap-t').value;
      if(!b){ $('ap-msg').textContent='اكتب نص الإشعار'; return; }
      var body={title:t||'منصة العلم والإيمان',body:b,target:'all'};
      if(v==='stage'){ delete body.target; body.stage=$('ap-s').value; }
      if(v==='course'){ delete body.target; body.course_id=Number($('ap-s').value); }
      if(!confirm('تأكيد إرسال الإشعار؟')) return;
      $('ap-msg').textContent='جاري الإرسال...';
      try{
        if(v==='all'){
          var ins=await c.from('notifications').insert({student_id:null,message:(t?t+': ':'')+b});
          if(ins.error) throw ins.error;
          $('ap-msg').textContent='تم الإرسال لكل الطلاب (الإشعار على الموبايل لمن فعّله)'; return;
        }
        var ses=(await c.auth.getSession()).data.session;
        var r=await fetch(URL_,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+ses.access_token},body:JSON.stringify(body)});
        var j=await r.json(); if(!r.ok) throw new Error('fail');
        $('ap-msg').textContent='تم: وصل لـ '+j.sent+' جهاز مفعّل الإشعارات (من '+j.total+')';
      }catch(e){ $('ap-msg').textContent='تعذر الإرسال'; }
    };
  }
  window.addEventListener('load',function(){
    var b=document.createElement('button'); b.innerHTML='<span>📢</span><span class="fab-lbl"> إشعار</span>';b.setAttribute('aria-label','إرسال إشعار'); b.id='ap-fab';
    b.style.cssText='position:fixed;left:14px;bottom:130px;z-index:9990;background:#b45309;color:#fff;border:0;border-radius:999px;padding:10px 16px;font:700 13px Cairo,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.25)';
    b.onclick=open; document.body.appendChild(b);
  });
})();
