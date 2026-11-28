// Google Analytics 4 for clearfieldcomps.com.
// Loaded from every page. It also records three key events:
//   comps_request    the "Get your comps" request form was sent
//   demo_request     a demo sign-up form was sent
//   get_comps_click  someone clicked a "Get your comps" button or link
// Google's script only loads on clearfieldcomps.com, so deploy previews and
// local copies never add test visits to the reports. Elsewhere the events
// still go into window.dataLayer, which is handy for checking them.
(function(){
  var ID='G-P59DCHKJS3',live=location.hostname==='clearfieldcomps.com';
  window.dataLayer=window.dataLayer||[];
  function gtag(){dataLayer.push(arguments);}
  window.gtag=gtag;
  gtag('js',new Date());
  // Emailed links can carry ?name=, ?email= and ?website= to prefill the
  // request form. Strip them so no personal details ever reach Google.
  function clean(href){
    if(!href)return href;
    try{var u=new URL(href);['name','email','website','first_name'].forEach(function(k){u.searchParams.delete(k);});return u.toString();}catch(e){return href;}
  }
  gtag('config',ID,{page_location:clean(location.href),page_referrer:clean(document.referrer),allow_google_signals:false,allow_ad_personalization_signals:false});
  if(live){
    var s=document.createElement('script');
    s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+ID;
    document.head.appendChild(s);
  }

  function send(name,params){
    params=params||{};params.transport_type='beacon';
    gtag('event',name,params);
  }

  // Form submits. The submit event only fires once the browser's own checks
  // pass. Spam bots that fill the hidden honeypot field are skipped.
  document.addEventListener('submit',function(e){
    var f=e.target;if(!f||!f.getAttribute)return;
    var n=f.getAttribute('name'),pot=f.querySelector('[name="company-website"],[name="company-url"]');
    if(pot&&pot.value)return;
    if(n==='comps-request'){
      var eng=f.querySelector('[name="package"]');
      send('comps_request',{form_name:n,package:eng&&eng.value||'',page_path:location.pathname});
    }else if(n==='demo-request'){
      var src=f.querySelector('[name="source"]');
      send('demo_request',{form_name:n,source:src&&src.value||'',page_path:location.pathname});
    }
  },true);

  // "Get your comps" clicks, wherever they appear (home, Insights articles, demo).
  document.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('a,button');if(!a)return;
    var text=(a.textContent||'').replace(/\s+/g,' ').trim();
    if(!/^get your comps/i.test(text))return;
    var where=a.closest('nav,header')?'nav':(a.closest('footer')?'footer':'body');
    send('get_comps_click',{link_location:where,page_path:location.pathname});
  },true);
})();
