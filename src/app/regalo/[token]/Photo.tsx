"use client";

import { useEffect, useRef, useState } from "react";

/** A picture of the news, or nothing if the site stops serving it. */
export function Photo({ src, credit, className }: { src: string; credit: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // It may have failed before React was there to hear it
  useEffect(() => {
    if (ref.current?.complete && !ref.current.naturalWidth) setFailed(true);
  }, []);
  if (failed) return null;
  return (
    <figure className={className}>
      {/* No referrer: the address of this page is the key to it */}
      <img ref={ref} src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      <figcaption>{credit}</figcaption>
    </figure>
  );
}
