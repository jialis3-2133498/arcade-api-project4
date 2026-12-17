import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { connectDB, initializeIndexes } from './db.js';
import auth from './routes/auth.js';
import gameRouter from './routes/games.js';
import roomRouter from './routes/rooms.js';
import { WebSocket, WebSocketServer } from 'ws';
import socketRouter from './websocket/server.js';

const app = new Hono();

app.get('/', (c) => {
	return c.text('Hello Hono!');
});

// Authentication and Socket Tickets
app.route('/api/auth', auth);
// Battleship API
app.route('/api/games', gameRouter);
// The Mind Room Management
app.route('/api/rooms', roomRouter);
// Real-time Communication
app.route('/ws', socketRouter);

// Initialize Database
await connectDB();
await initializeIndexes();

app.onError((error, c) => {
	console.error('Unexpected error:', error.name);
	return c.json({ error: 'Internal server error' }, 500);
});


// noServer means WebSocket Server will not create its own HTTP Listening Server
const wss = new WebSocketServer({
    noServer: true
});

const HEARTBEAT_INTERVAL_MS = 10_000;

const connectionSituation = new WeakMap<WebSocket, boolean>();

// Initailize the hearbeat monitor for each websocket connection
wss.on('connection', (ws) => {
    connectionSituation.set(ws, true);
    ws.on('pong', () => {
        connectionSituation.set(ws, true);
    });
});

const hearbeatTimer = setInterval(() => {
    for (const ws of wss.clients) {
        if (ws.readyState !== WebSocket.OPEN) {
            continue;
        }
        if (connectionSituation.get(ws) === false) {
            console.log('Terminating unresponsive WebSocket connection');
            ws.terminate();
            continue;
        }
        connectionSituation.set(ws, false);
        ws.ping();
    }
}, HEARTBEAT_INTERVAL_MS);

wss.on('close', () => {
    clearInterval(hearbeatTimer);
});

serve(
    {
        fetch: app.fetch, // Let Hono handles HTTP Request
        port: Number(process.env.PORT || 3000),
        hostname: '0.0.0.0',
        websocket: {
            server: wss
        }
    },
    (info) => {
        console.log(`Server is running on port ${info.port}`);
    }
);
