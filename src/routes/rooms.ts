import { Hono } from 'hono';
import { getUserId } from '../middleware/auth.js';
import { users } from '../db.js';
import { theMindGames } from '../db.js';

import {
    createRoom,
    getRoom,
    listRooms,
    joinRoom,
    toClientGameState
} from '../services/roomLobby.js';

const roomRouter = new Hono();

roomRouter.post('/', async (c) => {
    const userId = await getUserId(c);

    if (!userId) {
        return c.json({ error: 'Unauthorized' }, 401);
    }
    const user = await users.findOne({ _id: userId });
    if (user === null) {
        return c.json({ error: 'user does not exist' }, 401);
    }
    const username = user.email.split('@')[0];
    const roomState = createRoom(userId.toString(), username);
    const roomId = roomState.roomId;
    return c.json({
        'roomId': roomId
    }, 201);
});

roomRouter.get('/', async (c) => {
    const userId = await getUserId(c);

    if (!userId) {
        return c.json({ error: 'Unauthorized' }, 401);
    }
    const user = await users.findOne({ _id: userId });
    if (user === null) {
        return c.json({ error: 'user does not exist' }, 401);
    }
    const playerId = userId.toString();
    const roomStates = listRooms(playerId);
    const clientGameStates = roomStates.map(roomState => {
        return toClientGameState(roomState, playerId)
    });
    return c.json({
        'rooms': clientGameStates
    }, 201);
});

roomRouter.get('/:id', async (c) => {
    const userId = await getUserId(c);

    if (!userId) {
        return c.json({ error: 'Unauthorized' }, 401);
    }
    const user = await users.findOne({ _id: userId });
    if (user === null) {
        return c.json({ error: 'user does not exist' }, 401);
    }
    const playerId = userId.toString();
    const roomId = c.req.param('id');
    const mindGameRoom = getRoom(roomId);

    if (mindGameRoom === undefined) {
        return c.json({ error: 'Room does not exist' }, 404);
    }
    const isMember = mindGameRoom.players.some(
        player => player.playerId === playerId);
    if (!isMember && mindGameRoom.status !== 'waiting') {
        return c.json({ error: 'User can not lookup this room' }, 403);
    }
    const clientGameState = toClientGameState(mindGameRoom, playerId);
    return c.json({
        'clientGameState': clientGameState
    }, 200);
});

roomRouter.post('/:id/players', async (c) => {
    const userId = await getUserId(c);

    if (!userId) {
        return c.json({ error: 'Unauthorized' }, 401);
    }
    const user = await users.findOne({ _id: userId });
    if (user === null) {
        return c.json({ error: 'user does not exist' }, 401);
    }
    const playerId = userId.toString();
    const username = user.email.split('@')[0];
    
    const roomId = c.req.param('id');
    const mindGameRoom = getRoom(roomId);
    if (mindGameRoom === undefined) {
        return c.json({ error: 'Room does not exist' }, 404);
    }

    const isMember = mindGameRoom.players.some(
        player => player.playerId === playerId);
    try {
        const roomState = joinRoom(roomId, playerId, username);
        const clientGameState = toClientGameState(roomState, playerId);
        return c.json({
            'clientGameState': clientGameState
        }, isMember ? 200 : 201);
    } catch (error) {
        if (error instanceof Error) {
            if (error.message === 'Room does not exist') {
                return c.json({ error: error.message }, 404);
            }

            if (
                error.message === 'The game is already finished' ||
                error.message === 'The game already started' ||
                error.message === 'Room is full'
            ) {
                return c.json({ error: error.message }, 409);
            }
        }
        throw error;
    }
    
    
});







export default roomRouter;