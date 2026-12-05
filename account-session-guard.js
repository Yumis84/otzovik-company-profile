function sessionIdentity(session){if(!session?.user?.id)return null;const token=String(session.access_token||'');try{const claims=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));return claims.sub===session.user.id&&claims.session_id?JSON.stringify([claims.sub,claims.session_id]):null}catch{return token?JSON.stringify([session.user.id,token]):JSON.stringify([session.user.id])}}

export function observePageSession(auth, onChange) {
 let identity, valid = true;
 function invalidate() {
  if (!valid) return;
  valid = false;
  onChange();
 }
 function observe(session) {
  const next = sessionIdentity(session);
  if (identity === undefined) identity = next;
  else if (identity !== next) invalidate();
  return valid;
 }
 auth.onAuthStateChange?.((event, session) => {
  if (event === 'SIGNED_OUT') invalidate();
  else observe(session);
 });
 addEventListener('pagehide', invalidate, {once:true});
 return {observe, invalidate, current:()=>valid};
}
