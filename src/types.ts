import type { ObjectId } from "mongodb";

export interface User {
    _id: ObjectId;
    email: string;
    passwordHash: string;
    createdAt: Date;
}

export interface Session {
    _id: string;
    userId: ObjectId;
    expiresAt: Date;
}