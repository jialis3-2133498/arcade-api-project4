import { Hono } from "hono";
import { ObjectId } from "mongodb";
import type { Game, Board, GameStatus } from "../types.js";
import { games } from "../db.js";
import { getUserId } from "../middleware/auth.js";
import {
    createRandomBoard,
    updateBoard,
    isValidShot,
    isGameComplete} from "@jialisheng/arcade-core";
import type { Filter } from "mongodb";
import { hideBoard, isShipSunk, getSunkShipNames } from "../utils/board.js";

const gameRouter = new Hono();

gameRouter.post("/", async (c) => {
    const userId = await getUserId(c);
    if (userId === null) {
        return c.json({ error: "Unauthorized" }, 401);
    }
    const player1Board = createRandomBoard();
    const player2Board = createRandomBoard();
    const now = new Date();
    const newGame: Game = {
        _id: new ObjectId(),
        player1Id: userId,
        player2Id: null,
        player1Board: player1Board,
        player2Board: player2Board,
        currentTurn: null,
        status: "waiting",
        winnerId: null,
        createdAt: now,
        updatedAt: now,
        version: 0
    };
    await games.insertOne(newGame);
    return c.json({
        "message": "Game created successfully",
        "gameId": newGame._id.toHexString(),
        "status": newGame.status
    }, 201);
});

gameRouter.get("/", async (c) => {
    const userId = await getUserId(c);
    if (userId === null) {
        return c.json({ error: "Unauthorized" }, 401);
    }
    const filter: Filter<Game> = {
        $or: [
            { status: "waiting" },
            { status: "active", player1Id: userId },
            { status: "active", player2Id: userId }
        ]
    };
    const selectedGames = await games.find(
        filter,
        {
            projection: {
                _id: 1,
                status: 1,
                player1Id: 1,
                player2Id: 1,
                currentTurn: 1,
                createdAt: 1,
                updatedAt: 1
            }
        }
    ).sort({ createdAt: -1 }).toArray();
    return c.json({
        games: selectedGames
    }, 200);
});

gameRouter.get("/:id", async (c) => {
    const gameId = c.req.param("id");
    if (!ObjectId.isValid(gameId)) {
        return c.json({ error: "Invalid game ID" }, 400);
    }
    const gameObjectId = new ObjectId(gameId);
    const game = await games.findOne({
        _id: gameObjectId
    });
    if (game === null) {
        return c.json({ error: "Game not found" }, 404);
    }
    const userId = await getUserId(c);
    const isPlayer1 = 
        userId !== null && game.player1Id.equals(userId);
    const isPlayer2 = 
        userId !== null && 
        game.player2Id !== null &&
        game.player2Id.equals(userId);

    if (userId === null && game.status !== "completed") {
        return c.json({ error: "Unauthorized" }, 401);
    }

    if (userId !== null && game.status === "active" && !isPlayer1 && !isPlayer2) {
        return c.json({ error: "Forbidden" }, 403);
    }

    let player1BoardOnScreen: Board;
    let player2BoardOnScreen: Board;

    if (isPlayer1) {
        player1BoardOnScreen = game.player1Board;
    } else {
        player1BoardOnScreen = hideBoard(game.player1Board);
    }

    if (isPlayer2) {
        player2BoardOnScreen = game.player2Board;
    } else {
        player2BoardOnScreen = hideBoard(game.player2Board);
    }
    const player1SunkShips = getSunkShipNames(game.player1Board);
    const player2SunkShips = getSunkShipNames(game.player2Board);

    return c.json({
        gameId: game._id.toHexString(),
        player1Id: game.player1Id,
        player2Id: game.player2Id,
        player1Board: player1BoardOnScreen,
        player2Board: player2BoardOnScreen,
        currentTurn: game.currentTurn,
        status: game.status,
        winnerId: game.winnerId,
        createdAt: game.createdAt,
        updatedAt: game.updatedAt,
        version: game.version,
        player1SunkShips,
        player2SunkShips
    }, 200);
});

gameRouter.post("/:id/players", async (c) => {
    const userId = await getUserId(c);
    if (userId === null) {
        return c.json({ error: "Unauthorized" }, 401);
    }

    const gameId = c.req.param("id");
    if (!ObjectId.isValid(gameId)) {
        return c.json({ error: "Invalid game ID" }, 400);
    }

    const gameObjectId = new ObjectId(gameId);
    const game = await games.findOne({
        _id: gameObjectId
    });
    if (game === null) {
        return c.json({ error: "Game not found" }, 404);
    }

    if (game.player1Id.equals(userId)) {
        return c.json({ error: "Cannot join your own game" }, 409);
    }
    if (game.status !== "waiting" || game.player2Id !== null) {
        return c.json({ error: "Game is not available to join" }, 409);
    }

    const filter: Filter<Game> = {
        _id: gameObjectId,
        status: "waiting",
        player2Id: null,
        version: game.version
    };

    const result = await games.updateOne(
        filter,
        {
            $set: {
                player2Id: userId,
                status: "active",
                currentTurn: game.player1Id,
                updatedAt: new Date()
            },
            $inc: {
                version: 1
            }
        }
    );
    if (result.matchedCount === 0) {
        return c.json({ error: "Game is no longer available" }, 409);
    }
    return c.json({
        "message": "Game joined successfully",
        "gameId": gameObjectId.toHexString(),
        "status": "active"
    }, 201);
});

gameRouter.post("/:id/shots", async (c) => {
    const userId = await getUserId(c);
    if (userId === null) {
        return c.json({ error: "Unauthorized" }, 401);
    }

    const gameId = c.req.param("id");
    if (!ObjectId.isValid(gameId)) {
        return c.json({ error: "Invalid game ID" }, 400);
    }
    const gameObjectId = new ObjectId(gameId);
    const game = await games.findOne({
        _id: gameObjectId
    });

    if (game === null) {
        return c.json({ error: "Game not found" }, 404);
    }
    const isPlayer1 = game.player1Id.equals(userId);
    const isPlayer2 = game.player2Id !== null && game.player2Id.equals(userId);
    if (!isPlayer1 && !isPlayer2) {
        return c.json({ error: "Forbidden" }, 403);
    }
    if (game.status !== "active" || game.player2Id === null) {
        return c.json({ error: "Game status is not active" }, 409);
    }
    if (game.currentTurn === null || !game.currentTurn.equals(userId)) {
        return c.json({ error: "Not Your Turn Yet" }, 409);
    }

    let body: unknown;
    try {
        body = await c.req.json();
    } catch {
        return c.json({ error: "Invalid JSON body" }, 400);
    }
    if (
        typeof body !== "object" ||
        body === null ||
        Array.isArray(body)
    ) {
        return c.json({ error: "Invalid request body" }, 400);
    }
    if (!("x" in body) || !("y" in body)) {
        return c.json( { error: "x and y are missing" }, 400);
    }
    const x = body.x;
    const y = body.y;

    if (typeof x !== "number" || typeof y !== "number") {
        return c.json( { error: "x and y must be numbers" }, 400);
    }

    if (!Number.isInteger(x) || !Number.isInteger(y)) {
        return c.json( { error: "x and y must be integers" }, 400);
    }
    if (x >= 10 || x < 0 || y >= 10 || y < 0) {
        return c.json({ error: "x and y must be in the range of 0 to 9" }, 400);
    }

    let opponentBoard: Board;
    if (isPlayer1) {
        opponentBoard = game.player2Board;
    } else {
        opponentBoard = game.player1Board;
    }
    if (!isValidShot(opponentBoard, x, y)) {
        return c.json( {error : "This cell has already been fired at"

        }, 409);
    }
    const updatedBoard = updateBoard(opponentBoard, x, y);
    const targetCell = updatedBoard[y][x];
    const isHit = targetCell.shipName !== null;
    let sunkShipName: string | null = null;
    if (targetCell.shipName !== null) {
        if (isShipSunk(updatedBoard, targetCell.shipName)) {
            sunkShipName = targetCell.shipName;
        }
    }

    const gameOver = isGameComplete(updatedBoard);
    let newStatus: GameStatus;
    let newWinnerId: ObjectId | null;
    let nextTurn: ObjectId | null;
    if (!gameOver) {
        newStatus = "active";
        newWinnerId = null;
        if (isPlayer1) {
            nextTurn = game.player2Id;
        } else {
            nextTurn = game.player1Id;
        }
        
    } else {
        newStatus = "completed";
        newWinnerId = userId;
        nextTurn = null;
    }

    let newPlayer1Board: Board = game.player1Board;
    let newPlayer2Board: Board = game.player2Board;
    if (isPlayer1) {
        newPlayer2Board = updatedBoard;
    } else {
        newPlayer1Board = updatedBoard;
    }

    const filter: Filter<Game> = {
        _id: gameObjectId,
        status: "active",
        currentTurn: userId,
        version: game.version
    };
    const result = await games.updateOne(
        filter,
        {
            $set: {
                player1Board: newPlayer1Board,
                player2Board: newPlayer2Board,
                status: newStatus,
                winnerId: newWinnerId,
                currentTurn: nextTurn,
                updatedAt: new Date()
            },
            $inc: {
                version: 1
            }
        }
    );
    if (result.matchedCount === 0) {
        return c.json({
            error: "Game state has changed"
        }, 409);
    }
    return c.json({
        "message": "Shot fired successfully",
        "gameId": gameObjectId.toHexString(),
        "x": x,
        "y": y,
        "hit": isHit,
        "sunkShipName": sunkShipName,
        "winnerId": newWinnerId,
        "currentTurn": nextTurn,
        "version": game.version + 1,
        "status": newStatus
    }, 201);
});

export default gameRouter;