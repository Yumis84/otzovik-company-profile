// Presentation-only mobile view of the existing cabinet navigation.
// The original navigation remains the source of routes, order and visibility.
const installations=new WeakMap();
let sequence=0;

export function installCompactNavigation(nav){
 if(!nav)return;
 const installed=installations.get(nav);
 if(installed){installed.refresh();return installed;}
 if(!document.getElementById('account-compact-navigation-style')){
  const style=document.createElement('style');
  style.id='account-compact-navigation-style';
  style.textContent=`
   .account-compact-nav{display:none;position:relative;margin:12px 0}
   .account-compact-nav-toggle{width:100%;min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 12px;border:1px solid #d0d5dd;border-radius:10px;background:#fff;color:#344054;font:700 14px system-ui;cursor:pointer;text-align:left}
   .account-compact-nav-toggle strong{color:#175cd3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
   .account-compact-nav-toggle span{flex:none}
   .account-compact-nav-menu{position:absolute;z-index:30;top:calc(100% + 6px);left:0;right:0;padding:6px;border:1px solid #d0d5dd;border-radius:10px;background:#fff;box-shadow:0 12px 28px rgba(16,24,40,.18)}
   .account-compact-nav-menu[hidden]{display:none!important}
   .account-compact-nav-menu a{display:block;min-height:44px;padding:11px;border-radius:8px;color:#344054;font:700 14px system-ui;text-decoration:none}
   .account-compact-nav-menu a[aria-current="page"]{color:#175cd3;background:#eaf2ff}
   .account-compact-nav-toggle:focus-visible,.account-compact-nav-menu a:focus-visible{outline:2px solid #175cd3;outline-offset:2px}
   @media(max-width:600px){.account-compact-nav{display:block}.account-compact-nav+nav{display:none!important}}
  `;
  document.head.append(style);
 }
 const host=document.createElement('div');host.className='account-compact-nav';
 const button=document.createElement('button');button.type='button';button.className='account-compact-nav-toggle';button.setAttribute('aria-expanded','false');
 const current=document.createElement('strong');
 const label=document.createElement('span');label.textContent='Меню';
 button.append(current,label);
 const menu=document.createElement('div');menu.className='account-compact-nav-menu';menu.id='account-compact-nav-menu-'+(++sequence);menu.hidden=true;
 menu.setAttribute('role','navigation');menu.setAttribute('aria-label','Разделы кабинета');
 button.setAttribute('aria-controls',menu.id);button.setAttribute('aria-haspopup','true');
 host.append(button,menu);nav.before(host);
 const links=()=>[...menu.querySelectorAll('a')];
 function refresh(){
  menu.replaceChildren();
  const originals=[...nav.querySelectorAll('a')];
  const active=originals.find(link=>link.matches('.active,[aria-current="page"]'));
  current.textContent=active?.textContent.trim()||'Разделы кабинета';
  button.setAttribute('aria-label','Разделы кабинета. Текущий раздел: '+current.textContent);
  for(const link of originals){const copy=link.cloneNode(true);copy.removeAttribute('id');copy.removeAttribute('class');if(link===active)copy.setAttribute('aria-current','page');else copy.removeAttribute('aria-current');menu.append(copy)}
 }
 function close(returnFocus=false){menu.hidden=true;button.setAttribute('aria-expanded','false');if(returnFocus)button.focus()}
 function open(focusFirst=false){refresh();menu.hidden=false;button.setAttribute('aria-expanded','true');if(focusFirst)links()[0]?.focus()}
 button.addEventListener('click',()=>menu.hidden?open():close());
 button.addEventListener('keydown',event=>{if(event.key==='ArrowDown'){event.preventDefault();open(true)}});
 menu.addEventListener('click',event=>{if(event.target.closest('a'))close()});
 host.addEventListener('keydown',event=>{if(event.key==='Escape'&&!menu.hidden){event.preventDefault();close(true)}});
 document.addEventListener('click',event=>{if(!host.contains(event.target))close()});
 host.addEventListener('focusout',event=>{if(!host.contains(event.relatedTarget))close()});
 const observer=new MutationObserver(refresh);observer.observe(nav,{childList:true,subtree:true,attributes:true,characterData:true});
 refresh();
 const api={refresh};installations.set(nav,api);return api;
}
