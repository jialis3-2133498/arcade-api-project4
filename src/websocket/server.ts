import { upgradeWebSocket } from '@hono/node-server';
import { Hono } from 'hono';
import type { WSContext } from 'hono/ws';
import {
    getRoom,
    updateRoom,
    toClientGameState
} from '../services/roomLobby.js';

import type {
    ClientMessage,
    ServerMessage
} from '@jialisheng/arcade-core';

import { verifySocketTicket } from '../utils/socketTicket.js';

const socketRouter = new Hono();

const roomConnections = new Map<string, Map<string, WSContext>>();

socketRouter.get('/', upgradeWebSocket(() => {
    let playerId: string | null = null;
    let roomId: string | null = null;
    let authTimer: ReturnType<typeof setTimeout> | undefined;
    
    return {
        onOpen(event, ws) {
            authTimer = setTimeout(() => {
                if (playerId === null) {
                    ws.close(1008, 'Authentication timeout');
                    return;
                }
            }, 10_000);
        },

        onMessage(event, ws) {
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
            // runtime validation
            if (
                typeof message !== 'object' ||
                message === null ||
                !('type' in message) ||
                typeof message.type !== 'string'
            ) {
                ws.close(1008, 'Invalid Message');
                return;
            }
            // authentication validation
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
                registerConnection(room.roomId, playerId, ws);
                roomId = message.roomId;
                currentPlayer.connected = true;
                updateRoom(room);
                return;
            }
        },

        onClose(event, ws) {
            clearTimeout(authTimer);
        }, 

        onError(event, ws) {

        },
    };

    
}));


function registerConnection(
    roomId: string,
    playerId: string,
    ws: WSContext
): void {
    let room = roomConnections.get(roomId);

    if (!room) {
        room = new Map<string, WSContext>();
        roomConnections.set(roomId, room);
    }
    room.set(playerId, ws);
}


export default socketRouter;