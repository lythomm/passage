import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

export default defineSchema({
  ...authTables,
  users: defineTable({
    ...authTables.users.validator.fields,
    displayName: v.optional(v.string()),
  }),
  books: defineTable({
    title: v.string(),
    author: v.string(),
    isbn: v.optional(v.union(v.string(), v.null())),
    olid: v.string(), // Identifiant unique (Open Library ou Google Books)
    coverUrl: v.optional(v.union(v.string(), v.null())),
    description: v.optional(v.union(v.string(), v.null())),
    pageCount: v.optional(v.number()),
    publishedDate: v.optional(v.string()),
    categories: v.optional(v.array(v.string())),
  }).index("by_olid", ["olid"]).index("by_isbn", ["isbn"]),

  search_cache: defineTable({
    queryKey: v.string(), // Clé unique basée sur les params de recherche
    results: v.array(v.any()), // Liste des livres trouvés
    updatedAt: v.number(),
  }).index("by_queryKey", ["queryKey"]),

  reviews: defineTable({
    bookId: v.id("books"),
    userId: v.id("users"),
    rating: v.number(),
    content: v.string(),
    createdAt: v.number(),
  })
    .index("by_book", ["bookId"])
    .index("by_user_book", ["userId", "bookId"]),

  shelves: defineTable({
    userId: v.id("users"),
    bookId: v.id("books"),
    status: v.union(
      v.literal("want_to_read"),
      v.literal("currently_reading"),
      v.literal("read"),
    ),
    updatedAt: v.number(),
  }).index("by_user_status", ["userId", "status"]),

  trending_cache: defineTable({
    books: v.array(v.any()),
    updatedAt: v.number(),
  }),
});
