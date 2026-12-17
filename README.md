# Arcade API

## Project Overview

This project is the backend API for CS5610 Project 4 — Live Game Night (Fall 2026). It extends the Project 3 backend by introducing real-time multiplayer gameplay for The Mind using WebSockets.

The server supports user authentication, session management, multiplayer Battleship, and multiplayer The Mind. It manages authoritative game state, validates player actions, broadcasts real-time updates, protects hidden information, and stores persistent data in MongoDB.

The technical challenge selected for this project is TypeScript. The backend, frontend, and shared game logic package use TypeScript to maintain consistent data structures and communication protocols.

## Technology Stack

- Node.js
- TypeScript
- Hono
- WebSocket (ws)
- MongoDB Atlas
- bcrypt
- tsx
- @jialisheng/arcade-core (v0.3.0)

## Getting Started

### Installation

```bash
npm install
```

### Environment Variables

Create a `.env` file based on `.env.example`:

```env
MONGODB_URI=your_mongodb_connection_string
SOCKET_TICKET_SECRET=your_socket_ticket_secret
PORT=3000
```

A random secret for signing WebSocket authentication tickets can be generated using:

```bash
openssl rand -hex 32
```

The `.env` file should not be committed to version control.

### Run Locally

```bash
npm run dev
```

By default, the API runs locally at `http://localhost:3000`.

The WebSocket endpoint is available at `ws://localhost:3000/ws`.

### Build

```bash
npm run build
```

The compiled JavaScript files are generated in the `dist/` directory.

### Start

```bash
npm start
```

The required environment variables must be available when starting the compiled application.

### Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the development server with automatic reloading |
| `npm run build` | Compile the backend TypeScript source code |
| `npm start` | Run the compiled application |
| `npm run typecheck` | Type-check backend source code and test files |
| `npm test` | Run backend unit tests using tsx and the Node.js test runner |

## System Architecture

The application consists of three repositories:

- Arcade Core: Shared game logic, data structures, and WebSocket message types.
- Arcade Frontend: SvelteKit frontend responsible for rendering game state and handling user interactions.
- Arcade API: Hono backend responsible for authentication, game management, WebSocket communication, and database persistence.

HTTP requests from the frontend are handled through the SvelteKit server. For real-time gameplay, the browser establishes a direct WebSocket connection to the API after obtaining a signed authentication ticket through the SvelteKit server.

The backend is the authoritative source of game state. Clients submit requests and render the state returned by the server rather than independently determining game outcomes.

## Authentication

The API uses session-based authentication. User passwords are hashed using bcrypt before being stored in MongoDB.

After a successful login, the API returns a session ID. Authenticated HTTP requests must include the session ID in a cookie named `sid`.

Sessions expire after seven days. Logging out invalidates the corresponding session in the database.

WebSocket connections use signed, short-lived authentication tickets rather than transmitting the session ID directly over WebSocket messages.

## REST API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | Register a new user |
| POST | `/api/auth/login` | Authenticate a user and create a session |
| POST | `/api/auth/logout` | Invalidate the current session |
| GET | `/api/auth/me` | Retrieve the authenticated user's information |
| POST | `/api/auth/socket-ticket` | Generate a signed WebSocket authentication ticket |

#### Sign Up

`POST /api/auth/signup`

Request body:

```json
{
  "email": "player@example.com",
  "password": "ExamplePass123"
}
```

Returns HTTP 201 on successful registration.

#### Log In

`POST /api/auth/login`

Request body:

```json
{
  "email": "player@example.com",
  "password": "ExamplePass123"
}
```

Returns a session ID on successful authentication.

#### Log Out

`POST /api/auth/logout`

Requires a valid session cookie.

#### Current User

`GET /api/auth/me`

Returns the authenticated user's ID and email address.

#### WebSocket Authentication Ticket

`POST /api/auth/socket-ticket`

Requires a valid session cookie.

The API generates a signed ticket containing the authenticated player's identity and an expiration timestamp.

Response:

```json
{
  "ticket": "signed_socket_ticket"
}
```

The ticket is signed using HMAC-SHA256 and expires after 35 seconds. It must be sent as the first message after establishing a WebSocket connection.

### Battleship Games

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/games` | List waiting games and active games involving the current user |
| POST | `/api/games` | Create a new Battleship game |
| GET | `/api/games/:id` | Retrieve a game and its visible board information |
| POST | `/api/games/:id/players` | Join a waiting game |
| POST | `/api/games/:id/shots` | Fire a shot at the opponent's board |

#### Create a Game

`POST /api/games`

Requires authentication. The server generates two random boards and creates a game with a waiting status.

#### List Games

`GET /api/games`

Requires authentication. Returns waiting games and active games involving the authenticated user. Completed games and board contents are excluded.

Game IDs are represented by the `_id` field in the game list response.

#### Retrieve a Game

`GET /api/games/:id`

Returns game information, including:

- Player IDs
- Visible boards
- Current turn
- Game status
- Winner ID
- Sunk ship names for both players
- Creation and update timestamps
- Game version

Players can view their own complete board, but unfired opponent ship locations are hidden.

Completed games can be viewed without authentication.

#### Join a Game

`POST /api/games/:id/players`

Requires authentication. A user can join an available waiting game created by another player. Once the second player joins, the game becomes active and Player 1 takes the first turn.

#### Fire a Shot

`POST /api/games/:id/shots`

Requires authentication and an active game.

Request body:

```json
{
  "x": 3,
  "y": 5
}
```

Both coordinates must be integers between 0 and 9.

The server validates the player's turn and whether the target cell has already been fired at.

A successful response includes the shot coordinates, hit result, sunk ship name, game status, winner ID, next turn, and updated game version.

### The Mind Rooms

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/rooms` | List available rooms and unfinished rooms involving the current user |
| POST | `/api/rooms` | Create a new The Mind room |
| GET | `/api/rooms/:id` | Retrieve the room's client-visible game state |
| POST | `/api/rooms/:id/players` | Join a room or retrieve an existing membership |
| GET | `/api/rooms/:id/history` | Retrieve a completed game record from MongoDB |

All room endpoints require authentication.

#### Create a Room

`POST /api/rooms`

Creates a waiting room with a unique room ID. The authenticated user becomes the room creator and its first member.

Response:

```json
{
  "roomId": "generated-room-id"
}
```

#### List Rooms

`GET /api/rooms`

Returns available waiting rooms and unfinished rooms involving the authenticated player.

#### Retrieve a Room

`GET /api/rooms/:id`

Returns a client-specific representation of the room state. Private hands belonging to other players are excluded.

#### Join a Room

`POST /api/rooms/:id/players`

Adds the authenticated player to a waiting room.

New players cannot join a full room, a game already in progress, or a finished game. Conflicting join requests return HTTP 409.

An existing member can rejoin an unfinished game without creating a duplicate membership.

HTTP room membership and WebSocket room subscription are separate operations. Joining a room through HTTP does not automatically establish a real-time connection.

#### Retrieve a Completed Game

`GET /api/rooms/:id/history`

Requires authentication and game membership. This endpoint retrieves a completed The Mind game record from MongoDB using its room ID rather than its MongoDB document ID.

The response contains the completed game record, including the players, final level, remaining lives, game result, and completion timestamp.

| Status Code | Description |
|---|---|
| 200 | Completed game retrieved successfully |
| 401 | Invalid or missing session |
| 403 | The authenticated user is not a participant |
| 404 | Completed game record does not exist |

Unlike `GET /api/rooms/:id`, which retrieves the in-memory room state, this endpoint retrieves persistent data that remains available after a server restart.

## WebSocket Service

### Connection and Authentication

The WebSocket endpoint is `/ws`.

The connection process is as follows:

1. The authenticated browser requests a WebSocket ticket through the SvelteKit server.
2. The SvelteKit server requests a signed ticket from the API.
3. The browser establishes a direct WebSocket connection to the API.
4. The browser sends an `authenticate` message containing the ticket.
5. The API verifies the ticket signature and expiration timestamp.
6. The server returns an `authenticated` message.
7. The client sends a `join_room` message to subscribe to a room.

The server closes unauthenticated connections that fail to authenticate within 10 seconds.

Invalid tickets and unauthorized room subscriptions are rejected.

### Client Message Protocol

All WebSocket messages are JSON objects identified by a `type` field.

The message types are defined in the shared Arcade Core package as a TypeScript discriminated union.

| Message Type | Required Fields | Description |
|---|---|---|
| `authenticate` | `ticket` | Authenticate the WebSocket connection |
| `join_room` | `roomId` | Subscribe to an existing room membership |
| `start_game` | `roomId` | Start the game |
| `play_card` | `roomId`, `level`, `card` | Request to play a card |
| `leave_room` | `roomId` | Explicitly leave a room |

#### Authenticate

```json
{
  "type": "authenticate",
  "ticket": "signed_socket_ticket"
}
```

#### Join Room

```json
{
  "type": "join_room",
  "roomId": "example-room-id"
}
```

#### Start Game

```json
{
  "type": "start_game",
  "roomId": "example-room-id"
}
```

Only the room creator can start the game. The room must contain between two and four players, and all players must be connected.

#### Play Card

```json
{
  "type": "play_card",
  "roomId": "example-room-id",
  "level": 1,
  "card": 25
}
```

The server verifies the player's identity, room membership, current game status, current level, and whether the requested card is the smallest card in the player's current hand.

The server determines the outcome of the card play.

#### Leave Room

```json
{
  "type": "leave_room",
  "roomId": "example-room-id"
}
```

Explicitly leaving an active game ends the game with an `abandoned` result.

### Server Message Protocol

| Message Type | Fields | Description |
|---|---|---|
| `authenticated` | `playerId` | Confirms successful authentication |
| `room_state` | `state` | Sends the current client-specific game state |
| `error` | `code`, `message` | Reports a rejected operation |

#### Authentication Confirmation

```json
{
  "type": "authenticated",
  "playerId": "example-player-id"
}
```

#### Room State

```json
{
  "type": "room_state",
  "state": {
    "roomId": "example-room-id",
    "creatorId": "player-1",
    "status": "playing",
    "result": null,
    "players": [
      {
        "playerId": "player-1",
        "username": "alice",
        "connected": true,
        "cardCount": 1
      },
      {
        "playerId": "player-2",
        "username": "bob",
        "connected": true,
        "cardCount": 1
      }
    ],
    "level": 1,
    "lives": 2,
    "pile": [],
    "hand": [25]
  }
}
```

Each player receives an individualized state containing their own hand and the card counts of other players.

#### Error Message

```json
{
  "type": "error",
  "code": "PLAY_CARD_FAILED",
  "message": "Level is invalid"
}
```

Invalid gameplay requests are rejected without applying the requested state change.

### State Broadcasting

The server broadcasts updated room states after relevant events, including:

- Players connecting or disconnecting
- Starting a game
- Playing a card
- Advancing to a new level
- Winning or losing a game
- Leaving a game
- Reconnecting to a game
- Reconnection timeout

Each room maintains its own set of WebSocket connections. Messages are sent only to the relevant room.

## Game Rules

### Battleship

Each player has a 10 × 10 board containing five ships.

| Ship | Length |
|---|---:|
| Carrier | 5 |
| Battleship | 4 |
| Cruiser | 3 |
| Submarine | 3 |
| Destroyer | 2 |

Players alternate turns after each valid shot. A ship is sunk when all of its occupied cells have been hit.

A player wins when all five of the opponent's ships have been sunk.

The game progresses through three states:

- `waiting`: Waiting for a second player.
- `active`: Two players are participating in the game.
- `completed`: One player has won.

### The Mind

The Mind is a cooperative card game for two to four players.

This implementation uses the following rules:

- The game consists of five levels.
- Cards are randomly selected from integers between 1 and 100 without duplication within a level.
- Each player receives a number of cards equal to the current level.
- The team starts with a number of lives equal to the number of players.
- Players can only see their own cards and the number of cards held by other players.
- There is no fixed turn order. Any player can play their smallest card at any time while all players are connected.
- Cards must be played in ascending order across the entire team.
- Playing a card while another player holds a lower card costs the team one life.
- Cards lower than the played card are discarded from all hands.
- A level is completed when all player hands are empty and the team still has at least one life.
- The server automatically advances to the next level and deals new cards.
- The team wins after completing Level 5.
- The team loses when its remaining lives reach zero.
- Players cannot communicate through an in-game chat.

The game uses three statuses:

| Status | Description |
|---|---|
| `waiting` | Waiting for players and the creator to start the game |
| `playing` | The game is in progress |
| `finished` | The game has ended |

A finished game has one of the following results:

| Result | Description |
|---|---|
| `won` | The team completed all five levels |
| `lost` | The team ran out of lives |
| `abandoned` | A player explicitly left or failed to reconnect within the grace period |

## Server-Authoritative Game State

The backend is responsible for validating player actions, updating game state, enforcing game rules, and determining game outcomes.

Clients cannot directly modify game state, assign themselves cards, change the number of lives, or specify the result of a game.

The API imports shared game logic from `@jialisheng/arcade-core`.

The Mind uses three different representations of game state:

| Data Structure | Purpose |
|---|---|
| `GameState` | Complete authoritative game state maintained by the server |
| `ClientGameState` | Filtered game state sent to an individual player |
| `TheMindGame` | Persistent record of a finished game stored in MongoDB |

Active The Mind rooms are maintained in memory using a Map indexed by room ID.

Completed games are saved to MongoDB. Active rooms are not restored after a server restart.

## Hidden Information Protection

The server never sends the complete The Mind game state directly to a client.

The `toClientGameState()` function constructs a player-specific representation of the game state.

Each player receives:

- Their own hand
- Other players' card counts
- Player connection statuses
- The public card pile
- Current level and remaining lives
- Game status and result

Other players' private card values are excluded from HTTP responses and WebSocket broadcasts.

Battleship similarly protects unfired opponent ship locations.

## Concurrency Control

### Battleship

Each Battleship game document contains a version field.

MongoDB atomic updates use the current game version and relevant game conditions as part of the update filter. Each successful game update increments the version.

If another request has already modified the game state, a conflicting update is rejected with HTTP 409.

### The Mind

The Mind processes gameplay actions synchronously within a single Node.js server process.

State retrieval, action validation, game logic, and state updates are performed without asynchronous operations interrupting the state transition.

When multiple players attempt to play cards at nearly the same time, the server processes their messages sequentially according to their arrival order.

Each card-playing request contains the current level and the requested card. The server validates these values against the latest authoritative game state before applying the action.

This prevents duplicate card plays, stale requests from previous levels, and actions based on cards that have already been discarded.

This concurrency strategy assumes that a single server process owns the active room state. Multiple backend instances would require additional coordination.

## Connection Management and Reconnection

### Player Presence

The server maintains a connection registry for each room.

A player is marked as connected after successfully authenticating and subscribing to the room.

When a connection closes, the server updates the player's connection status and broadcasts the updated state to the remaining players.

### Ping/Pong Heartbeat

The WebSocket server uses a protocol-level Ping/Pong heartbeat to detect unresponsive connections.

Every 10 seconds, the server checks its open WebSocket connections and sends a Ping frame. Connection health is tracked using a WeakMap. Receiving a Pong frame marks the connection as responsive.

If a connection fails to respond before the next heartbeat check, the server terminates it. This triggers the existing connection cleanup and, for players in active games, the 60-second reconnection mechanism.

Under normal conditions, an unresponsive connection can be detected within approximately 10–20 seconds.

Browsers automatically respond to WebSocket Ping frames, so no additional frontend message handlers or shared message types are required.

### Duplicate Connections

Each WebSocket connection has a unique connection identifier represented by a JavaScript Symbol.

When the same player establishes a new connection to the same room, the server replaces the previous connection.

The connection identifier prevents the previous connection's close event from accidentally removing the replacement connection or marking the player as disconnected.

### Temporary Disconnection

If a player disconnects during an active game:

1. The server marks the player as disconnected.
2. The updated presence information is broadcast to the remaining players.
3. Gameplay is temporarily blocked.
4. A 60-second reconnection timer begins.

The room's existing game state is preserved during this grace period.

### Successful Reconnection

A returning player must obtain a valid WebSocket authentication ticket and subscribe to the same room.

The server recognizes the existing player identity, cancels the reconnection timer, restores the connection status, and sends the current client-specific game state.

The player's remaining hand, current level, remaining lives, and public pile are preserved.

Gameplay resumes when all players are connected again.

### Reconnection Timeout

If a disconnected player does not return within 60 seconds, the server ends the game with an `abandoned` result.

The final game state is broadcast to the remaining connected players and saved to MongoDB.

## Database Persistence

The backend uses MongoDB Atlas for persistent storage.

The `arcade_project4` database stores user accounts, sessions, Battleship game data, and completed The Mind games.

The `theMindGames` collection stores completed The Mind game records.

Each completed game record contains:

- MongoDB document ID
- Room ID
- Creator ID
- Player IDs and usernames
- Final game status
- Game result
- Final level
- Remaining lives
- Completion timestamp

Private hands, the public card pile, and temporary player connection statuses are not persisted in completed The Mind game records.

A unique index on the room ID and an upsert operation prevent multiple records from being created for the same completed game.

Completed The Mind games can be retrieved through `GET /api/rooms/:id/history`. Access is restricted to authenticated users who participated in the game.

This endpoint queries MongoDB directly and does not depend on the in-memory room state.

## TypeScript Technical Challenge

The backend uses TypeScript with strict mode enabled.

Shared game state types and WebSocket message types are imported from the published Arcade Core package instead of being independently redefined.

The WebSocket protocol uses discriminated unions for `ClientMessage` and `ServerMessage`.

Incoming WebSocket messages are treated as unknown data and validated at runtime before their fields are accessed.

Production source code and test files use separate TypeScript configurations:

- `tsconfig.json`: Backend source compilation.
- `tsconfig.test.json`: Type checking for source code and tests.
- `tests/tsconfig.json`: TypeScript project recognition for test files in the editor.

Both the backend source code and test files are checked using:

```bash
npm run typecheck
```

## Security

- Passwords are hashed using bcrypt.
- Email addresses are normalized and protected by a unique database index.
- Session expiration is checked when processing authenticated HTTP requests.
- WebSocket authentication tickets are signed and short-lived.
- Incoming WebSocket messages are validated before processing.
- Game actions require appropriate player authorization and room membership.
- Hidden game information is excluded from client responses.
- Duplicate and stale gameplay requests are rejected.
- Sensitive credentials and signing secrets are stored in environment variables.

## HTTP Status Codes

| Status Code | Meaning |
|---|---|
| 200 | Successful request |
| 201 | Successful creation or game action |
| 400 | Invalid request |
| 401 | Authentication required or invalid session |
| 403 | Forbidden action |
| 404 | Resource not found |
| 409 | Conflict with the current resource state |
| 500 | Internal server error |

## Testing

### Unit Testing

Backend unit tests are written in TypeScript using the Node.js test runner and executed with tsx.

```bash
npm test
```

All 12 backend unit tests passed.

Unit tests cover:

- Room creation and isolation
- Room retrieval
- Player membership
- Duplicate membership prevention
- Room capacity validation
- Joining restrictions after a game starts
- Existing player reconnection membership
- Room state updates
- Private hand protection

### Functional Testing

The backend was tested locally using curl, Node.js WebSocket test scripts, and MongoDB Atlas.

Functional testing covered:

- HTTP authentication and session validation
- Valid and invalid WebSocket authentication tickets
- Unauthenticated WebSocket message rejection
- Multiplayer room creation and subscription
- Player presence and state broadcasting
- Three-player gameplay through all five levels
- Unique card distribution
- Correct and incorrect card plays
- Life deduction and discarded card handling
- Winning and losing conditions
- Concurrent card-playing requests
- Duplicate and stale request rejection
- Private hand protection
- Unauthorized room subscription rejection
- Room isolation
- Duplicate connection replacement
- Explicit player departure
- Temporary disconnection and successful reconnection
- Game state preservation during reconnection
- Gameplay resumption
- The 60-second reconnection timeout
- Completed game persistence
- Completed game retrieval from MongoDB by room ID
- WebSocket Ping/Pong heartbeat
- Automatic termination of unresponsive WebSocket connections

A complete three-player game was successfully tested through all five levels, including 45 valid card plays.

Four completed game records were verified in MongoDB, covering winning, losing, explicit departure, and reconnection timeout scenarios.

AI-assisted temporary testing scripts were used for local functional verification. These scripts were executed against the running backend, and the results were reviewed manually.

The completed game history endpoint was successfully tested using an authenticated participant's session and returned HTTP 200 with the corresponding MongoDB record.

The heartbeat mechanism was verified using a temporary Node.js WebSocket client configured not to respond to Ping frames. The server successfully terminated the unresponsive connection after approximately 12.9 seconds.

### Validation Commands

```bash
npm run typecheck
npm run build
npm test
```

All three validation commands passed.

## Related Repositories

- Arcade Core: https://github.com/jialis3-2133498/arcade-core-project4
- Arcade Frontend: https://github.com/jialis3-2133498/arcade-project4
- Arcade API: https://github.com/jialis3-2133498/arcade-api-project4

## Course Information

CS5610 — Web Development

Fall 2026

Project 4 — Live Game Night

Selected Game: The Mind

Technical Challenge: TypeScript