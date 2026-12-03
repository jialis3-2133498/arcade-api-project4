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

export interface Cell {
    shipName: string | null;
    fired: boolean;
}

export type Board = Cell[][];

export type GameStatus = "waiting" | "active" | "completed";

export interface Game {
    _id: ObjectId;
    player1Id: ObjectId;
    player2Id: ObjectId | null;
    player1Board: Board;
    player2Board: Board;
    status: GameStatus;
    currentTurn: ObjectId | null;
    winnerId: ObjectId | null;
    createdAt: Date;
    updatedAt: Date;
    version: number;
}