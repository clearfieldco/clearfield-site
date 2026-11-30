// Affonso affiliate tracking for clearfieldcomps.com.
// Loaded from every page.
//   1. Loads Affonso's pixel. When someone arrives on a partner link (?via=...),
//      the pixel sets the affonso_referral cookie for 120 days and exposes the
//      ID as window.affonso_referral.
//   2. On the thanks page after a comps request, records the buyer as a lead
//      for that partner (Affonso.signup with their email). The payment link
//      we email them is prefilled with the same email, so Affonso matches the
//      Stripe sale to the partner even though the reply is sent by hand.
//   3. Copies the ID into a hidden "affonso_referral" field on the comps
//      request form, so it shows in the Netlify form notification email.
//   4. Adds it to any buy.stripe.com link on the page as client_reference_id,
//      in case one is ever linked directly.
// Set PROGRAM to the public program ID from Affonso. A placeholder means off.
(function(){
  var PROGRAM='cmx2mei83001nhs7rn5ti82cq', DAYS='120';
  if(!PROGRAM||PROGRAM.indexOf('__')===0)return;

  var s=document.createElement('script');
  s.async=true;s.defer=true;s.src='https://cdn.affonso.io/js/pixel.min.js';
  s.setAttribute('data-affonso',PROGRAM);
  s.setAttribute('data-cookie_duration',DAYS);
  document.head.appendChild(s);

  function ref(){
    var r=window.affonso_referral;
    if(!r){var m=document.cookie.match(/(?:^|;\s*)affonso_referral=([^;]+)/);if(m)r=decodeURIComponent(m[1]);}
    // Stripe accepts letters, numbers, dashes and underscores, up to 200 characters.
    return r&&/^[A-Za-z0-9_-]{1,200}$/.test(r)?r:'';
  }
  function apply(){
    var r=ref();if(!r)return;
    var forms=document.querySelectorAll('form[name="comps-request"]');
    for(var i=0;i<forms.length;i++){
      var f=forms[i],inp=f.querySelector('input[name="affonso_referral"]');
      if(!inp){inp=document.createElement('input');inp.type='hidden';inp.name='affonso_referral';f.appendChild(inp);}
      inp.value=r;
    }
    var links=document.querySelectorAll('a[href*="buy.stripe.com"]');
    for(var j=0;j<links.length;j++){
      var a=links[j];if(a.href.indexOf('client_reference_id=')!==-1)continue;
      a.href+=(a.href.indexOf('?')===-1?'?':'&')+'client_reference_id='+encodeURIComponent(r);
    }
  }
  // Thanks page: the request form saved name and email in sessionStorage.
  var sent=false;
  function lead(){
    if(sent||location.pathname!=='/thanks.html'||!ref()||!window.Affonso||!window.Affonso.signup)return;
    var who={};try{who=JSON.parse(sessionStorage.getItem('cf-request')||'{}');}catch(e){}
    if(!who.email||sessionStorage.getItem('cf-lead')===who.email)return;
    sent=true;
    try{window.Affonso.signup({email:who.email,name:who.name||undefined});sessionStorage.setItem('cf-lead',who.email);}catch(e){}
  }
  function run(){apply();lead();}

  window.addEventListener('affonso_referral_ready',run);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
  setTimeout(run,800);setTimeout(run,1500);setTimeout(run,2500);
  // Last chance: fill the field as the form is sent.
  document.addEventListener('submit',apply,true);
})();
