// Database Document Types
import type { ObjectId } from 'mongodb';
import type { createRandomBoard } from '@jialisheng/arcade-core';
import type { Player, GameResult } from '@jialisheng/arcade-core';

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
export type Board = ReturnType<typeof createRandomBoard>;
export type Cell = Board[number][number];

export type GameStatus = 'waiting' | 'active' | 'completed';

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

export interface TheMindGame {
	_id: ObjectId;
	roomId: string;
	creatorId: string;

	// In the arcade-core, Player has 'playerId', 'username', and 'connected'
	// But we do not need 'connected' info in our database
	players: Pick<Player, 'playerId' | 'username'>[];
	status: string;

	// In arcade-core, result can be null, but we do not need result in DB
	result: Exclude<GameResult, null>;
	level: number;
	lives: number;
	finishedAt: Date;

}
