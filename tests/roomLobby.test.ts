import test from 'node:test';
import assert from 'node:assert/strict';

import {
    createRoom,
    getRoom,
    listRooms,
    joinRoom,
    updateRoom,
    toClientGameState
} from '../src/services/roomLobby.js';
import type{ GameState } from '@jialisheng/arcade-core';

test('createRoom initializes a waiting room', () => {
    const room = createRoom('p1', 'Alice');

    assert.equal(room.creatorId, 'p1');
    assert.equal(room.status, 'waiting');
    assert.equal(room.result, null);
    assert.equal(room.level, 1);
    assert.equal(room.lives, 0);
    assert.deepEqual(room.hands, {});
    assert.deepEqual(room.pile, []);
    assert.deepEqual(room.players, [
        {
            playerId: 'p1',
            username: 'Alice',
            connected: false
        }
    ]);
});

test('createRoom satisfies room isolation', () => {
    const room1 = createRoom('p5', 'Jerry');
    const room2 = createRoom('p100', 'Bob');
    joinRoom(room1.roomId, 'p8', 'Frank');

    assert.notEqual(room1.roomId, room2.roomId);
    assert.notEqual(room1.players.length, room2.players.length);
    assert.equal(room1.players.length, 2);
    assert.equal(room2.players.length, 1);
});

test('getRoom retrieves an existing room', () => {
    const room = createRoom('p1', 'Alice');
    assert.deepEqual(getRoom(room.roomId), room);
});

test('getRoom retrieves undefined for an invalid ID', () => {
    assert.equal(getRoom('nonexist-room'), undefined);
});

test('joinRoom adds a new player', () => {
    const room = createRoom('p1', 'Alice');
    joinRoom(room.roomId, 'p2', 'Bob');
    assert.equal(room.players.length, 2);
    assert.equal(room.players[1].playerId, 'p2');
});

test('joinRoom - Duplicated membership', () => {
    const room = createRoom('p1', 'Alice');
    joinRoom(room.roomId, 'p1', 'Alice');
    assert.equal(room.players.length, 1);
});

test('joinRoom rejects a full room', () => {
    const room = createRoom('p1', 'Alice');
    joinRoom(room.roomId, 'p2', 'Frank');
    joinRoom(room.roomId, 'p3', 'Oven');
    joinRoom(room.roomId, 'p4', 'Ian');
    assert.throws(
        () => joinRoom(room.roomId, 'p5', 'Mulder'),
        /Room is full/
    );
});

test('joinRoom rejects a new player after game starts', () => {
    const room = createRoom('p1', 'Alice');
    joinRoom(room.roomId,'p2', 'Frank');
    room.status = 'playing';
    assert.throws(
        () => joinRoom(room.roomId, 'p3', 'Oven'),
        /The game already started/
    );
});

test('joinRoom allows an existing player to rejoin', () => {
    const room = createRoom('p1', 'Alice');
    joinRoom(room.roomId, 'p2', 'Bob');

    room.status = 'playing';
    room.level = 2;
    room.lives = 2;
    room.hands = {
        p1: [12, 35],
        p2: [24, 68]
    };
    const originalState = structuredClone(room);
    const rejoinedRoom = joinRoom(room.roomId, 'p2', 'Bob');
    assert.equal(rejoinedRoom.players.length, 2);
    assert.deepEqual(rejoinedRoom, originalState);
});

test('updateRoom replaces the existing state', () => {
    const room = createRoom('p1', 'Alice');
    const newState: GameState = {
        ...room,
        status: 'playing',
        lives: 2
    };
    updateRoom(newState);
    assert.deepEqual(getRoom(newState.roomId), newState);
});

test('updateRoom rejects non-existing room', () => {
    const room = createRoom('p1', 'Alice');
    const newRoom = { ...room };
    newRoom.roomId = 'xxxxx';
    assert.throws(
        () => updateRoom(newRoom),
        /Room does not exist/
    );
});

test('toClientGameState protects private player hands', () => {
    const room = createRoom('p1', 'Alice');
    joinRoom(room.roomId, 'p2', 'Bob');

    room.status = 'playing';
    room.level = 2;
    room.lives = 2;
    room.hands = {
        p1: [12, 35],
        p2: [24, 68]
    };
    const clientState = toClientGameState(room, 'p1');
    assert.deepEqual(clientState.hand, [12, 35]);
    assert.equal(clientState.players[0].cardCount, 2);
    assert.equal(clientState.players[1].cardCount, 2);
    assert.equal('hands' in clientState, false);
});