import type { GameState, Player, ClientGameState, ClientPlayer } from '@jialisheng/arcade-core';
import { randomUUID } from 'node:crypto';

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

const rooms = new Map<string, GameState>();

export function createRoom(
    playerId: string,
    username: string
): GameState {
    const player: Player = {
        playerId,
        username,
        connected: false
    };

    const state: GameState = {
        roomId: randomUUID(),
        creatorId: playerId,
        status: 'waiting',
        result: null,
        players: [player],
        level: 1,
        lives: 0,
        hands: {},
        pile: []
    };
    rooms.set(state.roomId, state);
    return state;
}

export function getRoom(roomId: string): GameState | undefined {
    const room = rooms.get(roomId);
    if (room !== undefined) {
        return room;
    }
    return undefined;
}

export function listRooms(playerId: string): GameState[] {
    const roomList = Array.from(rooms.values());
    return roomList.filter(room => {
        const isAvailable = 
            room.status === 'waiting' &&
            room.players.length < MAX_PLAYERS;
        const isMember = room.players.some(
        player => player.playerId === playerId
        );
        const isMyActiveRoom = 
            isMember && room.status !== 'finished';
        return isAvailable || isMyActiveRoom;
    });
}

export function joinRoom(
    roomId: string,
    playerId: string,
    username: string
): GameState {
    const room = getRoom(roomId);
    if (room === undefined) {
       throw new Error('Room does not exist');
    }
    if (room.status === 'finished') {
        throw new Error('The game is already finished');
    }
    if (room.players.some(
        player => player.playerId === playerId)) {
        return room;
    }
    if (room.status === 'playing') {
        throw new Error('The game already started');
    }
    if (room.players.length >= MAX_PLAYERS) {
        throw new Error('Room is full');
    }
    const player: Player = {
        playerId: playerId,
        username: username,
        connected: false
    };
    room.players.push(player);
    updateRoom(room);
    return room;
}

export function updateRoom(state: GameState): void {
    if (!rooms.has(state.roomId)) {
        throw new Error('Room does not exist');
    }
    rooms.set(state.roomId, state);
}

export function toClientGameState(
    state: GameState,
    playerId: string): ClientGameState {
    const clientPlayers: ClientPlayer[] = state.players.map(player => {
        return {
            ...player,
            cardCount: state.hands[player.playerId]?.length ?? 0
        };
    });
    const currentPlayerHand = state.hands[playerId] ?? [];
    const returnObject: ClientGameState = {
        roomId: state.roomId,
        creatorId: state.creatorId,
        status: state.status,
        result: state.result,
        players: clientPlayers,
        level: state.level,
        lives: state.lives,
        pile: [...state.pile],
        hand: [...currentPlayerHand]
    };
    return returnObject;
}