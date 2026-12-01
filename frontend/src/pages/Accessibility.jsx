import React, {useEffect, useState} from 'react';

function storedNumber(key, fallback) {
  const value = Number(localStorage.getItem(key));
  return Number.isFinite(value) && value >= 90 && value <= 130 ? value : fallback;
}

export default function Accessibility() {
  const [font, setFont] = useState(() => storedNumber('kv-font', 100));
  const [contrast, setContrast] = useState(() => localStorage.getItem('kv-contrast') === 'true');
  const [reducedMotion, setReducedMotion] = useState(() => localStorage.getItem('kv-reduced-motion') === 'true');
  const [message, setMessage] = useState('');

  useEffect(() => {
    document.documentElement.style.fontSize = `${font}%`;
    localStorage.setItem('kv-font', String(font));
  }, [font]);
  useEffect(() => {
    document.documentElement.classList.toggle('high-contrast', contrast);
    localStorage.setItem('kv-contrast', String(contrast));
  }, [contrast]);
  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', reducedMotion);
    localStorage.setItem('kv-reduced-motion', String(reducedMotion));
  }, [reducedMotion]);

  function reset() {
    setFont(100);
    setContrast(false);
    setReducedMotion(false);
    setMessage('Accessibility preferences reset.');
  }

  return <>
    <div className="page-heading"><div><p className="eyebrow">PREFERENCES</p><h1>Accessibility</h1><p className="muted">Adjust the interface to make it easier to read and navigate.</p></div></div>
    <section className="panel form-panel"><h2>Display preferences</h2><div className="field"><div className="range-label"><label htmlFor="font">Text size</label><output htmlFor="font">{font}%</output></div><input id="font" type="range" min="90" max="130" step="10" value={font} onChange={(event) => { setFont(Number(event.target.value)); setMessage(''); }} aria-describedby="font-help" /><small className="hint" id="font-help">Choose a text size from 90% to 130%.</small></div><label className="check"><input type="checkbox" checked={contrast} onChange={(event) => { setContrast(event.target.checked); setMessage(''); }} />High contrast mode</label><label className="check"><input type="checkbox" checked={reducedMotion} onChange={(event) => { setReducedMotion(event.target.checked); setMessage(''); }} />Reduce interface motion</label><button className="btn secondary" type="button" onClick={reset}>Reset preferences</button><p className="status-message" role="status" aria-live="polite">{message}</p></section>
    <section className="panel"><h2>Keyboard navigation</h2><p>Use Tab and Shift+Tab to move between controls, Enter or Space to activate them, and Escape to close the mobile navigation.</p><p className="muted">A visible focus indicator shows the currently focused control. The “Skip to main content” link appears when it receives keyboard focus.</p></section>
  </>;
}
