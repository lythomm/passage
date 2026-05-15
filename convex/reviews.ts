import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

export const addReview = mutation({
  args: {
    bookId: v.id("books"),
    rating: v.number(),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    // Check if a review already exists for this user and book
    const existingReview = await ctx.db
      .query("reviews")
      .withIndex("by_user_book", (q) =>
        q.eq("userId", userId).eq("bookId", args.bookId),
      )
      .unique();

    if (existingReview) {
      // Overwrite existing review
      return await ctx.db.patch(existingReview._id, {
        rating: args.rating,
        content: args.content,
        createdAt: Date.now(),
      });
    }

    // Create new review if none exists
    return await ctx.db.insert("reviews", {
      ...args,
      userId,
      createdAt: Date.now(),
    });
  },
});

export const getBookReviews = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    const reviews = await ctx.db
      .query("reviews")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .collect();

    // Enrich reviews with user info
    const reviewsWithUser = await Promise.all(
      reviews.map(async (review) => {
        const user = await ctx.db.get(review.userId);
        return {
          ...review,
          user: user ? {
            name: user.displayName || user.name || "Lecteur Anonyme",
            image: user.image,
          } : null,
        };
      })
    );

    return reviewsWithUser.sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const getUserReview = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    return await ctx.db
      .query("reviews")
      .withIndex("by_user_book", (q) =>
        q.eq("userId", userId).eq("bookId", args.bookId),
      )
      .unique();
  },
});
