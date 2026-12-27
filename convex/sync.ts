import { query, mutation, type QueryCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { mergeSnapshots } from "./syncMerge";

const PRIMARY_SYNC_KEY = "miimoo_primary";

const MAX_PIN_FAILURES = 10;
const PIN_WINDOW_MS = 15 * 60 * 1000;

/** Rejects unless `token` belongs to a device that has unlocked with the PIN. */
async function requireSession(ctx: QueryCtx, token: string): Promise<void> {
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q) => q.eq("token", token))
    .first();
  // ConvexError (not Error) so the code survives production error redaction
  if (!session) throw new ConvexError("UNAUTHORIZED");
}

/**
 * Check the PIN and register the device's own random 256-bit token as a session.
 * Wrong PINs are counted across all callers, so return (never throw) on failure:
 * throwing would roll the count back.
 */
export const unlock = mutation({
  args: {
    pin: v.string(),
    token: v.string(),
  },
  handler: async (ctx, args): Promise<{ status: "OK" | "INVALID_PIN" | "LOCKED" | "NOT_CONFIGURED" }> => {
    const masterPin = process.env.MASTER_PIN?.trim();
    if (!masterPin || !/^\d{6}$/.test(masterPin)) return { status: "NOT_CONFIGURED" };
    if (!/^[0-9a-f]{64}$/.test(args.token)) return { status: "INVALID_PIN" };

    const now = Date.now();
    const attempts = await ctx.db.query("pinAttempts").first();
    const inWindow = attempts !== null && now - attempts.windowStart < PIN_WINDOW_MS;
    const failures = inWindow ? attempts.failures : 0;
    if (failures >= MAX_PIN_FAILURES) return { status: "LOCKED" };

    if (args.pin !== masterPin) {
      const next = { windowStart: inWindow ? attempts.windowStart : now, failures: failures + 1 };
      if (attempts) await ctx.db.patch(attempts._id, next);
      else await ctx.db.insert("pinAttempts", next);
      return { status: "INVALID_PIN" };
    }

    await ctx.db.insert("sessions", { token: args.token });
    return { status: "OK" };
  },
});

/** End this device's session. */
export const lock = mutation({
  args: {
    token: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();
    if (session) await ctx.db.delete(session._id);
  },
});

/**
 * Pull cloud sync data snapshot.
 */
export const pull = query({
  args: {
    token: v.string(),
  },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.token);

    const existing = await ctx.db
      .query("cloudSyncStore")
      .withIndex("by_syncKey", (q) => q.eq("syncKey", PRIMARY_SYNC_KEY))
      .first();

    const serverTime = Date.now();

    if (!existing) {
      return {
        found: false,
        data: null,
        lastSyncedAt: null,
        serverTime,
      };
    }

    return {
      found: true,
      data: existing.data,
      lastSyncedAt: existing.lastSyncedAt,
      serverTime,
    };
  },
});

/**
 * Push and merge client data into cloud sync store.
 */
export const push = mutation({
  args: {
    token: v.string(),
    clientData: v.string(),
    clientTimestamp: v.number(),
  },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.token);

    let parsedClient: any;
    try {
      parsedClient = JSON.parse(args.clientData);
    } catch (err) {
      throw new Error("Invalid clientData: Expected valid JSON string");
    }

    if (!parsedClient || typeof parsedClient !== "object") {
      throw new Error("Invalid clientData: Expected a JSON object");
    }

    const existing = await ctx.db
      .query("cloudSyncStore")
      .withIndex("by_syncKey", (q) => q.eq("syncKey", PRIMARY_SYNC_KEY))
      .first();

    const now = Date.now();

    if (!existing) {
      await ctx.db.insert("cloudSyncStore", {
        syncKey: PRIMARY_SYNC_KEY,
        data: args.clientData,
        lastSyncedAt: now,
        version: 1,
        updatedBy: typeof parsedClient.userName === "string" ? parsedClient.userName : undefined,
      });

      return {
        success: true,
        mergedData: args.clientData,
        serverTime: now,
      };
    }

    // Existing record found: shared id-based merge (newer updatedAt wins, tombstones purged)
    let existingData: any = {};
    try {
      existingData = JSON.parse(existing.data);
    } catch (err) {
      existingData = {};
    }

    const mergedSnapshot = { ...mergeSnapshots(existingData, parsedClient), lastSyncedAt: now };
    const userName = mergedSnapshot.userName;

    const mergedDataString = JSON.stringify(mergedSnapshot);

    await ctx.db.patch(existing._id, {
      data: mergedDataString,
      lastSyncedAt: now,
      version: (existing.version || 0) + 1,
      updatedBy: typeof userName === "string" ? userName : undefined,
    });

    return {
      success: true,
      mergedData: mergedDataString,
      serverTime: now,
    };
  },
});
