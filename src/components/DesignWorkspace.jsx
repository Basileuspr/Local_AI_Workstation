import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DESIGN_TAB } from '../designWorkspace';
import { loadNavigationOrder, orderedSections, NAVIGATION_ORDER_KEY } from '../navigationOrder';
import './DesignWorkspace.css';

export default function DesignWorkspace({ tab, active, pendingFocus, onNavigate, children }) {
  const [order, setOrder] = useState(loadNavigationOrder);
  const selectedTab = useRef(null);
  // Deferred viewers may mount after the next animation frame. Only transfer
  // focus for a tab-strip click, never for a sidebar visit or an editor update.
  useLayoutEffect(() => {
    if (!active || pendingFocus?.current?.target !== tab) return;
    const { origin } = pendingFocus.current;
    pendingFocus.current = null;
    if (document.activeElement === document.body || document.activeElement === origin ||
        document.activeElement?.closest('[data-capture-tab][hidden]')) selectedTab.current?.focus();
  }, [active, pendingFocus, tab]);
  useEffect(() => {
    const refresh = event => { if (!event.key || event.key === NAVIGATION_ORDER_KEY) setOrder(loadNavigationOrder()); };
    window.addEventListener('storage', refresh); window.addEventListener('navigation-order-changed', refresh);
    return () => { window.removeEventListener('storage', refresh); window.removeEventListener('navigation-order-changed', refresh); };
  }, []);
  const tabs = [{ id: DESIGN_TAB, label: 'UI Playground' }, ...orderedSections(order).find(section => section.id === 'design-code').items];
  function navigate(target) {
    if (pendingFocus) pendingFocus.current = target === tab ? null : { target, origin: document.activeElement };
    if (target === tab) selectedTab.current?.focus();
    onNavigate(target);
  }
  return <section className="design-workspace" aria-label="Design & Programming">
    <header className="design-heading"><div><span className="design-eyebrow">CREATE · EXPERIMENT · INSPECT</span><h1>Design &amp; Programming</h1></div><span className="design-local">Local workspace</span></header>
    <nav className="design-tabs" aria-label="Design & Programming tools">
      {tabs.map(item => <button key={item.id} type="button" data-design-route={item.id} aria-current={tab === item.id ? 'page' : undefined}
        ref={tab === item.id ? selectedTab : undefined} onClick={() => navigate(item.id)}>{item.label}</button>)}
    </nav>
    <div className="design-content">{children}</div>
  </section>;
}
