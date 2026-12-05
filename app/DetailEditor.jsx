'use client';

import { useLayoutEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../components/ui/button';

export function DetailBody({ children }) {
  const viewport = useRef(null);
  const content = useRef(null);

  useLayoutEffect(() => {
    const frame = viewport.current;
    const body = content.current;
    let height = 0;

    function resize() {
      const next = Math.ceil(body.getBoundingClientRect().height);
      if (next === height || (next < height && body.querySelector('.detail-loading'))) return;
      height = next;
      frame.style.height = next + 'px';
    }

    resize();
    const sizeObserver = new ResizeObserver(resize);
    const contentObserver = new MutationObserver(resize);
    sizeObserver.observe(body);
    contentObserver.observe(body, { childList: true, subtree: true });
    return () => {
      sizeObserver.disconnect();
      contentObserver.disconnect();
    };
  }, []);

  return <div className="detail-viewport" ref={viewport}>
    <div className="detail-body" ref={content}>{children}</div>
  </div>;
}

export function DetailLoading({ label }) {
  return <div className="detail-loading" role="status">
    <span className="sr-only">{label}</span>
    <div aria-hidden="true"><span/><span/></div>
    <div aria-hidden="true"><span/><span/></div>
    <div aria-hidden="true"><span/><span/></div>
  </div>;
}

export function DetailEditor({ title, onBack, busy, children }) {
  return <section className="detail-editor">
    <header className="detail-editor-header">
      <Button type="button" variant="ghost" size="icon" className="detail-editor-back"
        aria-label="뒤로가기" onClick={onBack} autoFocus disabled={busy}><ArrowLeft size={18} /></Button>
      <h2>{title}</h2>
    </header>
    {children}
  </section>;
}
