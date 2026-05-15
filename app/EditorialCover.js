"use client";

import { useState, useEffect } from "react";

export default function EditorialCover({
  primary,
  fallback,
  title,
  className = "",
}) {
  const [src, setSrc] = useState(primary || fallback || null);
  const [hasSwitched, setHasSwitched] = useState(false);

  useEffect(() => {
    setSrc(primary || fallback || null);
    setHasSwitched(false);
  }, [primary, fallback]);

  const handleError = () => {
    if (!hasSwitched && primary && fallback && src === primary) {
      setSrc(fallback);
      setHasSwitched(true);
    } else {
      setSrc(null);
    }
  };

  const containerClasses = `relative aspect-[2/3] w-full overflow-hidden border border-white/10 bg-[#1a1a1a] shadow-2xl transition-all duration-700 hover:shadow-white/5 ${className}`;

  if (!src) {
    return (
      <div
        className={`${containerClasses} bg-[#111] border border-white/5 flex flex-col items-center justify-center p-6 text-center overflow-hidden group`}
      >
        {/* Paper texture overlay */}
        <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[url('https://www.transparenttextures.com/patterns/stardust.png')]" />

        <div className="relative z-10 flex flex-col items-center">
          <div className="w-8 h-[1px] bg-white/20 mb-4 transition-all group-hover:w-12" />
          <span className="text-[0.6rem] uppercase tracking-[0.3em] text-white/30 mb-3 font-medium">
            Passage
          </span>
          <h3 className="font-serif text-xs italic text-white/40 leading-relaxed line-clamp-4 px-2 group-hover:text-white/60 transition-colors">
            {title}
          </h3>
          <div className="w-4 h-[1px] bg-white/10 mt-4" />
        </div>

        {/* Corner accents */}
        <div className="absolute top-2 left-2 w-2 h-2 border-t border-l border-white/10" />
        <div className="absolute bottom-2 right-2 w-2 h-2 border-b border-r border-white/10" />
      </div>
    );
  }

  return (
    <div className={containerClasses}>
      <img
        key={src}
        src={src}
        alt={title}
        className="w-full h-full object-cover transition-all duration-700"
        onError={handleError}
      />
      <div className="absolute inset-0 pointer-events-none shadow-[inset_0_0_40px_rgba(0,0,0,0.3)] opacity-50 border border-white/5" />
    </div>
  );
}
