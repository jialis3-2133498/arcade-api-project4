// Database Connection, Collections, Indexes
import { MongoClient } from 'mongodb';
import type { User, Session, Game, TheMindGame } from './types.js';

const uri = process.env.MONGODB_URI;

if (!uri) {
	throw new Error('MONGODB_URI is not defined');
}
const client = new MongoClient(uri);
export const db = client.db('arcade_project4');

// Create Database Collections based on the already difined types
export const users = db.collection<User>('users');
export const sessions = db.collection<Session>('sessions');
export const games = db.collection<Game>('games');
export const theMindGames = db.collection<TheMindGame>('theMindGames');

export async function connectDB() {
	// Connect to the database
	await client.connect();
	await db.command({ ping: 1 });

	console.log('Successfully connected to MongoDB');
}

export async function initializeIndexes() {
	// 1 means ascending index.
	await users.createIndex({ email: 1 }, { unique: true }, {});
	// expireAfterSeconds: 0 means Document will be deleted when the time 
	// exceeds TTL(Time To Live)
	await sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }, {});
	await theMindGames.createIndex({ roomId: 1}, { unique: true }, {});
	console.log('Successfully created indexes');
}
