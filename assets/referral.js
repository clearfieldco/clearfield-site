// Affonso affiliate tracking for clearfieldcomps.com.
// Loaded from every page.
//   1. Loads Affonso's pixel. When someone arrives on a partner link (?via=...),
//      the pixel sets the affonso_referral cookie for 120 days and exposes the
//      ID as window.affonso_referral.
//   2. Copies that ID into a hidden "affonso_referral" field on our forms, so a
//      comps request carries it to the comps request handler, which adds it to
//      the Stripe payment links in the offer email (client_reference_id).
//   3. Adds it to any buy.stripe.com link on the page, in case one is ever
//      linked directly.
// Affonso reads client_reference_id on the completed Stripe checkout and
// credits the partner. Set PROGRAM to the public program ID from Affonso
// (Settings > Tracking). Empty means tracking is off.
(function(){
  var PROGRAM='__AFFONSO_PROGRAM_ID__', DAYS='120';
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
    var forms=document.querySelectorAll('form[data-netlify]');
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
  window.addEventListener('affonso_referral_ready',apply);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',apply);else apply();
  setTimeout(apply,800);setTimeout(apply,1500);setTimeout(apply,2500);
  // Last chance: fill the field as the form is sent.
  document.addEventListener('submit',apply,true);
})();
