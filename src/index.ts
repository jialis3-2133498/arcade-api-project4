import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { connectDB, initializeIndexes } from './db.js';
import auth from './routes/auth.js';
import gameRouter from './routes/games.js';
import roomRouter from './routes/rooms.js';
import { WebSocketServer } from 'ws';
import socketRouter from './websocket/server.js';

const app = new Hono();

app.get('/', (c) => {
	return c.text('Hello Hono!');
});
app.route('/api/auth', auth);
app.route('/api/games', gameRouter);
app.route('/api/rooms', roomRouter);
app.route('/ws', socketRouter);

await connectDB();
await initializeIndexes();

app.onError((error, c) => {
	console.error('Unexpected error:', error.name);
	return c.json({ error: 'Internal server error' }, 500);
});

const wss = new WebSocketServer({
    noServer: true
});

serve(
    {
        fetch: app.fetch,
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
