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
    googleBooksId: v.string(),
    coverUrl: v.optional(v.union(v.string(), v.null())),
    description: v.optional(v.union(v.string(), v.null())),
    pageCount: v.optional(v.number()),
    publishedDate: v.optional(v.string()),
  }).index("by_google_id", ["googleBooksId"]),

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
      v.literal("read")
    ),
    updatedAt: v.number(),
  }).index("by_user_status", ["userId", "status"]),

  trending_cache: defineTable({
    books: v.array(v.any()),
    updatedAt: v.number(),
  }),
});
