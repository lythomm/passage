"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

export function SearchBar() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(
    searchParams.get("q") || 
    searchParams.get("author") || 
    searchParams.get("year") || 
    ""
  );

  // Synchronise l'input avec l'URL (q, auteur ou année)
  useEffect(() => {
    const q = searchParams.get("q");
    const author = searchParams.get("author");
    const year = searchParams.get("year");
    setQuery(q || author || year || "");
  }, [searchParams]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    const params = new URLSearchParams();
    params.set("q", query.trim());
    router.push(`/?${params.toString()}`);
  };

  return (
    <div className="flex flex-col gap-2">
      <form onSubmit={handleSubmit} className="relative flex items-center group w-full max-w-[280px] md:max-w-md">
        <div className="relative w-full">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un livre..."
            className="w-full bg-white/5 border border-white/10 py-2 pl-10 pr-12 text-sm font-serif italic rounded-full focus:outline-none focus:border-accent/50 focus:bg-white/10 transition-all placeholder:text-foreground/30 placeholder:italic"
          />
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
            <Search className="w-4 h-4 opacity-20 group-focus-within:opacity-100 group-hover:opacity-60 transition-all" />
          </div>
        </div>
        <button 
          type="submit" 
          className="sr-only"
        >
          Rechercher
        </button>
      </form>
    </div>
  );
}
