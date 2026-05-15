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
    let qParts = [];
    if (args.query) qParts.push(args.query);
    if (args.year) qParts.push(`first_publish_year:${args.year}`);

    // Si on n'a ni query ni année, on ne fait pas de recherche vide
    if (qParts.length === 0 && !args.author && !args.subject) return [];

    let searchUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(qParts.join(" "))}`;
    
    // On ajoute systématiquement language:fre pour filtrer les résultats francophones
    // et on demande le champ 'editions' pour récupérer les titres localisés
    // ainsi que 'series_name' et 'series_position' pour les numéros de tomes
    searchUrl += `&language=fre&fields=key,title,author_name,cover_i,isbn,first_publish_year,subject,number_of_pages_median,editions,series_name,series_position`;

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
      const isbn = doc.isbn?.[0];
      // On tente de récupérer le titre et la couverture de l'édition française (prioritaire pour l'affichage)
      const editionDoc = doc.editions?.docs?.[0];
      let localizedTitle = editionDoc?.title || doc.title;
      const localizedCoverId = editionDoc?.cover_i || doc.cover_i;

      // Ajout du numéro de tome si disponible
      if (doc.series_position?.[0]) {
        localizedTitle = `${localizedTitle} (Tome ${doc.series_position[0]})`;
      }

      const editionKey = editionDoc?.key || doc.key;
      return {
        olid: editionKey?.split("/").filter(Boolean).pop(),
        title: localizedTitle,
        author: doc.author_name?.join(", ") || "Auteur Inconnu",
        primaryCover: localizedCoverId
          ? `https://covers.openlibrary.org/b/id/${localizedCoverId}-L.jpg`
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

    // Force le rafraîchissement si le cache contient d'anciens IDs (format différent)
    const isOldCache =
      cached &&
      cached.books.length > 0 &&
      !cached.books[0]?.olid?.startsWith("OL");

    // Cache de 12h pour Open Library (plus stable)
    if (cached && !isOldCache && now - cached.updatedAt < 1000 * 60 * 60 * 12) {
      return cached.books;
    }

    try {
      // On récupère un plus grand pool (100 livres) pour pouvoir mélanger
      const response = await fetch(
        `https://openlibrary.org/search.json?q=language:fre&sort=trending&limit=100&fields=key,title,author_name,cover_i,isbn,subject,editions,series_position`,
      );
      const data = await response.json();

      // On mélange et on prend les 15 premiers
      const allBooks = (data.docs || []).map((doc: any) => {
        const isbn = doc.isbn?.[0];
        const editionDoc = doc.editions?.docs?.[0];
        let localizedTitle = editionDoc?.title || doc.title;
        const localizedCoverId = editionDoc?.cover_i || doc.cover_i;

        // Ajout du numéro de tome si disponible
        if (doc.series_position?.[0]) {
          localizedTitle = `${localizedTitle} (Tome ${doc.series_position[0]})`;
        }

        const editionKey = editionDoc?.key || doc.key;

        return {
            olid: editionKey?.split("/").filter(Boolean).pop(),
          title: localizedTitle,
          author: doc.author_name?.join(", ") || "Auteur Inconnu",
          primaryCover: localizedCoverId
            ? `https://covers.openlibrary.org/b/id/${localizedCoverId}-L.jpg`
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
      console.error("Trending fetch failed:", err);
      return !isOldCache ? cached?.books || [] : [];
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
  args: { olid: v.string() },
  handler: async (ctx, args) => {
    // olid peut être un identifiant de Work (W) ou d'Edition (M)
    const isEdition = args.olid.endsWith("M");
    let workData: any = null;
    let primaryEdition: any = null;
    let workId = args.olid;

    if (isEdition) {
      // Si c'est une édition, on récupère d'abord ses détails pour trouver le Work
      try {
        const edResp = await fetch(
          `https://openlibrary.org/books/${args.olid}.json`,
        );
        primaryEdition = await edResp.json();
        if (primaryEdition.works && primaryEdition.works.length > 0) {
          workId = primaryEdition.works[0].key.split("/").pop();
        }
      } catch (e) {
        console.error("Erreur edition fetch", e);
      }
    }

    // Récupération des données du Work
    try {
      const workResp = await fetch(
        `https://openlibrary.org/works/${workId}.json`,
      );
      workData = await workResp.json();
    } catch (e) {
      console.error("Erreur work fetch", e);
      if (!primaryEdition) return null;
      // On continue avec l'édition si on l'a
    }

    // Si on n'a pas encore d'édition primaire ou si elle n'est pas en français,
    // on cherche une édition française associée au Work
    const isFrench = (ed: any) =>
      ed?.languages?.some((l: any) => l.key === "/languages/fre");

    if (!primaryEdition || !isFrench(primaryEdition)) {
      try {
        // On cherche parmi les 100 premières éditions
        const editionsResp = await fetch(
          `https://openlibrary.org/works/${workId}/editions.json?limit=100`,
        );
        const editionsData = await editionsResp.json();
        const frenchEdition = editionsData.entries?.find(isFrench);
        if (frenchEdition) {
          primaryEdition = frenchEdition;
        }
      } catch (e) {
        console.error("Erreur editions list fetch", e);
      }
    }

    // Récupération de l'auteur (via le Work ou l'Edition)
    let authorName = "Auteur Inconnu";
    const authors = workData?.authors || primaryEdition?.authors;
    if (authors && authors.length > 0) {
      try {
        const authorKey = authors[0].author?.key || authors[0].key;
        if (authorKey) {
          const authorResponse = await fetch(
            `https://openlibrary.org${authorKey}.json`,
          );
          const authorData = await authorResponse.json();
          authorName = authorData.name;
        }
      } catch (e) {
        console.error("Erreur author fetch", e);
      }
    }

    // Extraction des métadonnées avec priorité à l'édition (Française si possible)
    let title = primaryEdition?.title || workData?.title || "Titre Inconnu";
    
    // Ajout du numéro de tome si disponible (via le Work)
    const seriesPosition = workData?.series?.[0]?.position || workData?.series_position?.[0];
    if (seriesPosition) {
      title = `${title} (Tome ${seriesPosition})`;
    }
    
    // Normalisation de la description (peut être string ou {value: string})
    const getDescription = (obj: any) => {
      if (!obj) return "";
      if (typeof obj === "string") return obj;
      return obj.value || "";
    };

    const description = 
      getDescription(primaryEdition?.description) || 
      getDescription(workData?.description) || 
      "";

    const coverId = primaryEdition?.covers?.[0] || workData?.covers?.[0];
    const pageCount = primaryEdition?.number_of_pages || workData?.number_of_pages || null;
    const isbn = primaryEdition?.isbn_13?.[0] || primaryEdition?.isbn_10?.[0] || null;

    return {
      olid: workId,
      editionOlid: isEdition ? args.olid : (primaryEdition?.key?.split("/").pop() || null),
      title: title,
      author: authorName,
      primaryCover: coverId
        ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
        : null,
      fallbackCover: null,
      description: description,
      isbn: isbn,
      publishedDate: (() => {
        const rawDate = primaryEdition?.publish_date || workData?.first_publish_date || workData?.created?.value;
        if (!rawDate) return "Date inconnue";
        const yearMatch = rawDate.match(/\d{4}/);
        return yearMatch ? yearMatch[0] : rawDate;
      })(),
      pageCount: pageCount,
      categories: (primaryEdition?.subjects || workData?.subjects || []).slice(0, 5),
    };
  },
});

export const getOrCreateBook = mutation({
  args: {
    olid: v.string(),
    title: v.string(),
    author: v.string(),
    isbn: v.optional(v.union(v.string(), v.null())),
    coverUrl: v.optional(v.union(v.string(), v.null())),
    description: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("books")
      .withIndex("by_olid", (q) => q.eq("olid", args.olid))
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
        `https://openlibrary.org/search.json?q=language:fre&sort=random&limit=1&fields=key,title,author_name,cover_i,isbn,first_sentence,editions,series_position`,
      );
      const data = await response.json();

      const doc = data.docs?.[0];
      if (!doc) return null;

      const isbn = doc.isbn?.[0];
      const editionDoc = doc.editions?.docs?.[0];
      let localizedTitle = editionDoc?.title || doc.title;
      const localizedCoverId = editionDoc?.cover_i || doc.cover_i;

      // Ajout du numéro de tome si disponible
      if (doc.series_position?.[0]) {
        localizedTitle = `${localizedTitle} (Tome ${doc.series_position[0]})`;
      }

      const editionKey = editionDoc?.key || doc.key;
      return {
        olid: editionKey?.split("/").filter(Boolean).pop(),
        title: localizedTitle,
        author: doc.author_name?.join(", ") || "Auteur Inconnu",
        primaryCover: localizedCoverId
          ? `https://covers.openlibrary.org/b/id/${localizedCoverId}-L.jpg`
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
