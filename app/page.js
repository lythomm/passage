"use client";

import { useState, useEffect, Suspense } from "react";
import { useAction, useMutation, Authenticated } from "convex/react";
import { api } from "../convex/_generated/api";
import Link from "next/link";
import EditorialCover from "./EditorialCover";
import { useSearchParams } from "next/navigation";

function HomeContent() {
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") || "";
  const urlAuthor = searchParams.get("author") || "";
  const urlYear = searchParams.get("year") || "";
  const urlSubject = searchParams.get("subject") || "";

  const [books, setBooks] = useState([]);
  const [trending, setTrending] = useState([]);
  const [loading, setLoading] = useState(false);
  const searchBooks = useAction(api.books.searchBooks);
  const getTrending = useAction(api.books.getTrendingBooks);

  // Initial trending books
  useEffect(() => {
    async function fetchTrending() {
      try {
        const results = await getTrending();
        setTrending(results);
      } catch (err) {
        console.error("Failed to fetch trending:", err);
      }
    }
    fetchTrending();
  }, [getTrending]);

  // Search when URL query changes
  useEffect(() => {
    if (urlQuery || urlAuthor || urlYear || urlSubject) {
      async function performSearch() {
        setLoading(true);
        try {
          const results = await searchBooks({
            query: urlQuery || undefined,
            author: urlAuthor || undefined,
            year: urlYear || undefined,
            subject: urlSubject || undefined,
          });
          setBooks(results);
        } catch (err) {
          console.error(err);
        } finally {
          setLoading(false);
        }
      }
      performSearch();
    } else {
      setBooks([]);
    }
  }, [urlQuery, urlAuthor, urlYear, urlSubject, searchBooks]);

  const hasSearch = urlQuery || urlAuthor || urlYear || urlSubject;
  const displayedBooks = hasSearch ? books : trending;

  const sectionTitle = urlQuery
    ? `Résultats pour "${urlQuery}"`
    : urlAuthor
      ? `Livres de ${urlAuthor}`
      : urlYear
        ? `Publications de ${urlYear}`
        : urlSubject
          ? `Genre : ${urlSubject}`
          : "Découvertes du moment";

  return (
    <main className="flex-1 max-w-screen-2xl mx-auto px-6 md:px-8 py-8 md:py-16 w-full overflow-x-hidden">
      {/* Hero Section - Masqué lors d'une recherche */}
      {!hasSearch && (
        <header className="mb-12 md:mb-20 relative animate-editorial">
          <div className="flex flex-col md:flex-row items-start md:items-end justify-between gap-6 md:gap-10">
            <div className="max-w-4xl">
              <h1 className="text-5xl sm:text-7xl md:text-[8rem] leading-[0.85] md:leading-[0.8] font-serif tracking-tighter mb-6 md:mb-8">
                L'Esprit <br />
                <span className="italic text-accent block md:inline">
                  du Mot.
                </span>
              </h1>
              <p className="text-base md:text-xl font-light leading-relaxed opacity-60 max-w-2xl">
                Un sanctuaire pour le voyage littéraire. Documentez vos
                lectures, explorez de nouveaux mondes et rejoignez une
                communauté d'esprits curieux.
              </p>
            </div>
            <div className="hidden md:block text-right self-end">
              <span className="text-[6rem] font-serif italic opacity-5 leading-none select-none">
                Vol. 1
              </span>
            </div>
          </div>
        </header>
      )}

      {/* Results Section */}
      <section className="animate-editorial [animation-delay:200ms]">
        <div className="editorial-divider mb-8 md:mb-16" />
        <div className="flex items-center justify-between mb-12 md:mb-16">
          <h2 className="text-[10px] md:text-xs uppercase tracking-[0.4em] text-accent font-bold">
            {loading ? "Exploration des archives..." : sectionTitle}
          </h2>
          <div className="h-[1px] flex-1 bg-muted mx-8 opacity-20" />
        </div>

        <div
          className={`grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-y-16 md:gap-y-24 gap-x-6 md:gap-x-12 transition-opacity duration-500 ${loading ? "opacity-30" : "opacity-100"}`}
        >
          {displayedBooks.map((book, index) => (
            <Link
              key={book.googleBooksId}
              href={`/books/${book.googleBooksId}`}
              className="book-card group flex flex-col items-start text-left h-full"
              style={{ animationDelay: `${index * 50}ms` }}
            >
              <EditorialCover
                primary={book.primaryCover}
                fallback={book.fallbackCover}
                title={book.title}
                className="w-full mb-4 md:mb-6 shadow-lg"
              />
              <div className="space-y-1 md:space-y-2 w-full">
                <span className="text-[8px] md:text-[9px] uppercase tracking-widest text-accent font-bold">
                  {book.categories?.[0] || "Littérature"}
                </span>
                <h3 className="text-base md:text-xl leading-tight group-hover:text-accent transition-colors line-clamp-2 font-serif font-medium">
                  {book.title}
                </h3>
                <p 
                  className="text-xs md:text-sm opacity-50 truncate w-full" 
                  title={book.author}
                >
                  {book.author}
                </p>
              </div>
            </Link>
          ))}
        </div>

        {displayedBooks.length === 0 && !loading && (
          <div className="py-24 md:py-48 flex items-center justify-center">
            <div className="text-center space-y-4 md:space-y-6">
              <div className="w-8 md:w-12 h-[1px] bg-accent mx-auto mb-8 md:mb-12" />
              <span className="font-serif italic text-3xl sm:text-5xl md:text-7xl opacity-5 block px-6">
                {urlQuery
                  ? "Aucun trésor ne correspond à votre requête."
                  : "Les archives sont momentanément vides."}
              </span>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center min-h-screen">
          <span className="font-serif italic text-2xl animate-pulse opacity-20">
            Passage...
          </span>
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
