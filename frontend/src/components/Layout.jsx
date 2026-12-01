import React, {useEffect, useRef, useState} from 'react';
import {NavLink, Outlet} from 'react-router-dom';
import {Accessibility, BookOpen, FlaskConical, LayoutDashboard, Menu, Settings, Users, X} from 'lucide-react';
import {useData} from '../data/store';

const links = [
  ['/', 'Dashboard', LayoutDashboard],
  ['/studies', 'Studies', BookOpen],
  ['/applicants', 'Applicants', Users],
  ['/accessibility', 'Accessibility', Accessibility],
  ['/settings', 'Settings', Settings]
];

export default function Layout() {
  const [open, setOpen] = useState(false);
  const closeButton = useRef(null);
  const menuButton = useRef(null);
  const {mock} = useData();

  useEffect(() => {
    if (!open) return undefined;
    closeButton.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  function closeMenu() {
    setOpen(false);
  }

  return <div className="shell">
    <aside id="main-navigation" className={`sidebar ${open ? 'open' : ''}`} aria-label="Main navigation">
      <div className="brand">
        <FlaskConical size={25} aria-hidden="true" />
        <span><strong>Research Allocation</strong><small>KV6014 Prototype</small></span>
        <button ref={closeButton} className="mobile-only icon-button menu-close" onClick={closeMenu} aria-label="Close menu"><X /></button>
      </div>
      <nav>{links.map(([path, label, Icon]) => <NavLink
        onClick={closeMenu}
        key={path}
        to={path}
        end={path === '/'}
        className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}
      ><Icon size={18} aria-hidden="true" />{label}</NavLink>)}</nav>
      <div className="sidebar-note">{mock ? 'Demo mode · Sample data' : 'Django API mode'}</div>
    </aside>
    {open && <button className="scrim" onClick={closeMenu} aria-label="Close navigation" />}
    <div className="content">
      <header className="topbar">
        <button ref={menuButton} className="mobile-only icon-button" onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open} aria-controls="main-navigation"><Menu /></button>
        <span>Researcher workspace</span><span className="top-tag">Frontend prototype</span>
      </header>
      <main id="main-content" className="main" tabIndex="-1"><Outlet /></main>
    </div>
  </div>;
}
