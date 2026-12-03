import { Hono } from "hono";
import { MongoServerError, ObjectId } from "mongodb";
import type { User, Session} from "../types.js";
import { users, sessions} from "../db.js";
import { randomUUID } from "node:crypto";
import { getCookie } from "hono/cookie";
import { getUserId } from "../middleware/auth.js";
import {
    reallyReallySecureHashPassword,
    reallyReallySecureVerifyPassword
} from "../utils/password.js";

const auth = new Hono();

auth.post("/signup", async (c) => {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    let body: unknown
    try {
        body = await c.req.json();
    } catch {
        return c.json({ error: 'Invalid JSON body' }, 400);
    }
    // Verify body: it should be a non-null, non-array object.
    if (typeof body !== 'object' || body == null || Array.isArray(body)) {
        return c.json({ error: 'Body must be a JSON object' }, 400);
    }
    // Verify email: type should be string, not null, and exists in body
    if (!("email" in body) || typeof body.email !== "string" || !body.email.trim()) {
        return c.json({ error: "Email is required" }, 400);
    }
    // Verify password: should be string and exists in body
    if (!("password" in body) || typeof body.password !== "string") {
        return c.json({ error: "Password is required" }, 400);
    }

    // Set up email variable into lowercase
    const email = body.email.trim().toLowerCase();
    const password = body.password;
    if (!emailPattern.test(email)) {
        return c.json({ error: "Invalid email input" }, 400);
    }

    if (password.length < 8) {
        return c.json({
            error: "Password must be at least 8 characters long"
        }, 400);
    }
    if (Buffer.byteLength(password, "utf-8") > 72) {
        return c.json({
            error: "Password must not exceed 72 bytes"
        }, 400);
    }

    // Check whether the email already exists in the users db
    const existingUser = await users.findOne({ email: email });
    if (existingUser) {
        return c.json({ error: "Email already exists" }, 409);
    }

    // Hash the password
    const passwordHash = await reallyReallySecureHashPassword(password);

    // Construct a new user document
    const newUser: User = {
        _id: new ObjectId(),
        email,
        passwordHash,
        createdAt: new Date()
    };

    // Insert the new user into the users db
    try {
         await users.insertOne(newUser);
    } catch(error) {
        if (error instanceof MongoServerError && error.code === 11000) {
            return c.json({ error: "Email already exists" }, 409);
        }
        throw error;
    }
    return c.json({
        message: "User registered successfully",
        userId: newUser._id.toHexString(),
        email: newUser.email
    }, 201);

});

auth.post("/login", async (c) => {
    // Verify the request body
    let body: unknown;
    try{
        body = await c.req.json();
    } catch {
        return c.json({ error: "Body is required" }, 400);
    }
    // Verify body: it should be a non-null, non-array object.
    if (typeof body !== 'object' || body == null || Array.isArray(body)) {
        return c.json({ error: 'Body must be a JSON object' }, 400);
    }
    // Verify email: type should be string, not null, and exists in body
    if (!("email" in body) || typeof body.email !== "string" || !body.email.trim()) {
        return c.json({ error: "Email is required" }, 400);
    }
    // Verify password: should be string and exists in body
    if (!("password" in body) || typeof body.password !== "string") {
        return c.json({ error: "Password is required" }, 400);
    }

    // Find user
    const email = body.email.trim().toLowerCase();
    const password = body.password;

    if (!password || Buffer.byteLength(password, "utf-8") > 72) {
        return c.json({ error: "Invalid password input" }, 400);
    };

    const user = await users.findOne({ email: email });

    if (!user) {
        return c.json({ error: "Invalid email or password" }, 401);
    }
    const isPasswordValid = await reallyReallySecureVerifyPassword(password, user.passwordHash);
    if (!isPasswordValid) {
        return c.json({ error: "Invalid email or password" }, 401);
    }
    const sessionId = randomUUID();
    const sessionDuration = 7 * 24 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + sessionDuration);
    const newSession: Session = {
        _id: sessionId,
        userId: user._id,
        expiresAt: expiresAt
    };
    await sessions.insertOne(newSession);
    return c.json({
        "message": "Login successful",
        "sessionId": sessionId
    }, 200);
});

auth.post("/logout", async (c) => {
    const sessionId = getCookie(c, "sid");
    if (!sessionId) {
        return c.json({ error: "Unauthorized" }, 401);
    }
    const result = await sessions.deleteOne({
        _id: sessionId
    });
    if (result.deletedCount !== 1) {
        return c.json({ error: "Invalid session" }, 401);
    }
    return c.json({ message: "Successfully logged out" }, 200);
});

auth.get("/me", async (c) => {
    const userId = await getUserId(c);
    if (userId === null) {
        return c.json({ error: "Invalid session"}, 401);
    }
    const user = await users.findOne({
        _id: userId
    });
    if (!user) {
        return c.json({ error: "User does not exist" }, 401);
    }
    return c.json({
        "userId": userId.toHexString(),
        "email": user.email
    }, 200);

});
export default auth;