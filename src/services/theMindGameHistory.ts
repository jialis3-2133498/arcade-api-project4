import type { GameState } from '@jialisheng/arcade-core';
import type { Game, TheMindGame } from '../types.js';
import { theMindGames } from '../db.js';

export async function saveCompletedGame(
    state: GameState
): Promise<void> {
    if (state.status !== 'finished') {
        throw new Error('Game status should be finished');
    }
    if (state.result === null) {
        throw new Error('Result should not be empty');
    }

    const document: Omit<TheMindGame, '_id'> = {
        roomId: state.roomId,
        creatorId: state.creatorId,
        players: state.players.map(player => ({
            playerId: player.playerId,
            username: player.username
        })),
        status: state.status,
        result: state.result,
        level: state.level,
        lives: state.lives,
        finishedAt: new Date()
    };
    console.log('Saving completed game:', state.roomId, state.result);

    const result = await theMindGames.updateOne(
        { roomId: state.roomId },
        { $setOnInsert: document },
        { upsert: true }
    );

    console.log('Completed game persistence:', {
        roomId: state.roomId,
        acknowledged: result.acknowledged,
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount,
        upsertedCount: result.upsertedCount,
        upsertedId: result.upsertedId
    });
}