export function betaLinkOpen(read,now=Date.now()){
 return Boolean(read&&read.status==='active'&&(!read.expires_at||Date.parse(read.expires_at)>now));
}
export function matchesInvitation(read,user){
 const email=String(read?.invited_email||'').trim().toLowerCase();
 return !email||Boolean(user?.email_confirmed_at&&String(user.email||'').trim().toLowerCase()===email);
}
export function accessSettings(body,now=Date.now()){
 const email=String(body.invitedEmail||'').trim().toLowerCase();
 if(email&&(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))throw Error('Enter a valid invited email.');
 const expires=body.expiresAt==null||body.expiresAt===''?null:Date.parse(body.expiresAt);
 if(expires!==null&&(!Number.isFinite(expires)||expires<=now))throw Error('Choose a future expiration date.');
 return {invited_email:email||null,expires_at:expires===null?null:new Date(expires).toISOString()};
}
