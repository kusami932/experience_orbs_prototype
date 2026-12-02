import { useCallback, useEffect, useRef, useState } from 'react';

/** Measures an element's content-box width with ResizeObserver (not viewport guessing). */
export function useElementWidth<T extends HTMLElement>(): [(node: T | null) => void, number] {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((node: T | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!node) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? node.getBoundingClientRect().width;
      setWidth((prev) => (Math.abs(prev - w) < 0.01 ? prev : w));
    });
    ro.observe(node);
    observer.current = ro;
  }, []);
  useEffect(() => () => observer.current?.disconnect(), []);
  return [ref, width];
}
