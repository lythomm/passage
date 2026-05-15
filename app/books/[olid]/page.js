"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Authenticated, Unauthenticated } from "convex/react";
import { motion, AnimatePresence } from "framer-motion";
import EditorialCover from "@/app/EditorialCover";
import { useToast } from "@/app/Toast";
import { Check, BookOpen, Bookmark } from "lucide-react";

function ReviewContent({ content }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isLong = content.length > 50;
  const displayContent = isExpanded ? content : content.slice(0, 150);

  return (
    <div className="space-y-2">
      <p className="font-serif text-lg leading-relaxed opacity-90 first-letter:text-3xl first-letter:font-light">
        {displayContent}
        {!isExpanded && isLong && "..."}
      </p>
      {isLong && (
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="text-[10px] uppercase tracking-[0.2em] opacity-40 hover:opacity-100 transition-opacity"
        >
          {isExpanded ? "Voir moins" : "Voir plus"}
        </button>
      )}
    </div>
  );
}

export default function BookPage() {
  const { olid } = useParams();
  const router = useRouter();
  const [bookData, setBookData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const fetchedOlid = useRef(null);

  const getBookDetails = useAction(api.books.getBookDetails);
  const getOrCreateBook = useMutation(api.books.getOrCreateBook);
  const updateShelf = useMutation(api.shelves.updateShelf);
  const addReview = useMutation(api.reviews.addReview);

  const userBook = useQuery(api.shelves.getUserBookStatusByOlid, {
    olid: olid,
  });
  const userReview = useQuery(
    api.reviews.getUserReview,
    userBook?.bookId ? { bookId: userBook.bookId } : "skip",
  );
  const allReviews = useQuery(
    api.reviews.getBookReviews,
    userBook?.bookId ? { bookId: userBook.bookId } : "skip",
  );

  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Sync state with existing review
  useEffect(() => {
    if (userReview) {
      setRating(userReview.rating);
      setContent(userReview.content);
    }
  }, [userReview]);
  const [modalView, setModalView] = useState("selection"); // "selection" or "review"
  const { showToast } = useToast();

  useEffect(() => {
    if (isModalOpen) {
      document.body.style.overflow = "hidden";
      setModalView("selection");
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isModalOpen]);

  const searchParams = useSearchParams();
  const urlCoverId = searchParams.get("coverId");

  useEffect(() => {
    if (fetchedOlid.current === olid) return;
    
    async function fetchBook() {
      try {
        fetchedOlid.current = olid;
        const result = await getBookDetails({ 
          olid: olid,
          coverId: urlCoverId || undefined 
        });
        if (result) {
          setBookData(result);
        }
      } catch (err) {
        console.error(err);
        fetchedOlid.current = null; // Reset on error to allow retry
      } finally {
        setLoading(false);
      }
    }
    fetchBook();
  }, [olid, getBookDetails]);

  const handleStatusChange = async (status) => {
    if (!bookData) return;
    const bookId = await getOrCreateBook({
      olid: bookData.olid,
      title: bookData.title,
      author: bookData.author,
      isbn: bookData.isbn,
      coverUrl: bookData.primaryCover || bookData.fallbackCover,
      description: bookData.description,
    });
    await updateShelf({ bookId, status });

    if (status === "read") {
      setModalView("review");
    } else {
      const labels = {
        read: "Lu",
        currently_reading: "En cours de lecture",
        want_to_read: "À lire",
      };
      setIsModalOpen(false);
      showToast(`Ajouté à ${labels[status]}`);
    }
  };

  const handleReview = async (e) => {
    e.preventDefault();
    if (!bookData) return;
    setSubmitting(true);
    try {
      const bookId = await getOrCreateBook({
        olid: bookData.olid,
        title: bookData.title,
        author: bookData.author,
        isbn: bookData.isbn,
        coverUrl: bookData.primaryCover || bookData.fallbackCover,
        description: bookData.description,
      });
      await addReview({ bookId, rating, content });
      setContent("");
      showToast("Critique partagée avec le sanctuaire.");
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading)
    return (
      <div className="flex-1 flex items-center justify-center min-h-[60vh]">
        <span className="font-serif italic text-xl md:text-2xl animate-pulse opacity-40">
          Consultation des archives...
        </span>
      </div>
    );

  if (!bookData)
    return <div className="p-20 text-center font-serif">Livre non trouvé.</div>;

  return (
    <>
      <main className="flex-1 max-w-7xl mx-auto px-6 md:px-8 w-full pb-24 animate-editorial">
        <div className="mb-12 md:mb-16 pt-8 md:pt-12">
          <button
            onClick={() => router.back()}
            className="group inline-flex items-center gap-3 text-[10px] uppercase tracking-[0.3em] font-bold opacity-40 hover:opacity-100 transition-all cursor-pointer"
          >
            <span className="text-lg font-serif italic group-hover:-translate-x-1 transition-transform">
              ←
            </span>
            Retour
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] gap-12 md:gap-24">
          {/* Cover Sidebar */}
          <aside className="max-w-[240px] md:max-w-none mx-auto md:mx-0 w-full">
            <div className="md:sticky md:top-32 space-y-6">
              <EditorialCover
                primary={bookData.primaryCover}
                fallback={bookData.fallbackCover}
                title={bookData.title}
                className="w-full shadow-2xl"
              />
              <Authenticated>
                <div className="flex justify-center pt-2">
                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="w-12 h-12 border border-muted hover:border-accent hover:text-accent transition-all flex items-center justify-center rounded-full group bg-background/50 backdrop-blur-sm shadow-lg"
                    title="Classer l'ouvrage"
                  >
                    <span className="text-2xl font-light group-hover:scale-125 transition-transform">
                      +
                    </span>
                  </button>
                </div>
              </Authenticated>
            </div>
          </aside>

          {/* Content Section */}
          <section className="space-y-8 md:space-y-12">
            <header className="space-y-4">
              {userBook && (
                <div className="inline-flex items-center gap-2 mb-2">
                  <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
                  <span className="text-[10px] uppercase tracking-[0.3em] font-bold text-accent">
                    {userBook.status === "read" && "Déjà lu"}
                    {userBook.status === "currently_reading" &&
                      "En cours de lecture"}
                    {userBook.status === "want_to_read" && "À lire plus tard"}
                  </span>
                </div>
              )}
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-4">
                <h1 className="text-4xl sm:text-5xl leading-[0.9] tracking-tighter">
                  {bookData.title}
                </h1>
                <p className="text-xl md:text-xl opacity-80 tracking-[0.08rem] whitespace-nowrap">
                  {bookData.publishedDate &&
                  /\d/.test(bookData.publishedDate) ? (
                    <span
                      className="underline underline-offset-4 text-accent cursor-pointer hover:opacity-70 transition-opacity"
                      onClick={() =>
                        router.push(
                          `/?year=${encodeURIComponent(bookData.publishedDate)}`,
                        )
                      }
                    >
                      {bookData.publishedDate}
                    </span>
                  ) : (
                    <span>{bookData.publishedDate}</span>
                  )}
                  {"  "}
                  par{"  "}
                  <span
                    className="underline underline-offset-4 text-accent cursor-pointer hover:opacity-70 transition-opacity"
                    onClick={() =>
                      router.push(
                        `/?author=${encodeURIComponent(bookData.author)}`,
                      )
                    }
                  >
                    {bookData.author}
                  </span>
                  {bookData.pageCount && (
                    <span className="opacity-40 ml-2">
                      • {bookData.pageCount} pages
                    </span>
                  )}
                </p>
              </div>
              {bookData.categories && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {bookData.categories.map((category, i) => (
                    <span
                      key={i}
                      className="tag cursor-pointer! "
                      onClick={() =>
                        router.push(`/?subject=${encodeURIComponent(category)}`)
                      }
                    >
                      {category}
                    </span>
                  ))}
                </div>
              )}
            </header>

            <div className="flex flex-wrap gap-3 md:gap-4">
              <Unauthenticated>
                <p className="text-sm italic opacity-40 font-serif">
                  Connectez-vous pour ajouter ce livre à votre collection.
                </p>
              </Unauthenticated>
            </div>

            <div className="prose prose-invert font-serif leading-relaxed opacity-70 max-w-none text-base md:text-lg border-l-2 border-muted pl-6 md:pl-8 italic">
              <div dangerouslySetInnerHTML={{ __html: bookData.description }} />
            </div>

            {/* Reviews Section */}
            <div className="mt-20 pt-10 border-t border-white/5">
              <div className="flex items-center justify-between mb-12">
                <h2 className="text-2xl font-light tracking-widest uppercase opacity-50">
                  Critiques{" "}
                  <span className="text-xs ml-2 opacity-50">
                    ({allReviews?.length || 0})
                  </span>
                </h2>
                <Authenticated>
                  {!userReview && (
                    <button
                      onClick={() => {
                        setModalView("review");
                        setIsModalOpen(true);
                      }}
                      className="text-xs uppercase tracking-widest hover:text-accent transition-colors"
                    >
                      Rédiger un avis
                    </button>
                  )}
                </Authenticated>
              </div>

              <div className="space-y-16">
                {allReviews?.length === 0 ? (
                  <p className="font-serif italic opacity-40 text-lg">
                    Aucun commentaire pour le moment. Soyez le premier à
                    partager votre lecture.
                  </p>
                ) : (
                  allReviews?.map((review) => (
                    <div key={review._id} className="group relative">
                      <div className="flex flex-col md:flex-row gap-8">
                        {/* Author Info */}
                        <div className="md:w-1/4 flex flex-row md:flex-col gap-4 items-center md:items-start">
                          {review.user?.image ? (
                            <img
                              src={review.user.image}
                              alt=""
                              className="w-10 h-10 rounded-full border border-white/10 grayscale"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-xs opacity-50">
                              {review.user?.name?.charAt(0)}
                            </div>
                          )}
                          <div>
                            <p className="text-sm font-medium tracking-tight">
                              {review.user?.name}
                            </p>
                            <p className="text-[10px] uppercase tracking-widest opacity-30 mt-1">
                              {new Date(review.createdAt).toLocaleDateString(
                                "fr-FR",
                                {
                                  day: "numeric",
                                  month: "long",
                                  year: "numeric",
                                },
                              )}
                            </p>
                          </div>
                        </div>

                        {/* Content */}
                        <div className="md:w-3/4 space-y-4">
                          <div className="flex items-center gap-1 opacity-60">
                            {[...Array(5)].map((_, i) => {
                              if (review.rating <= i) return null;
                              return (
                                <span key={i} className="text-lg text-accent">
                                  {review.rating >= i + 1 ? "★" : "½"}
                                </span>
                              );
                            })}
                          </div>
                          <ReviewContent content={review.content} />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      </main>
      {/* Status Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 bg-background/80 backdrop-blur-md z-50 flex items-center justify-center p-6"
            onClick={() => setIsModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{
                opacity: 1,
                scale: 1,
                y: 0,
                maxWidth: modalView === "review" ? "672px" : "448px",
              }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{
                type: "spring",
                damping: 25,
                stiffness: 300,
              }}
              className="bg-background border border-muted p-8 md:p-12 w-full shadow-2xl space-y-8 relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setIsModalOpen(false)}
                className="absolute top-4 right-4 text-2xl opacity-20 hover:opacity-100 transition-opacity p-2 cursor-pointer"
              >
                ×
              </button>
              {modalView === "selection" ? (
                <motion.div
                  key="selection"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="space-y-8"
                >
                  <div className="space-y-2">
                    <h2 className="text-3xl font-serif italic">
                      Ma Bibliothèque
                    </h2>
                    <p className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
                      Définir le statut de lecture
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    <button
                      onClick={() => handleStatusChange("read")}
                      className={`w-full py-4 border ${userBook?.status === "read" ? "border-accent text-accent bg-accent/5" : "border-muted"} hover:border-accent hover:text-accent transition-all font-serif italic text-lg text-left px-6 rounded-full flex justify-between items-center group cursor-pointer`}
                    >
                      <div className="flex items-center gap-3">
                        <Check
                          className={`w-5 h-5 transition-opacity ${userBook?.status === "read" ? "opacity-100" : "opacity-40 group-hover:opacity-100"}`}
                        />
                        <span>Déjà lu</span>
                      </div>
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity">
                        →
                      </span>
                    </button>
                    <button
                      onClick={() => handleStatusChange("currently_reading")}
                      className={`w-full py-4 border ${userBook?.status === "currently_reading" ? "border-accent text-accent bg-accent/5" : "border-muted"} hover:border-accent hover:text-accent transition-all font-serif italic text-lg text-left px-6 rounded-full flex justify-between items-center group cursor-pointer`}
                    >
                      <div className="flex items-center gap-3">
                        <BookOpen
                          className={`w-5 h-5 transition-opacity ${userBook?.status === "currently_reading" ? "opacity-100" : "opacity-40 group-hover:opacity-100"}`}
                        />
                        <span>En cours de lecture</span>
                      </div>
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity">
                        →
                      </span>
                    </button>
                    <button
                      onClick={() => handleStatusChange("want_to_read")}
                      className={`w-full py-4 border ${userBook?.status === "want_to_read" ? "border-accent text-accent bg-accent/5" : "border-muted"} hover:border-accent hover:text-accent transition-all font-serif italic text-lg text-left px-6 rounded-full flex justify-between items-center group cursor-pointer`}
                    >
                      <div className="flex items-center gap-3">
                        <Bookmark
                          className={`w-5 h-5 transition-opacity ${userBook?.status === "want_to_read" ? "opacity-100" : "opacity-40 group-hover:opacity-100"}`}
                        />
                        <span>À lire plus tard</span>
                      </div>
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity">
                        →
                      </span>
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="review"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-8"
                >
                  <div className="space-y-2">
                    <h2 className="text-3xl font-serif italic">
                      Partagez votre avis
                    </h2>
                    <p className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
                      Une trace de votre lecture dans les archives
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => {
                      handleReview(e);
                      setIsModalOpen(false);
                    }}
                    className="space-y-12"
                  >
                    <div className="space-y-12">
                      <div className="space-y-4">
                        <span className="block text-[9px] uppercase tracking-[0.2em] opacity-40 font-bold">
                          Note de l'ouvrage
                        </span>
                        <div className="flex justify-between">
                          <div className="flex">
                            {[1, 2, 3, 4, 5].map((starValue) => (
                              <div key={starValue} className="relative flex">
                                {/* Left Half (0.5) */}
                                <button
                                  type="button"
                                  className="w-6 h-12 cursor-pointer z-10"
                                  onMouseEnter={() =>
                                    setHoverRating(starValue - 0.5)
                                  }
                                  onMouseLeave={() => setHoverRating(0)}
                                  onClick={() => {
                                    const newVal = starValue - 0.5;
                                    setRating(rating === newVal ? 0 : newVal);
                                  }}
                                />
                                {/* Right Half (1.0) */}
                                <button
                                  type="button"
                                  className="w-6 h-12 cursor-pointer z-10"
                                  onMouseEnter={() => setHoverRating(starValue)}
                                  onMouseLeave={() => setHoverRating(0)}
                                  onClick={() => {
                                    setRating(
                                      rating === starValue ? 0 : starValue,
                                    );
                                  }}
                                />

                                {/* Visual Stars */}
                                <div className="absolute inset-0 flex pointer-events-none">
                                  {/* Background star (muted/empty) */}
                                  <svg
                                    className="w-12 h-12 text-muted opacity-75"
                                    fill="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
                                  </svg>

                                  {/* Foreground star (filled/active) */}
                                  {(hoverRating || rating) >=
                                    starValue - 0.5 && (
                                    <svg
                                      className="absolute inset-0 w-12 h-12 text-accent transition-all duration-300"
                                      fill="currentColor"
                                      viewBox="0 0 24 24"
                                      style={{
                                        clipPath:
                                          (hoverRating || rating) ===
                                          starValue - 0.5
                                            ? "inset(0 50% 0 0)"
                                            : "none",
                                      }}
                                    >
                                      <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
                                    </svg>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                          <span className="ml-6 text-2xl font-serif italic text-accent min-w-[3ch] flex items-center">
                            {hoverRating || rating || "—"}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <span className="block text-[9px] uppercase tracking-[0.2em] opacity-40 font-bold">
                          Vos Pensées (facultatif)
                        </span>
                        <textarea
                          value={content}
                          onChange={(e) => setContent(e.target.value)}
                          placeholder="Ce que l'œuvre vous a laissé..."
                          className="w-full bg-transparent border-b border-muted py-2 min-h-[100px] focus:outline-none focus:border-accent font-serif italic text-lg transition-colors resize-none"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="group relative w-full py-6 bg-accent border border-accent transition-all duration-500 flex items-center justify-center overflow-hidden"
                      >
                        <div className="relative flex items-center">
                          <span className="font-sans uppercase text-[10px] tracking-[0.4em] font-bold text-white pl-[0.4em] transition-colors duration-500">
                            {submitting
                              ? "Archivage en cours..."
                              : "Enregistrer la critique"}
                          </span>

                          {/* Arrow appearing on hover without shifting text */}
                          <div className="absolute left-full ml-4 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-500 text-white">
                            <svg
                              className="w-4 h-4"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M17 8l4 4m0 0l-4 4m4-4H3"
                              />
                            </svg>
                          </div>
                        </div>
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
