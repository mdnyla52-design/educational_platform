(function(){
  var VAPID='BLEA3pg17b7fhygy4lpD4i6-DXtvsaHjFZ0c3Zn1lfbrvfbi5HvuEvQRTeOXcu38_7kUKkhFZTFYz60hqE8ar_I';
  function client(){ try{return supabaseClient;}catch(e){} try{return _supabase;}catch(e){} return null; }
  function b64(s){ var p='='.repeat((4-s.length%4)%4), r=(s+p).replace(/-/g,'+').replace(/_/g,'/'), raw=atob(r), a=new Uint8Array(raw.length); for(var i=0;i<raw.length;i++)a[i]=raw.charCodeAt(i); return a; }
  async function enable(){
    var sb=client(); if(!sb) throw new Error('no client');
    if(!('serviceWorker' in navigator)||!('PushManager' in window)) throw new Error('unsupported');
    var perm=await Notification.requestPermission(); if(perm!=='granted') throw new Error('denied');
    var reg=await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
    var sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(VAPID)});
    var j=sub.toJSON(); var u=(await sb.auth.getUser()).data.user; if(!u) throw new Error('login');
    var r=await sb.from('push_subscriptions').upsert({user_id:u.id,endpoint:j.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth},{onConflict:'endpoint'});
    if(r.error) throw r.error; return true;
  }
  window.enablePush=enable;
  async function init(){
    if(!('serviceWorker' in navigator)||!('PushManager' in window)||!window.Notification) return;
    if(Notification.permission==='denied') return;
    var reg=await navigator.serviceWorker.getRegistration(); var has=reg&&await reg.pushManager.getSubscription();
    if(has&&Notification.permission==='granted'){ try{await enable();}catch(e){} return; }
    var b=document.createElement('button'); b.id='push-fab'; b.textContent='🔔 فعّل الإشعارات';
    b.style.cssText='position:fixed;left:14px;bottom:184px;z-index:9990;background:#0f766e;color:#fff;border:0;border-radius:999px;padding:10px 16px;font:700 13px Cairo,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.25)';
    b.onclick=async function(){ b.textContent='...'; try{await enable(); b.textContent='✅ تم التفعيل'; setTimeout(function(){b.remove();},2000);}catch(e){ b.textContent=(e.message==='unsupported')?'على الآيفون: ضيف الموقع للشاشة الرئيسية الأول':'تعذر التفعيل'; } };
    document.body.appendChild(b);
  }
  window.addEventListener('load',function(){setTimeout(init,1500);});
})();
