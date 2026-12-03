import type { Context } from "hono";
import type { ObjectId } from "mongodb";
import { getCookie } from "hono/cookie";
import { sessions } from "../db.js";

export async function getUserId(c: Context): Promise<ObjectId | null> {
    const sessionId = getCookie(c, "sid");
    if (!sessionId) {
        return null;
    }
    const session = await sessions.findOne({
        _id: sessionId,
        expiresAt: { $gt: new Date() }
    });
    if (!session) {
        return null;
    }
    const userId = session.userId;
    return userId;
}