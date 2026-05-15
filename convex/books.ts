import { action, query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { api } from "./_generated/api";

export const searchBooks = action({
  args: {
    query: v.optional(v.string()),
    author: v.optional(v.string()),
    year: v.optional(v.string()),
    subject: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let qParts = ["language:fre"];
    if (args.query) qParts.push(args.query);
    if (args.year) qParts.push(`first_publish_year:${args.year}`);

    let searchUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(qParts.join(" "))}&fields=key,title,author_name,cover_i,isbn,first_publish_year,subject,number_of_pages_median`;

    if (args.author) {
      searchUrl += `&author=${encodeURIComponent(args.author)}`;
    }
    if (args.subject) {
      searchUrl += `&subject=${encodeURIComponent(args.subject)}`;
    }

    searchUrl += "&limit=20";

    const response = await fetch(searchUrl);
    const data = await response.json();

    return (data.docs || []).map((doc: any) => {
      const coverId = doc.cover_i;
      const isbn = doc.isbn?.[0];

        return {
        googleBooksId: doc.key.split("/").pop(),
        title: doc.title,
        author: doc.author_name?.join(", ") || "Auteur Inconnu",
        primaryCover: coverId
          ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
          : isbn
            ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=404`
            : null,
        fallbackCover: null,
        description: doc.first_sentence?.[0] || "",
        isbn: isbn,
        publishedDate: doc.first_publish_year?.toString(),
        pageCount: doc.number_of_pages_median || null,
        categories: doc.subject?.slice(0, 3) || [],
      };
    });
  },
});

export const getTrendingBooks = action({
  args: {},
  handler: async (ctx) => {
    const cached = await ctx.runQuery(api.books.getCachedTrending);
    const now = Date.now();

    // Force le rafraîchissement si le cache contient des IDs Google (qui n'ont pas de préfixe OL)
    const isOldCache =
      cached &&
      cached.books.length > 0 &&
      !cached.books[0].googleBooksId.startsWith("OL");

    // Cache de 12h pour Open Library (plus stable)
    if (cached && !isOldCache && now - cached.updatedAt < 1000 * 60 * 60 * 12) {
      return cached.books;
    }

    try {
      // On récupère un plus grand pool (100 livres) pour pouvoir mélanger
      const response = await fetch(
        `https://openlibrary.org/search.json?q=language:fre&sort=trending&limit=100`,
      );
      const data = await response.json();

      // On mélange et on prend les 15 premiers
      const allBooks = (data.docs || []).map((doc: any) => {
        const coverId = doc.cover_i;
        const isbn = doc.isbn?.[0];

        return {
          googleBooksId: doc.key.split("/").pop(),
          title: doc.title,
          author: doc.author_name?.join(", ") || "Auteur Inconnu",
          primaryCover: coverId
            ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
            : isbn
              ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=404`
              : null,
          fallbackCover: null,
          categories: doc.subject?.slice(0, 3) || [],
        };
      });

      // Mélange de Fisher-Yates simplifié
      const shuffled = allBooks.sort(() => 0.5 - Math.random());
      const books = shuffled.slice(0, 15);

      await ctx.runMutation(api.books.updateTrendingCache, { books });
      return books;
    } catch (err) {
      return cached?.books || [];
    }
  },
});

export const getCachedTrending = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("trending_cache").order("desc").first();
  },
});

export const updateTrendingCache = mutation({
  args: { books: v.array(v.any()) },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("trending_cache").collect();
    for (const doc of existing) {
      await ctx.db.delete(doc._id);
    }
    await ctx.db.insert("trending_cache", {
      books: args.books,
      updatedAt: Date.now(),
    });
  },
});

export const getBookDetails = action({
  args: { googleBooksId: v.string() },
  handler: async (ctx, args) => {
    // googleBooksId est ici un identifiant Open Library (ex: OL12345W)
    const response = await fetch(
      `https://openlibrary.org/works/${args.googleBooksId}.json`,
    );
    const data = await response.json();

    // Récupération de l'auteur
    let authorName = "Auteur Inconnu";
    if (data.authors && data.authors.length > 0) {
      try {
        const authorResponse = await fetch(
          `https://openlibrary.org${data.authors[0].author.key}.json`,
        );
        const authorData = await authorResponse.json();
        authorName = authorData.name;
      } catch (e) {
        console.error("Erreur lors de la récupération de l'auteur", e);
      }
    }

    const coverId = data.covers?.[0];
    const description =
      typeof data.description === "string"
        ? data.description
        : data.description?.value || "";

    // Tentative de récupération du nombre de pages via les éditions
    let pageCount = data.number_of_pages || null;
    if (!pageCount) {
      try {
        const editionsResponse = await fetch(
          `https://openlibrary.org/works/${args.googleBooksId}/editions.json?limit=1`,
        );
        const editionsData = await editionsResponse.json();
        if (editionsData.entries && editionsData.entries.length > 0) {
          pageCount = editionsData.entries[0].number_of_pages || null;
        }
      } catch (e) {
        console.error("Erreur lors de la récupération du nombre de pages", e);
      }
    }

    return {
      googleBooksId: args.googleBooksId,
      title: data.title,
      author: authorName,
      primaryCover: coverId
        ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
        : null,
      fallbackCover: null,
      description: description,
      isbn: null,
      publishedDate: (() => {
        const rawDate = data.first_publish_date || data.created?.value;
        if (!rawDate) return "Date inconnue";
        // Si c'est une date ISO, on extrait l'année
        const yearMatch = rawDate.match(/\d{4}/);
        return yearMatch ? yearMatch[0] : rawDate;
      })(),
      pageCount: pageCount,
      categories: data.subjects?.slice(0, 5) || [],
    };
  },
});

export const getOrCreateBook = mutation({
  args: {
    googleBooksId: v.string(),
    title: v.string(),
    author: v.string(),
    isbn: v.optional(v.union(v.string(), v.null())),
    coverUrl: v.optional(v.union(v.string(), v.null())),
    description: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("books")
      .withIndex("by_google_id", (q) =>
        q.eq("googleBooksId", args.googleBooksId),
      )
      .unique();

    if (existing) return existing._id;

    return await ctx.db.insert("books", {
      ...args,
    });
  },
});

export const getBook = query({
  args: { id: v.id("books") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});
export const getRandomBook = action({
  args: {},
  handler: async (ctx) => {
    try {
      // On tire un livre au hasard parmi les livres en français
      const response = await fetch(
        `https://openlibrary.org/search.json?q=language:fre&sort=random&limit=1`,
      );
      const data = await response.json();

      const doc = data.docs?.[0];
      if (!doc) return null;

      const coverId = doc.cover_i;
      const isbn = doc.isbn?.[0];

      return {
        googleBooksId: doc.key.split("/").pop(),
        title: doc.title,
        author: doc.author_name?.join(", ") || "Auteur Inconnu",
        primaryCover: coverId
          ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
          : isbn
            ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=404`
            : null,
        description: doc.first_sentence?.[0] || "",
      };
    } catch (e) {
      console.error("Erreur lors de la récupération d'un livre au hasard", e);
      return null;
    }
  },
});
