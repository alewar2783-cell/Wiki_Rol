"use client";

import { type RefObject, useEffect, useState } from "react";

/** El tamaño (en píxeles enteros) del contenido de un elemento, al día cuando cambia (girar, pantalla completa). */
export function useElementSize(ref: RefObject<HTMLElement | null>): { w: number; h: number } {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box) return;
      const next = { w: Math.floor(box.width), h: Math.floor(box.height) };
      setSize((current) => (current.w === next.w && current.h === next.h ? current : next));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}
