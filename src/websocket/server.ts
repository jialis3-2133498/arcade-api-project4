import { upgradeWebSocket } from '@hono/node-server';
import { Hono } from 'hono';
import type { WSContext } from 'hono/ws';
import {
    getRoom,
    updateRoom,
    toClientGameState
} from '../services/roomLobby.js';

import type {
    ServerMessage,
    GameState
} from '@jialisheng/arcade-core';

import { verifySocketTicket } from '../utils/socketTicket.js';
import { startGame, playGameCard, leaveGame } from '../services/theMindGamePlay.js';
import { saveCompletedGame } from '../services/theMindGameHistory.js';

const socketRouter = new Hono();

type RoomConnection = {
    connectionId: symbol;
    ws: WSContext;
};

// roomConnections(WebSocket Connections) - Nested Map
// Key is roomId
// Value is an inner Map
// In the inner Map, kep is the playerId, value is RoomConnection
const roomConnections = new Map<string, Map<string, RoomConnection>>();
const RECONNECTION_TIMEOUT_MS = 60_000;

// reconnectionTimers - Nested Map
// Key is roomId
// Inner Map Key is playerID
// Inner Map Value is a timer handle
const reconnectionTimers = new Map<
    string, Map<string, ReturnType<typeof setTimeout>>
>();

// Closure ensures each player has their own connection
// WebSocket is an event-driven programming
socketRouter.get('/', upgradeWebSocket(() => {
    let playerId: string | null = null;
    let roomId: string | null = null;
    let authTimer: ReturnType<typeof setTimeout> | undefined;
    
    // Symbol() will create a unique value
    // It helps us to distinguish each player's connections
    const connectionId = Symbol();
    
    return {
        // Create the connection and start the timer for the authentication
        onOpen(event, ws) {
            // Client has 10 seconds to finish the authentication
            authTimer = setTimeout(() => {
                if (playerId === null) {
                    ws.close(1008, 'Authentication timeout');
                    return;
                }
            }, 10_000);
        },

        // Receive the message from the client
        onMessage(event, ws) {
            // Message Format Validation
            let message: unknown;
            try {
                if (typeof event.data !== 'string') {
                    ws.close(1008, 'Invalid message format');
                    return;
                }
                message = JSON.parse(event.data);
            } catch {
                ws.close(1008, 'Invalid JSON');
                return;
            }
            // Message Structure Validation
            if (
                typeof message !== 'object' ||
                message === null ||
                !('type' in message) ||
                typeof message.type !== 'string'
            ) {
                ws.close(1008, 'Invalid Message');
                return;
            }
            // Authentication validation - Who are you?
            if (playerId === null) {
                if (
                    message.type !== 'authenticate' ||
                    !('ticket' in message) ||
                    typeof message.ticket !== 'string'
                ) {
                    ws.close(1008, 'Authentication required');
                    return;
                }
               const verifiedPlayerId =  verifySocketTicket(message.ticket);
               if (verifiedPlayerId === null) {
                    ws.close(1008, 'Invalid or expired ticket');
                    return;
               }

               // This ensures that the player dose not need to send ticket
               // to the server once the player is verified
               playerId = verifiedPlayerId;
               clearTimeout(authTimer);
               const response: ServerMessage = {
                    type: 'authenticated',
                    playerId: playerId
                }
                ws.send(JSON.stringify(response));
                return;
            }
            if (message.type === 'join_room') {
                // Authorization Validation - In the right room?
                if (!('roomId' in message) ||
                    typeof message.roomId !== 'string'
                ) {
                    ws.close(1008, 'Invalid roomId');
                    return;
                } 

                const room = getRoom(message.roomId);
                if (room === undefined) {
                    ws.close(1008, 'Invalid room');
                    return;
                }
                const currentPlayer = room.players.find(
                    player => player.playerId === playerId);

                if (currentPlayer === undefined) {
                    ws.close(1008, 'Invalid player');
                    return;
                }
                if (room.status === 'finished') {
                    ws.close(1008, 'Invalid room status');
                    return;
                }
                if (roomId !== null && roomId !== message.roomId) {
                    ws.close(1008, 'Already connected to another room');
                    return;
                }
                if (roomId !== null &&
                    !isCurrentConnection(message.roomId, playerId, connectionId)
                ) {
                    ws.close(1008, 'Connection Invalid');
                    return;
                }
                registerConnection(room.roomId, playerId, connectionId, ws);
                roomId = message.roomId;

                cancelReconnectionTimer(roomId, playerId);

                currentPlayer.connected = true;
                updateRoom(room);
                broadcastRoomState(room.roomId);
                return;
            }
            if (message.type === 'start_game') {
                if (!('roomId' in message) ||
                    typeof message.roomId !== 'string'
                ) {
                    ws.close(1008, 'Invalid roomId');
                    return;
                } 
                if (roomId !== message.roomId ||
                    !isCurrentConnection(message.roomId, playerId, connectionId)) {
                    ws.close(1008, 'Not Connected');
                    return;
                }
                try{
                    startGame(message.roomId, playerId);
                    broadcastRoomState(message.roomId);
                } catch (error) {
                    const response: ServerMessage = {
                        type: 'error',
                        code: 'START_GAME_FAILED',
                        message: error instanceof Error
                            ? error.message
                            : 'Failed to start game'
                    };
                    ws.send(JSON.stringify(response));
                }
                return;
            }

            if (message.type === 'play_card') {
                if (!('roomId' in message) ||
                    typeof message.roomId !== 'string'
                ) {
                    ws.close(1008, 'Invalid roomId');
                    return;
                } 
                if (roomId !== message.roomId ||
                    !isCurrentConnection(message.roomId, playerId, connectionId)) {
                    ws.close(1008, 'Not Connected');
                    return;
                }
                // Payload validation
                if (
                    !('level' in message) ||
                    typeof message.level !== 'number' ||
                    !Number.isInteger(message.level) 
                ) {
                    ws.close(1008, 'Invalid level');
                    return;
                }
                if (
                    !('card' in message) ||
                    typeof message.card !== 'number' ||
                    !Number.isInteger(message.card) 
                ) {
                    ws.close(1008, 'Invalid card');
                    return;
                }
                try {
                    const updatedGameState = playGameCard(
                        message.roomId,
                        playerId,
                        message.level,
                        message.card
                    );

                    if (updatedGameState.status === 'finished') {
                        clearRoomReconnectionTimers(message.roomId);
                    }

                    saveFinishedGamesToDataBase(updatedGameState);
                    broadcastRoomState(message.roomId);
                } catch (error) {
                    const response: ServerMessage = {
                        type: 'error',
                        code: 'PLAY_CARD_FAILED',
                        message: error instanceof Error 
                            ? error.message
                            : 'Failed to play card'
                    };
                    ws.send(JSON.stringify(response));
                }
                return;
            }
            // It only cancels the registration between the current socket 
            // and the target room, but it did not close the connection.
            // The client still can send the message, but the server will not
            // allow the palyer to do anything once they left.
            if (message.type === 'leave_room') {
                if (!('roomId' in message) ||
                    typeof message.roomId !== 'string'
                ) {
                    ws.close(1008, 'Invalid roomId');
                    return;
                }
                if (roomId !== message.roomId ||
                    !isCurrentConnection(message.roomId, playerId, connectionId)) {
                    ws.close(1008, 'Not Connected');
                    return;
                }
                const room = getRoom(roomId);
                if (!room) {
                    ws.close(1008, 'Room does not exist');
                    return;
                }
                const wasPlaying = room.status === 'playing';
                try {
                    const updatedGameState = leaveGame(
                        message.roomId,
                        playerId
                    );
                    cleanRegisterConnection(message.roomId, playerId, connectionId);
                    cancelReconnectionTimer(message.roomId, playerId);
                    roomId = null;

                    if (updatedGameState.status === 'finished') {
                        clearRoomReconnectionTimers(message.roomId);
                    }

                    if (wasPlaying) {
                        saveFinishedGamesToDataBase(updatedGameState);
                    }
                    broadcastRoomState(message.roomId);
                } catch (error) {
                    const response: ServerMessage = {
                        type: 'error',
                        code: 'LEAVE_ROOM_FAILED',
                        message: error instanceof Error
                            ? error.message
                            : 'Failed to leave room'
                    };
                    ws.send(JSON.stringify(response));
                }  
                return;
            }
            const response: ServerMessage = {
            type: 'error',
            code: 'INVALID_MESSAGE_TYPE',
            message: 'Unsupported message type'
            };
            ws.send(JSON.stringify(response));
        },

        // Close the WebSocket connection
        // We close the connection, but did not delete players from 
        // the GameState's room membership or Hand.
        onClose(event, ws) {
            clearTimeout(authTimer);
            if (playerId === null || roomId === null) {
                return;
            }
            if (!isCurrentConnection(
                roomId,
                playerId,
                connectionId
            )) {
                return;
            }
            cleanRegisterConnection(roomId, playerId, connectionId);
            const roomGameState = getRoom(roomId);
            if (!roomGameState) {
                return;
            }
            
            const currentPlayer = roomGameState.players.find(player => player.playerId === playerId);
            
            if (!currentPlayer) {
                return;
            }
            currentPlayer.connected = false;
            
            updateRoom(roomGameState);
            if (roomGameState.status === 'playing') {
                startReconnectionTimer(roomId, playerId);
            }

            broadcastRoomState(roomId);
        },  

        onError(event, ws) {
            console.error('WebSocket connection error:', event);
        },
    };

    
}));

// Order matters: We create new Connection, and then close the old connection
function registerConnection(
    roomId: string,
    playerId: string,
    connectionId: symbol,
    ws: WSContext
): void {
    let room = roomConnections.get(roomId);

    if (!room) {
        room = new Map<string, RoomConnection>();
        roomConnections.set(roomId, room);
    }
    const previousConnection = room.get(playerId);
    room.set(playerId, {
        connectionId,
        ws
    });

    if (
        previousConnection &&
        previousConnection.connectionId !== connectionId
    ) {
        previousConnection.ws.close(1008, 'Connection replaced');
    }
}

function isCurrentConnection(
    roomId: string,
    playerId: string,
    connectionId: symbol
): boolean {
    const room = roomConnections.get(roomId);
    if (!room) {
        return false;
    }
    const connection = room.get(playerId);
    if (!connection) {
        return false;
    }
    return connection.connectionId === connectionId;
}

function cleanRegisterConnection(
    roomId: string,
    playerId: string,
    connectionId: symbol
): void {
    const room = roomConnections.get(roomId);
    if (!room) {
        return;
    }
    if (!isCurrentConnection(roomId, playerId, connectionId)) {
        return;
    }
    room.delete(playerId);

    if (room.size === 0) {
        roomConnections.delete(roomId);
    }
}

// It broadcast to other players about the game state, but different 
// to each player. For the player themself, they can see their hand, but
// for opponents, they can only see the card count.
function broadcastRoomState(roomId: string): void {
    const roomGameState = getRoom(roomId);
    const connectionsToThisRoom = roomConnections.get(roomId);
    if (!roomGameState || !connectionsToThisRoom) {
        return;
    }
    for (const [playerId, connection] of connectionsToThisRoom) {
        // readyState === 1 means the Connection is OPEN now
        if(connection.ws.readyState === 1) {
            const clientGameState = toClientGameState(roomGameState, playerId);
            const response: ServerMessage = {
                type: 'room_state',
                state: clientGameState
            }
            try{
                connection.ws.send(JSON.stringify(response));
            } catch (error) {
                console.error('Failed to broadcast room state:', error);
            }
        }
    }
}

// 
function saveFinishedGamesToDataBase(state: GameState): void {
    if (state.status === 'finished') {
        // We use void not await because the gamestate is already stored
        // In-Memory Map and we don't want the DB I/O slow down the real game
        // broadcasting.
        void saveCompletedGame(state).catch(error => {
            console.error('Failed to save completed game:', error);
        })
    }
}

function startReconnectionTimer(
    roomId: string,
    playerId: string
): void {
    cancelReconnectionTimer(roomId, playerId);

    let roomTimers = reconnectionTimers.get(roomId);
    
    if (!roomTimers) {
        roomTimers = new Map<string, ReturnType<typeof setTimeout>>();
        reconnectionTimers.set(roomId, roomTimers);
    }
    
    const timer = setTimeout(() => {
        cancelReconnectionTimer(roomId, playerId);
        
        const roomGameState = getRoom(roomId);
        
        if (!roomGameState) {
            return;
        }
        if (roomGameState.status !== 'playing') {
            return;
        }
        
        const disconnectedPlayer = roomGameState.players.find(player =>
            player.connected === false &&
            player.playerId === playerId
        );
        
        if (!disconnectedPlayer) {
            return;
        }
        const updatedGameState = leaveGame(roomId, playerId);
        clearRoomReconnectionTimers(roomId);
        saveFinishedGamesToDataBase(updatedGameState);
        broadcastRoomState(roomId);

    }, RECONNECTION_TIMEOUT_MS);

    roomTimers.set(playerId, timer);
}

// Cancels the player themself's timer once they reconnect to the game
function cancelReconnectionTimer(
    roomId: string,
    playerId: string
): void {
    const roomTimers = reconnectionTimers.get(roomId);
    if (!roomTimers) {
        return;
    }
    const playerTimer = roomTimers.get(playerId);
    if (!playerTimer) {
        return;
    }
    clearTimeout(playerTimer);
    roomTimers.delete(playerId);
    if (roomTimers.size === 0) {
        reconnectionTimers.delete(roomId);
    }
    
}

// Cancels the whole room's timer because the game is done
function clearRoomReconnectionTimers(
    roomId: string
): void {
    const roomTimers = reconnectionTimers.get(roomId);
    if (!roomTimers) {
        return;
    }
    for (const timer of roomTimers.values()) {
        clearTimeout(timer);
    }
    reconnectionTimers.delete(roomId);
     
}

export default socketRouter;