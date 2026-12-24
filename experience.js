/* View preferences stay on this device; they never rewrite stock state. */
(() => {
  const path=(location.pathname.split('/').pop()||'dashboard.html').replace('.html','');
  document.body.dataset.experience=path;
  try{document.documentElement.dataset.density=localStorage.getItem('stockpilot.density')||'comfortable';}catch{}
  const setup=()=>{
    const nav=document.querySelector('.app-nav');
    if(nav){
      const first=nav.querySelector('#personalOrdersPanel,a[href="dashboard.html"]');
      const mode=new URLSearchParams(location.search).get('view');
      const extras=[['cash','Kassa','M2 4h3l3 12h11l3-9H6 M10 20h.1 M18 20h.1'],['history','Tarixçə','M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v6l4 2']];
      if(first){
        let prev=first;
        for(const [key,label,d] of extras){
          const a=document.createElement('a');a.href='dashboard.html?view='+key;a.title=label;
          a.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><span class="nav-label">${label}</span>`;
          prev.after(a);prev=a;
          if(path==='dashboard'&&mode===key){first.classList.remove('active');first.removeAttribute('aria-current');a.classList.add('active');a.setAttribute('aria-current','page');}
        }
      }
      nav.querySelectorAll('.nav-section-label').forEach(el=>el.remove());
      const entries=Array.from(nav.children).filter(el=>el.matches('a,button'));
      for(const [key,title] of [['dashboard','İş sahəsi'],['inventory','Məhsullar'],['profile','Hesab']]){
        const before=entries.find(el=>(el.getAttribute('href')||'').includes(key)||(key==='dashboard'&&el.id==='personalOrdersPanel'));
        if(before){const label=document.createElement('span');label.className='ux-nav-label';label.textContent=title;nav.insertBefore(label,before);}
      }
    }
    let host=document.querySelector('.topbar-actions');if(!host){const top=document.querySelector('.top');if(top){host=document.createElement('div');host.className='ux-top-actions';top.append(host);}}
    if(host&&['dashboard','inventory'].includes(path)){
      const button=document.createElement('button');button.className='secondary ux-density';button.type='button';
      const paint=()=>{const compact=document.documentElement.dataset.density==='compact';button.textContent=compact?'Rahat görünüş':'Yığcam görünüş';button.setAttribute('aria-pressed',String(compact));};
      button.onclick=()=>{const value=document.documentElement.dataset.density==='compact'?'comfortable':'compact';document.documentElement.dataset.density=value;try{localStorage.setItem('stockpilot.density',value);}catch{}paint();};paint();host.prepend(button);
    }
    if(path==='profile'){
      const personal=document.querySelector('.profile-layout'),delivery=document.querySelector('.store-settings-section');
      if(personal&&delivery){personal.id='personal-settings';delivery.id='delivery-settings';const nav=document.createElement('nav');nav.className='settings-navigation';nav.setAttribute('aria-label','Ayar bölmələri');nav.innerHTML='<a class="secondary" href="#personal-settings">Şəxsi məlumatlar</a><a class="secondary" href="#delivery-settings">Çatdırılma ayarları</a>';personal.before(nav);}
    }
    document.addEventListener('keydown',event=>{
      if(event.key.toLowerCase()!=='n'||event.ctrlKey||event.metaKey||event.altKey||event.target.closest('input,textarea,select,[contenteditable],dialog'))return;
      const add=document.getElementById('openProductEditor');if(add){event.preventDefault();add.click();}
    });
  };
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',setup,{once:true}):setup();
})();
