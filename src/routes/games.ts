import { Hono } from "hono";
import { ObjectId } from "mongodb";
import type { Game } from "../types.js";
import { games } from "../db.js";
import { getUserId } from "../middleware/auth.js";
import { createRandomBoard } from "@jialisheng/arcade-core";
import type { Filter } from "mongodb";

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
        return c.json({ error: "Games not found" }, 404);
    }
    const userId = await getUserId(c);
    const isPlayer1 = 
        userId !== null && game.player1Id.equals(userId);
    const isPlayer2 = 
        userId !== null && 
        game.player2Id !== null &&
        game.player2Id.equals(userId);
    return c.json({ error: "Not implemented" }, 501);
});

export default gameRouter;