import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import AnnouncementBar from './AnnouncementBar.jsx';
import { api } from '../api.js';

export default function Layout() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [contact, setContact] = useState(null);
  const { pathname } = useLocation();

  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => { api('/contact').then(setContact).catch(() => {}); }, []);
  // Unread messages badge: check on every page change and every minute
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!user) return setUnread(0);
    let alive = true;
    const check = () => api('/messages/unread').then((r) => alive && setUnread(r.unread)).catch(() => {});
    check();
    const t = setInterval(check, 60000);
    return () => { alive = false; clearInterval(t); };
  }, [user, pathname]);

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden>o</span>
            <span>onlinetuition<b>zm</b></span>
          </Link>
          <button className="nav-toggle" aria-label="Toggle navigation" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span /><span /><span />
          </button>
          <nav className={`nav ${open ? 'open' : ''}`}>
            <NavLink to="/tuitions">Find tuition</NavLink>
            <NavLink to="/learn">Learning Lab</NavLink>
            <NavLink to="/pricing">Pricing</NavLink>
            {user ? (
              <>
                {user.role === 'admin' ? <NavLink to="/admin">Admin</NavLink> : <NavLink to="/dashboard">My space</NavLink>}
                <NavLink to="/messages" className="nav-msg">Messages{unread > 0 && <span className="badge" aria-label={`${unread} unread`}>{unread}</span>}</NavLink>
                <button className="btn btn-ghost" onClick={signOut}>Sign out</button>
              </>
            ) : (
              <>
                <NavLink to="/login">Sign in</NavLink>
                <Link className="btn btn-primary" to="/join">Join free</Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <AnnouncementBar />
      <main>
        <Outlet />
      </main>
      <footer className="footer" id="contact">
        <div className="container footer-grid">
          <div>
            <div className="brand light"><span className="brand-mark" aria-hidden>o</span><span>onlinetuition<b>zm</b></span></div>
            <p>Live, small-group tuition with real teachers, for every school child.</p>
          </div>
          <div>
            <h4>Learn</h4>
            <Link to="/tuitions">Browse tuitions</Link>
            <Link to="/learn">Learning Lab games</Link>
            <Link to="/join/student">Join as a student</Link>
            <Link to="/join/parent">Join as a parent</Link>
          </div>
          <div>
            <h4>Teach</h4>
            <Link to="/join/teacher">Become a teacher</Link>
            <Link to="/pricing">Fees</Link>
          </div>
          <div>
            <h4>Talk to us</h4>
            {contact?.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}
            {contact?.phone && <a href={`tel:${contact.phone.replace(/\s/g, '')}`}>{contact.phone}</a>}
            {contact?.address && <span>{contact.address}</span>}
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/terms">Terms of Use</Link>
          </div>
        </div>
        <p className="container footer-disclaimer">onlinetuitionzm is an online platform that connects students with independent teachers. It is not a school or an examining or awarding body. It is not accredited by, or affiliated with, any education or qualifications authority, and it does not award certificates or qualifications. <Link to="/terms">Read more</Link></p>
        <div className="container footer-note">© {new Date().getFullYear()} onlinetuitionzm, a {contact?.company || 'FugiPay Technology Limited'} company · Payments secured by Flutterwave</div>
      </footer>
    </>
  );
}
