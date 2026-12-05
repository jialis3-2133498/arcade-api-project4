# Arcade API

## Project Overview

This project is the backend REST API for CS5610 Project 3 (Fall 2026). It supports user authentication, session management, and multiplayer Battleship gameplay. The server manages game state, validates player actions, and stores persistent data in MongoDB.

## Technology Stack

- Node.js
- TypeScript
- Hono
- MongoDB Atlas
- bcrypt
- @jialisheng/arcade-core (v0.2.0)

## Getting Started

### Installation

```bash
npm install
```

### Environment Variables

Create a `.env` file based on `.env.example`:

```env
MONGODB_URI=your_mongodb_connection_string
```

The `.env` file should not be committed to version control.

### Run Locally

```bash
npm run dev
```

The API runs locally at `http://localhost:3000`.

### Build

```bash
npm run build
```

### Start

```bash
npm start
```

The MongoDB connection string must be available as an environment variable when starting the compiled application.

## Authentication

The API uses session-based authentication. User passwords are hashed using bcrypt before being stored in MongoDB.

After a successful login, the API returns a session ID. Authenticated requests must include the session ID in a cookie named `sid`.

Sessions expire after seven days. Logging out invalidates the corresponding session in the database.

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | Register a new user |
| POST | `/api/auth/login` | Authenticate a user and create a session |
| POST | `/api/auth/logout` | Invalidate the current session |
| GET | `/api/auth/me` | Retrieve the authenticated user's information |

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

## Game Rules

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

## Server-Authoritative Game State

The server is responsible for validating shots, updating boards, determining hits and misses, detecting sunk ships, switching turns, and determining the winner.

Clients cannot directly modify game state or specify the results of their shots.

The API uses shared game logic from `@jialisheng/arcade-core`.

## Security

- Passwords are hashed using bcrypt.
- Email addresses are normalized and protected by a unique database index.
- Session expiration is checked when processing authenticated requests.
- Game actions require authentication and appropriate player authorization.
- Request bodies and game IDs are validated before use.
- Unfired opponent ship locations are excluded from game responses.
- Sensitive database credentials are stored in environment variables.

## Concurrency Control

Each game document contains a version field.

MongoDB atomic updates use the current game version and relevant game conditions as part of the update filter. Each successful game update increments the version.

If another request has already modified the game state, a conflicting update is rejected with HTTP 409.

## HTTP Status Codes

| Status Code | Meaning |
|---|---|
| 200 | Successful request |
| 201 | Successful creation or game action |
| 400 | Invalid request |
| 401 | Authentication required or invalid session |
| 403 | Forbidden action |
| 404 | Game not found |
| 409 | Conflict with the current resource state |
| 500 | Internal server error |

## Testing

The API was manually tested using curl and MongoDB Atlas.

Testing covered:

- User registration and authentication
- Session creation and invalidation
- Game creation and joining
- Game list filtering
- Invalid request bodies and coordinates
- Turn validation
- Hit and miss detection
- Duplicate shot prevention
- Sinking all five types of ships
- Winner detection
- Completed game access
- Opponent board privacy
- Concurrent join and shot requests

A complete multiplayer game was successfully tested through HTTP requests without directly modifying game state in the database.

## Related Repository

- Arcade Core: https://github.com/jialis3-2133498/cs5610-project2-arcade-core

## Course Information

CS5610 — Web Development

Fall 2026

Project 3 — Battleship
