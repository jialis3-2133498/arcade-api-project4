import { Hono } from "hono";
import bcrypt from "bcrypt";
import { MongoServerError, ObjectId } from "mongodb";
import type { User } from "../types.js";
import { users } from "../db.js";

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
        return c.json({ error: 'Body must be an JSON object' }, 400);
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
    const passwordHash = await bcrypt.hash(password, 12);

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
export default auth;