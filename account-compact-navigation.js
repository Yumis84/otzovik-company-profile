// Presentation-only mobile view of the existing cabinet navigation.
// The original navigation remains the source of routes, order and visibility.
const installations=globalThis[Symbol.for('otzovik.cabinet.compactNav.installations')]??=new WeakMap();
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
   .account-compact-nav-toggle strong{color:#175cd3;font-size:17px;font-weight:800;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
   .account-compact-nav-toggle span{flex:none}
   .account-compact-nav-menu{position:absolute;z-index:30;top:calc(100% + 6px);left:0;right:0;padding:6px;border:1px solid #d0d5dd;border-radius:10px;background:#fff;box-shadow:0 12px 28px rgba(16,24,40,.18)}
   .account-compact-nav-menu[hidden]{display:none!important}
   .account-compact-nav-menu a{display:block;min-height:44px;padding:11px;border-radius:8px;color:#344054;font:700 14px system-ui;text-decoration:none}
   .account-compact-nav-menu a[aria-current="page"]{color:#175cd3;background:#eaf2ff}
   .account-compact-nav-toggle:focus-visible,.account-compact-nav-menu a:focus-visible{outline:2px solid #175cd3;outline-offset:2px}
   @media(max-width:600px){.account-compact-nav{display:block}.account-compact-nav+nav{display:none!important}.cabinet-mobile-title-repeat{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important;border:0!important}.cabinet-section-intro-compact{margin-top:12px!important}.cabinet-section-intro-compact>div>small{display:block;color:#101828;font-size:15px;font-weight:800;line-height:1.35;letter-spacing:normal;text-transform:none;margin:0 0 4px}.cabinet-section-intro-compact>div>p:not(.company-context){color:var(--muted,#667085);font-size:13px;line-height:1.4;margin:0}} @media(min-width:601px){.cabinet-section-intro-compact>div>small{text-transform:uppercase}}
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
  const heading=nav.closest('main')?.querySelector('.intro h1');
  const page=location.pathname.split('/').pop();
  const aliases={'account-media.html':['Фото','Логотип и фотографии'],'account-ai-assistant.html':['AI-ассистент','AI-ассистент компании'],'account-access.html':['Доступ','Доступ к компании'],'account-services.html':['Услуги','Управление услугами']};
  const sectionName=active?.textContent.trim(),headingText=heading?.textContent.trim();
  const companyPage=['account-profile.html','account-branches.html','account-services.html','account-media.html','account-sources.html','account-billing.html','account-ai-assistant.html','account-notifications.html','account-analytics.html','account-access.html'].includes(page);
  const repeated=companyPage&&!!sectionName&&(headingText===sectionName||(aliases[page]?.[0]===sectionName&&aliases[page]?.[1]===headingText)||(page==='account-profile.html'&&sectionName==='Профиль'&&heading?.id==='company-name'));
  heading?.classList.toggle('cabinet-mobile-title-repeat',!!repeated);
  const intro=heading?.closest('.intro');
  intro?.classList.toggle('cabinet-section-intro-compact',!!repeated);
  const caption=intro?.querySelector(':scope > div > small');
  const captions={'ПРОФИЛЬ КОМПАНИИ':'Профиль компании','УПРАВЛЕНИЕ ФИЛИАЛАМИ':'Управление филиалами','УПРАВЛЕНИЕ УСЛУГАМИ':'Управление услугами','МЕДИА КОМПАНИИ':'Медиа компании','ВНЕШНИЕ РЕЙТИНГИ':'Внешние рейтинги','ПОДПИСКА КОМПАНИИ':'Подписка компании','ДОПОЛНИТЕЛЬНАЯ УСЛУГА':'Дополнительная услуга','СООБЩЕНИЯ ВЛАДЕЛЬЦУ':'Сообщения владельцу','ВИДИМОСТЬ ПРОФИЛЯ':'Видимость профиля','КОМАНДА':'Команда'};
  if(repeated&&caption&&captions[caption.textContent.trim()])caption.textContent=captions[caption.textContent.trim()];
  button.setAttribute('aria-label','Разделы кабинета. Текущий раздел: '+current.textContent);
  for(const link of originals){const copy=link.cloneNode(true);copy.removeAttribute('id');copy.removeAttribute('class');if(link===active)copy.setAttribute('aria-current','page');else copy.removeAttribute('aria-current');menu.append(copy)}
 }
 function close(returnFocus=false){menu.hidden=true;button.setAttribute('aria-expanded','false');if(returnFocus)button.focus()}
 function open(focusFirst=false){refresh();menu.hidden=false;button.setAttribute('aria-expanded','true');if(focusFirst)links()[0]?.focus()}
 button.addEventListener('click',()=>menu.hidden?open():close());
 button.addEventListener('keydown',event=>{if(event.key==='ArrowDown'){event.preventDefault();open(true)}});
 menu.addEventListener('click',event=>{if(event.target.closest('a'))close()});
 host.addEventListener('keydown',event=>{if(event.key==='Escape'&&!menu.hidden){event.preventDefault();close(true)}});
 const outside=event=>{if(!host.contains(event.target))close()};
 document.addEventListener('click',outside);
 host.addEventListener('focusout',event=>{if(!host.contains(event.relatedTarget))close()});
 const observer=new MutationObserver(refresh);observer.observe(nav,{childList:true,subtree:true,attributes:true,characterData:true});
 // Release a removed shell and its cloned routes.
 const lifecycle=new MutationObserver(()=>{if(!nav.isConnected||!host.isConnected)destroy()});
 lifecycle.observe(nav.parentNode,{childList:true});
 function destroy(){nav.closest('main')?.querySelector('.intro h1.cabinet-mobile-title-repeat')?.classList.remove('cabinet-mobile-title-repeat');nav.closest('main')?.querySelector('.cabinet-section-intro-compact')?.classList.remove('cabinet-section-intro-compact');observer.disconnect();lifecycle.disconnect();document.removeEventListener('click',outside);close();menu.replaceChildren();current.textContent='';button.removeAttribute('aria-label');host.remove();installations.delete(nav)}
 refresh();
 const api={refresh,close,destroy};installations.set(nav,api);return api;
}

// Shared presentation only. Callers own identity, rights, logo fetch and invalidation.
// Existing class aliases and company element IDs are retained for existing callers.
const contextCards=new WeakMap();
function ensureContextCardStyles(){
 if(document.getElementById('account-cabinet-context-card-style'))return;
 const style=document.createElement('style');style.id='account-cabinet-context-card-style';
 style.textContent=`
  .cabinet-context-card{margin:14px 0 4px;padding:10px 12px;border:1px solid #e4e7ec;border-radius:14px;background:#fff;display:flex;align-items:center;justify-content:space-between;gap:14px;box-shadow:0 4px 14px rgba(16,24,40,.04)}
  .cabinet-context-card[hidden]{display:none}
  .cabinet-context-main{min-width:0;display:flex;align-items:center;gap:10px}
  .cabinet-context-avatar{width:40px;height:40px;flex:0 0 40px;border-radius:11px;display:grid;place-items:center;overflow:hidden;background:linear-gradient(145deg,#175cd3,#101828);color:#fff;font-weight:900;font-size:13px}
  .cabinet-context-avatar{text-decoration:none} .cabinet-context-avatar[href]{cursor:pointer} .cabinet-context-avatar[href]:focus-visible{outline:2px solid #175cd3;outline-offset:3px}
  .active-company-context .cabinet-context-avatar[href]:not(:has(img)){position:relative}
  .active-company-context .cabinet-context-avatar[href]:not(:has(img))::after{content:'';position:absolute;inset:0;background:url('https://отзыв.com/favicon.svg') center/100% 100% no-repeat;pointer-events:none}
  .cabinet-context-copy{min-width:0}
  .cabinet-context-public-name{display:flex;align-items:center;gap:5px;color:inherit;text-decoration:none;min-width:0}.cabinet-context-public-name strong{min-width:0}.cabinet-context-public-name[href]::after{content:'↗';flex:none;font-size:17px;font-weight:800;color:#175cd3;line-height:1}.cabinet-context-public-name[href]:hover strong{text-decoration:underline}.cabinet-context-public-name[href]:focus-visible{outline:2px solid #175cd3;outline-offset:3px;border-radius:3px}
  .cabinet-context-copy small{display:block;color:#667085;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
  .cabinet-context-copy strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}
  .cabinet-context-change{flex:0 0 auto;color:#175cd3;text-decoration:none;font-size:12px;font-weight:800}
  .cabinet-context-card[data-context-variant="company-section"] .cabinet-context-avatar img{width:100%;height:100%;object-fit:cover;display:block}
  @media(max-width:600px){
   .cabinet-context-card.active-company-context{margin-top:10px;padding-block:10px;padding-inline-start:6px}
   .cabinet-context-card.active-company-context .cabinet-context-avatar{width:52px;height:52px;flex-basis:52px}
   .cabinet-context-card[data-context-variant="company-section"] .cabinet-context-copy strong{font-size:13px}
   .cabinet-context-card[data-context-variant="company-section"] .cabinet-context-change{font-size:11px}
  }
 `;
 document.head.append(style);
}
export function mountCabinetContextCard(bar,{kind,variant,label,name,avatarText,changeLabel}){
 if(!bar)return null;
 ensureContextCardStyles();
 const company=kind==='company',prefix=company?'active-company':'specialist-context';
 bar.classList.add('cabinet-context-card',company?'active-company-context':'specialist-context');
 bar.dataset.contextVariant=variant;
 let card=contextCards.get(bar);
 if(!card||card.kind!==kind||!bar.contains(card.main)||!bar.contains(card.change)){
  const make=(tag,cls)=>{const el=document.createElement(tag);el.className=cls;return el};
  const main=make('div','cabinet-context-main '+prefix+'-main');
  const avatar=make(company?'a':'div','cabinet-context-avatar '+prefix+'-avatar');
  const copy=make('div','cabinet-context-copy '+prefix+'-copy');
  const caption=document.createElement('small'),title=document.createElement('strong');
  if(company){avatar.id='active-company-avatar';title.id='active-company-name';}
  else avatar.setAttribute('aria-hidden','true');
  const change=make('a','cabinet-context-change '+prefix+'-change');change.href='account-home.html';
  if(company){const titleLink=make('a','cabinet-context-public-name');titleLink.append(title);copy.append(caption,titleLink)}else copy.append(caption,title);main.append(avatar,copy);bar.replaceChildren(main,change);
  card={kind,main,avatar,caption,title,change};contextCards.set(bar,card);
 }
 // Preserve already-mounted logo on identical repeat initialization.
 if(card.avatarText!==avatarText){card.avatar.textContent=avatarText??'';card.avatarText=avatarText;}
 if(card.name!==name){card.title.textContent=name??'';card.name=name;}
 card.caption.textContent=label??'';card.change.textContent=changeLabel??'';
 bar.hidden=false;return bar;
}
// Only an authenticated caller may supply the selected company's slug.
export function setCompanyAvatarPublicLink(avatar,slug){
 if(!avatar||avatar.tagName!=='A')return false;
 const nameLink=avatar.closest('.cabinet-context-main')?.querySelector('.cabinet-context-public-name');
 const targets=[avatar,nameLink].filter(Boolean);
 for(const a of targets)for(const attr of ['href','target','rel','title','aria-label'])a.removeAttribute(attr);
 if(typeof slug!=='string'||!/^\p{L}|^\p{N}/u.test(slug)||!/^[-\p{L}\p{N}]{1,63}$/u.test(slug)||slug.endsWith('-'))return false;
 let url;try{url=new URL('https://'+slug+'.xn--b1ajuq0c.com/')}catch{return false}
 if(!/^[a-z0-9-]{1,63}\.xn--b1ajuq0c\.com$/i.test(url.hostname))return false;
 for(const a of targets){a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';a.title='Открыть публичный профиль';a.setAttribute('aria-label','Открыть публичный профиль компании в новой вкладке')}
 return true;
}
export function clearCabinetContextCard(bar){
 if(!bar)return;
 bar.hidden=true;bar.replaceChildren();contextCards.delete(bar);
}
