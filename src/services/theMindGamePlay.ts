import type{GameState} from '@jialisheng/arcade-core';
import { getRoom, updateRoom } from './roomLobby.js';
import { 
    dealLevel, 
    playCard, 
    isLevelComplete,
    MAX_LEVEL} from '@jialisheng/arcade-core'

const INITIAL_GAME_LEVEL = 1;
export function startGame(
    roomId: string,
    playerId: string
): GameState {
    const roomGameState = getRoom(roomId);
    if (!roomGameState) {
        throw new Error('Room does not exist');
    }
    if (roomGameState.status !== 'waiting') {
        throw new Error('Invalid room status');
    }
    if (roomGameState.creatorId !== playerId) {
        throw new Error('Only the room creator can start the game');
    }
    if (roomGameState.players.length > 4 || roomGameState.players.length < 2) {
        throw new Error('Invalid number of players');
    }
    for (const player of roomGameState.players) {
        if (player.connected === false) {
            throw new Error('Player must be connected');
        }
    }
    roomGameState.level = INITIAL_GAME_LEVEL;
    roomGameState.lives = roomGameState.players.length;

    const dealtHands = dealLevel(
        INITIAL_GAME_LEVEL,
        roomGameState.players.length
    );
    roomGameState.hands = {};
    for (let i=0; i<roomGameState.players.length; i++) {
        const player = roomGameState.players[i];
        roomGameState.hands[player.playerId] = dealtHands[i];
    }
    roomGameState.pile = [];
    roomGameState.result = null;
    roomGameState.status = 'playing';

    updateRoom(roomGameState);
    return roomGameState;
}

export function playGameCard(
    roomId: string,
    playerId: string,
    level: number,
    card: number
): GameState {
    // Business Logic Validation
    const roomGameState = getRoom(roomId);
    if (!roomGameState) {
        throw new Error('Room does not exist');
    }
    if (roomGameState.status !== 'playing') {
        throw new Error('Invalid room status');
    }
    const player = roomGameState.players.find(player => player.playerId === playerId);
    if (!player) {
        throw new Error('Player does not exist');
    }
    for (const player of roomGameState.players) {
        if (player.connected === false) {
            throw new Error('All players must be connected');
        }
    }
    if (roomGameState.level !== level) {
        throw new Error('Level is invalid');
    }
    const playerHand = roomGameState.hands[playerId];
    if (!playerHand || playerHand.length === 0) {
        throw new Error('Player can not have empty hand');
    }
    if (playerHand[0] !== card) {
        throw new Error('Only smallest card is allowed');
    }
    const updatedGameState = playCard(
        roomGameState,
        playerId
    );

    if (updatedGameState.lives <= 0) {
        updatedGameState.status = 'finished';
        updatedGameState.result = 'lost';
    } else if (isLevelComplete(updatedGameState)) {
        if (updatedGameState.level === MAX_LEVEL) {
            updatedGameState.status = 'finished';
            updatedGameState.result = 'won';
        } else {
            updatedGameState.level += 1;

            const dealtHands = dealLevel(
                updatedGameState.level,
                updatedGameState.players.length
            );
            updatedGameState.hands = {};

            for (let i=0; i<updatedGameState.players.length; i++) {
                const player = updatedGameState.players[i];
                updatedGameState.hands[player.playerId] = dealtHands[i];
            }
            updatedGameState.pile = [];
        }
    }
    updateRoom(updatedGameState);
    return updatedGameState;
}

export function leaveGame(
    roomId: string,
    playerId: string
): GameState {
    const roomGameState = getRoom(roomId);
    if (!roomGameState) {
        throw new Error('Room does not exist');
    }
    const currentPlayer = roomGameState.players.find(
        player => player.playerId === playerId
    );
    if (!currentPlayer) {
        throw new Error('Player does not exist');
    }
    currentPlayer.connected = false;

    if (roomGameState.status === 'waiting'
    ) {
        if (playerId === roomGameState.creatorId) {
            roomGameState.status = 'finished';
            roomGameState.result = 'abandoned';
        } else {
            roomGameState.players = roomGameState.players.filter(
                player => player.playerId !== playerId
            );
        }
    } else if (roomGameState.status === 'playing') {
        roomGameState.status = 'finished';
        roomGameState.result = 'abandoned';
    }
    updateRoom(roomGameState);
    return roomGameState;
}