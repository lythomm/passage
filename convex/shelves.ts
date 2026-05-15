import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

export const updateShelf = mutation({
  args: {
    bookId: v.id("books"),
    status: v.union(
      v.literal("want_to_read"),
      v.literal("currently_reading"),
      v.literal("read")
    ),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const existing = await ctx.db
      .query("shelves")
      .withIndex("by_user_status", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("bookId"), args.bookId))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        status: args.status,
        updatedAt: Date.now(),
      });
      return existing._id;
    }

    return await ctx.db.insert("shelves", {
      userId,
      bookId: args.bookId,
      status: args.status,
      updatedAt: Date.now(),
    });
  },
});

export const getBookStatus = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    return await ctx.db
      .query("shelves")
      .withIndex("by_user_status", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("bookId"), args.bookId))
      .unique();
  },
});

export const getUserBookStatusByGoogleId = query({
  args: { googleBooksId: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const book = await ctx.db
      .query("books")
      .withIndex("by_google_id", (q) => q.eq("googleBooksId", args.googleBooksId))
      .unique();

    if (!book) return null;

    return await ctx.db
      .query("shelves")
      .withIndex("by_user_status", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("bookId"), book._id))
      .unique();
  },
});
