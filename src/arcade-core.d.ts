declare module "@jialisheng/arcade-core" {
    import type { Board } from "./types.js";

    export function createRandomBoard(
        random?: () => number
    ): Board;

    export function isValidShot(
        board: Board,
        x: number,
        y: number
    ): boolean;

    export function updateBoard(
        board: Board,
        x: number,
        y: number
    ): Board;

    export function isGameComplete(
        board: Board
    ): boolean;
}