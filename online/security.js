/* The Account page: signing in, keeping a guest account, a forgotten password, and where the account is signed in.
   Passwords and tokens go only to Supabase Auth. Its limits on attempts and emails are set in the Supabase dashboard. */
let recovering = false, waitUntil = 0, misses = 0;
const authText = e => ({ invalid_credentials: 'That email and password do not match.', email_not_confirmed: 'Confirm your email first. Open the link we sent you.', email_exists: 'That email already has an account. Sign in instead.', user_already_exists: 'That email already has an account. Sign in instead.', weak_password: 'That password is too easy to guess. Use a longer one.', same_password: 'Choose a password you have not used here before.', over_request_rate_limit: 'Too many attempts. Wait a few minutes and try again.', over_email_send_rate_limit: 'Too many emails were sent. Wait an hour and try again.', email_address_not_authorized: 'This site cannot send emails to that address yet. The owner must set up an email sender in Supabase.', email_address_invalid: 'That email address does not look right.', reauthentication_needed: 'Sign out and in again before you change this.', session_not_found: 'You were signed out. Sign in again.' })[e?.code] || (e?.status == 429 ? 'Too many attempts. Wait a few minutes and try again.' : 'That did not work. Check your connection and try again.');
async function account() {
  stop(); const app = $('#app'); app.replaceChildren(); el('h2', app, 'Account'); const msg = Motion.loading(el('p', app, 'Checking…')), n = await net; if (!onPage(msg)) return; msg.setAttribute('role', 'status');
  if (window.claude) { msg.textContent = n ? 'You are signed in with your Claude account.' : netWhy; return; } if (!sb || (!n && !recovering)) { offline(msg); if (sb) signIn(app, msg); return; }
  const { data } = await sb.auth.getUser(), u = data.user; if (!onPage(msg)) return; if (!u) { msg.textContent = 'Your account could not be loaded. Check your connection and reload the page.'; signIn(app, msg); return; }
  const guest = u.is_anonymous, saved = cloud ? '' : ' Your progress is only saved in this browser right now.'; if (netWhy) el('p', app, netWhy).className = 'notice'; if (linkError) { el('p', app, linkError).setAttribute('role', 'alert'); linkError = ''; }
  if (!guest && (recovering || !u.user_metadata?.has_password)) {
    msg.textContent = recovering ? 'Choose a new password for ' + u.email + '.' : 'Your email ' + u.email + ' is confirmed. Choose a password to finish, so you can sign in on other devices.' + saved; return passwordForm(app, msg, recovering ? 'New password' : 'Choose a password', async () => { const was = recovering; recovering = false; if (was) { await sb.auth.signOut({ scope: 'others' }); toast('Password changed. Every other device was signed out.'); } account(); });
  }
  msg.remove(); app.querySelector('h2').remove(); Account.page(app, u, saved);
}
// Passwords, the guest's email, devices and signing out. One room of the Account page (account.js).
function securityRoom(app, u, saved) {
  const guest = u.is_anonymous, n = { id: u.id }, msg = el('p', app); msg.className = 'notice ac-say'; msg.setAttribute('role', 'status');
  if (guest) {
    msg.textContent = 'You are playing as Guest ' + codeOf(n.id) + '.' + (saved || ' Your progress saves automatically for this browser. Add an email to keep it if you clear your browser or change device.');
    const wait = u.new_email, P = part(app, wait ? 'Confirm your email' : 'Create an account'); el('p', P, wait ? 'We sent a link to ' + wait + '. Open it, then come back here and press the button. It can take a few minutes. Look in your spam folder too.' : 'Type your email and press Send confirmation link. Open the link in that email, then choose a password. Your progress, items and ARC stay the same.').className = 'sub';
    // Checks again here, because the link may be opened on a phone or lead to another page.
    if (wait) doing(P, msg, 'I opened the link', async () => { const { error } = await sb.auth.refreshSession(); if (error) throw error; const { data } = await sb.auth.getUser(); if (data.user?.is_anonymous !== false) return say.textContent = 'This email is not confirmed yet. Open the link in the email first.'; await account(); }).className = 'go';
    const mail = field(P, 'email', wait ? 'Wrong address, or no email? Send a new link' : 'Email', 'email'); mail.value = wait || ''; const say = el('p', P); say.setAttribute('role', 'status');
    const send = doing(P, say, wait ? 'Send a new link' : 'Send confirmation link', async () => { const email = mail.value.trim(); if (!email || !mail.checkValidity()) { mail.focus(); return say.textContent = 'Enter your email address.'; } say.textContent = 'Sending…'; if (!await push()) return say.textContent = 'Your progress could not be saved online, so no email was sent. Reload the page and try again.'; const { error } = await sb.auth.updateUser({ email }, { emailRedirectTo: location.origin + location.pathname }); if (error) throw error; toast('We sent a link to ' + email + '.'); await account(); }); if (!wait) send.className = 'go'; P.append(say); signIn(app, msg);
  } else {
    msg.textContent = 'Signed in as ' + u.email + '. Friend code: ' + codeOf(n.id) + '.' + (saved || ' Your progress is saved to this account.');
    const P = part(app, 'Password'); el('p', P, 'Change it here, or if you forgot it, get a link by email.').className = 'sub'; const a = el('p', P); a.className = 'acts'; el('button', a, 'Change password').onclick = e => { e.target.disabled = true; passwordForm(P, msg, '', () => { toast('Password changed.'); account(); }, u.email); }; doing(a, msg, 'Email me a reset link', () => reset(u.email, msg));
  }
  const D = part(app, 'Where you are signed in'); el('p', D, 'If you do not recognize a device, sign it out and change your password. A device that is not used for 30 days is signed out by itself.').className = 'sub'; const box = el('div', D);
  const list = () => { box.replaceChildren(); load(box, 'my_sessions', {}, r => {
    r.open.forEach(s => { const x = el('div', box); x.className = 'notice' + (s.odd ? ' new' : ''); const t = el('span', x); el('strong', t, s.device); el('small', t, s.here ? 'This device' : 'Last used ' + ago(s.used)); if (s.odd) el('small', t, 'New place and device').className = 'warn'; if (s.here) el('span', x, 'Here').className = 'chip done'; else { const b = el('button', x, 'Sign out'); b.onclick = async () => { b.disabled = true; if (await Live.ask('end_session', { session: s.id })) toast(s.device + ' was signed out.'); list(); }; } });
    if (r.history.length) { const d = el('details', box); el('summary', d, 'Sign-in history'); r.history.forEach(h => el('p', d, new Date(h.at).toLocaleString() + ', ' + h.device + (h.odd ? ' (new place and device)' : ''))); }
  }); }; list();
  if (!guest) { const a = el('p', D); a.className = 'acts';
    const leave = async (b, scope, text) => { if (!await push() && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = text + ' anyway and lose unsaved progress'; msg.textContent = 'Your latest progress could not be saved to your account, so you are still signed in.'; return; } cloud = null; const { error } = await sb.auth.signOut({ scope }); if (error) throw error; localStorage.removeItem(KEY); location.reload(); };
    doing(a, msg, 'Sign out', b => leave(b, 'local', 'Sign out')); doing(a, msg, 'Sign out all other devices', async () => { const { error } = await sb.auth.signOut({ scope: 'others' }); if (error) throw error; toast('Every other device was signed out.'); list(); }); doing(a, msg, 'Sign out everywhere', b => sure2(b, 'Confirm: sign out everywhere') && leave(b, 'global', 'Sign out everywhere'));
  }
}
const sure2 = (b, t) => { if (b.dataset.ask) return true; b.dataset.ask = 1; b.textContent = t; return false; };
const part = (to, title) => { const d = el('section', to); d.className = 'panel acc'; if (title) el('h3', d, title); return d; };
const field = (to, type, label, auto) => { const l = el('label', to, label), i = el('input', l); i.type = type; i.autocomplete = auto; i.onkeydown = e => { if (e.key == 'Enter') i.closest('.acc').querySelector('label ~ button, label ~ .acts button')?.click(); }; return i; };
const doing = (to, msg, label, run) => { const b = el('button', to, label); b.onclick = async () => { b.disabled = true; try { await run(b); } catch (e) { msg.textContent = authText(e); } b.disabled = false; }; return b; };
function passwordForm(to, msg, title, done, email) {
  const f = part(to, title), old = email && field(f, 'password', 'Current password', 'current-password'), pw = field(f, 'password', 'New password (8 or more characters)', 'new-password'), again = field(f, 'password', 'Repeat the new password', 'new-password');
  doing(f, msg, 'Save password', async () => { if (pw.value.length < 8) return msg.textContent = 'Use a password of 8 or more characters.'; if (pw.value != again.value) return msg.textContent = 'The two passwords do not match.'; if (old) { const { error } = await sb.auth.signInWithPassword({ email, password: old.value }); if (error) return msg.textContent = 'The current password is not right.'; } const { error } = await sb.auth.updateUser({ password: pw.value, data: { has_password: true } }); if (error) throw error; await done(); }).className = 'go';
}
// The answer is the same whether or not the address has an account, so nobody can find out who plays here.
async function reset(email, msg) { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); if (error && (error.status == 429 || error.code == 'email_address_invalid')) throw error; msg.textContent = 'If ' + email + ' has an account, a link to choose a new password is on its way. It works once and for a limited time.'; }
function signIn(app, msg) {
  const f = part(app, 'Sign in to an existing account'), mail = field(f, 'email', 'Account email', 'username'), pw = field(f, 'password', 'Password', 'current-password'), a = el('p', f); a.className = 'acts';
  doing(a, msg, 'Sign in', async b => {
    if (!mail.value || !pw.value) return msg.textContent = 'Enter your email and password.'; const left = Math.ceil((waitUntil - Date.now()) / 1000); if (left > 0) return msg.textContent = 'Too many wrong tries. Try again in ' + left + ' seconds.'; if (cloud && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Confirm: this guest progress will be replaced'; return; }
    const { error } = await sb.auth.signInWithPassword({ email: mail.value.trim(), password: pw.value }); if (error) { if (error.code == 'invalid_credentials' && ++misses >= 3) waitUntil = Date.now() + Math.min(300, 5 * 2 ** (misses - 3)) * 1000; throw error; } cloud = null; localStorage.removeItem(KEY); location.reload();
  }).classList.add('go'); doing(a, msg, 'Forgot password?', () => mail.value && mail.checkValidity() ? reset(mail.value.trim(), msg) : (mail.focus(), msg.textContent = 'Type your account email above, then choose Forgot password again.'));
}
// The reset link opens the page signed in. Ask for the new password at once.
addEventListener('DOMContentLoaded', () => net.then(() => { if (sb) sb.auth.onAuthStateChange(ev => { if (ev == 'PASSWORD_RECOVERY') { recovering = true; visit(account, 'account'); } }); if (cameToReset) { recovering = true; visit(account, 'account'); } }));
const cameToReset = new URLSearchParams(location.hash.slice(1)).get('type') == 'recovery';
