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

    const queryKey = JSON.stringify({
      q: args.query?.toLowerCase().trim() || "",
      a: args.author?.toLowerCase().trim() || "",
      y: args.year || "",
      s: args.subject?.toLowerCase().trim() || "",
    });

    // 1. Vérification du cache (24h)
    const cached = await ctx.runQuery(api.books.getSearchCache, { queryKey });
    if (cached && Date.now() - cached.updatedAt < 1000 * 60 * 60 * 24) {
      console.log(`Cache hit for the search: ${queryKey}`);
      return cached.results;
    }

    console.log(
      `Cache not found for the search: ${queryKey}, calling OL API...`,
    );

    const fields =
      "key,title,author_name,cover_i,isbn,first_publish_year,subject,number_of_pages_median,editions,series_name,series_position,language";
    const authorParam = args.author
      ? `&author=${encodeURIComponent(args.author)}`
      : "";
    const subjectParam = args.subject
      ? `&subject=${encodeURIComponent(args.subject)}`
      : "";

    // FONCTION DE RECHERCHE RÉUTILISABLE
    const performSearch = async (useLanguageFilter: boolean) => {
      let url = `https://openlibrary.org/search.json?q=${encodeURIComponent(qParts.join(" "))}`;
      if (useLanguageFilter) url += "&language=fre";
      url += `&fields=${fields}${authorParam}${subjectParam}&limit=20`;

      const res = await fetch(url);
      const data = await res.json();
      return data.docs || [];
    };

    // ÉTAPE 1 : On tente en français
    let docs = await performSearch(true);

    // ÉTAPE 2 : Si vide, on tente sans filtre
    if (docs.length === 0) {
      docs = await performSearch(false);
    }

    const finalResults = docs.map((doc: any) => {
      const isbn = doc.isbn?.[0];
      // On cherche une édition qui a une couverture parmi les résultats de l'API
      const editionDoc = doc.editions?.docs?.find((ed: any) => ed.cover_i) || doc.editions?.docs?.[0];
      let localizedTitle = editionDoc?.title || doc.title;
      const localizedCoverId = editionDoc?.cover_i || doc.cover_i;

      if (doc.series_position?.[0]) {
        localizedTitle = `${localizedTitle} (Tome ${doc.series_position[0]})`;
      }

      const workId = doc.key?.split("/").filter(Boolean).pop();
      return {
        olid: workId,
        title: localizedTitle,
        author: doc.author_name?.join(", ") || "Auteur Inconnu",
        coverId: localizedCoverId?.toString() || null,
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

    // 2. Mise à jour du cache
    await ctx.runMutation(api.books.updateSearchCache, {
      queryKey,
      results: finalResults,
    });

    return finalResults;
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

        const workId = doc.key?.split("/").filter(Boolean).pop();

        return {
          olid: workId,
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

export const getSearchCache = query({
  args: { queryKey: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("search_cache")
      .withIndex("by_queryKey", (q) => q.eq("queryKey", args.queryKey))
      .unique();
  },
});

export const updateSearchCache = mutation({
  args: { queryKey: v.string(), results: v.array(v.any()) },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("search_cache")
      .withIndex("by_queryKey", (q) => q.eq("queryKey", args.queryKey))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        results: args.results,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("search_cache", {
        queryKey: args.queryKey,
        results: args.results,
        updatedAt: Date.now(),
      });
    }
  },
});

export const getBookDetails = action({
  args: { olid: v.string(), coverId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    // 1. VÉRIFICATION EN BASE DE DONNÉES
    // On utilise une query interne pour vérifier si on connaît déjà ce livre
    const existingBook = await ctx.runQuery(api.books.getBookByOlid, {
      olid: args.olid,
    });
    if (existingBook) {
      console.log(`Book found in cache for ${args.olid}`);
      return {
        ...existingBook,
        primaryCover: existingBook.coverUrl,
        fallbackCover: null,
      };
    }

    console.log(`No cache found for ${args.olid}, calling Open Library API...`);

    // 2. RÉCUPÉRATION API (si non trouvé en base)
    const isEdition = args.olid.endsWith("M");
    let workData: any = null;
    let primaryEdition: any = null;
    let workId = args.olid;

    if (isEdition) {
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

    try {
      const workResp = await fetch(
        `https://openlibrary.org/works/${workId}.json`,
      );
      workData = await workResp.json();
    } catch (e) {
      console.error("Erreur work fetch", e);
      if (!primaryEdition) return null;
    }

    const isFrench = (ed: any) =>
      ed?.languages?.some((l: any) => l.key === "/languages/fre");
    const isEnglish = (ed: any) =>
      ed?.languages?.some((l: any) => l.key === "/languages/eng");

    let allEditions: any[] = [];
    if (!primaryEdition || !isFrench(primaryEdition)) {
      try {
        const editionsResp = await fetch(
          `https://openlibrary.org/works/${workId}/editions.json?limit=100`,
        );
        const editionsData = await editionsResp.json();
        allEditions = editionsData.entries || [];

        const frenchEdition = allEditions.find(isFrench);
        const englishEdition = allEditions.find(isEnglish);

        if (frenchEdition) {
          primaryEdition = frenchEdition;
        } else if (englishEdition) {
          primaryEdition = englishEdition;
        } else if (allEditions.length > 0) {
          primaryEdition = allEditions[0];
        }
      } catch (e) {
        console.error("Erreur editions list fetch", e);
      }
    }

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

    let title = primaryEdition?.title || workData?.title || "Titre Inconnu";
    const seriesPosition =
      workData?.series?.[0]?.position || workData?.series_position?.[0];
    if (seriesPosition) title = `${title} (Tome ${seriesPosition})`;

    const getDescriptionText = (obj: any) => {
      if (!obj) return "";
      if (typeof obj === "string") return obj;
      return obj.value || "";
    };

    const description =
      getDescriptionText(primaryEdition?.description) ||
      getDescriptionText(workData?.description) ||
      "";

    // RECHERCHE DE COUVERTURE ROBUSTE
    // On utilise en priorité le coverId passé par le frontend (cohérence search -> details)
    let coverId = args.coverId || primaryEdition?.covers?.[0] || workData?.covers?.[0];

    // Si toujours pas de couverture, on cherche dans TOUTES les éditions récupérées
    if (!coverId && allEditions.length > 0) {
      const editionWithCover = allEditions.find(
        (ed) => ed.covers && ed.covers.length > 0,
      );
      if (editionWithCover) {
        coverId = editionWithCover.covers[0];
      }
    }
    const pageCount =
      primaryEdition?.number_of_pages || workData?.number_of_pages || null;
    const isbn =
      primaryEdition?.isbn_13?.[0] || primaryEdition?.isbn_10?.[0] || null;

    const bookData = {
      olid: workId,
      title: title,
      author: authorName,
      primaryCover: coverId
        ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
        : null,
      coverUrl: coverId
        ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
        : null,
      fallbackCover: null,
      description: description,
      isbn: isbn,
      publishedDate: (() => {
        const rawDate =
          primaryEdition?.publish_date || workData?.first_publish_date;
        if (!rawDate) return "Date inconnue";
        const yearMatch = rawDate.match(/\d{4}/);
        return yearMatch ? yearMatch[0] : rawDate;
      })(),
      pageCount: pageCount || undefined,
      categories: (primaryEdition?.subjects || workData?.subjects || []).slice(
        0,
        5,
      ),
    };

    // 3. SAUVEGARDE EN BASE POUR LES PROCHAINS UTILISATEURS
    await ctx.runMutation(api.books.getOrCreateBook, bookData);

    return bookData;
  },
});

export const getBookByOlid = query({
  args: { olid: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("books")
      .withIndex("by_olid", (q) => q.eq("olid", args.olid))
      .unique();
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
    pageCount: v.optional(v.number()),
    publishedDate: v.optional(v.string()),
    categories: v.optional(v.array(v.string())),
    // Champs temporaires pour le frontend, non stockés en base
    primaryCover: v.optional(v.union(v.string(), v.null())),
    fallbackCover: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("books")
      .withIndex("by_olid", (q) => q.eq("olid", args.olid))
      .unique();

    if (existing) return existing._id;

    // On ne garde que les champs définis dans le schéma pour l'insertion
    const { primaryCover, fallbackCover, ...dbFields } = args;
    return await ctx.db.insert("books", dbFields);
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

      const workId = doc.key?.split("/").filter(Boolean).pop();
      return {
        olid: workId,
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
