import type { Board, Cell } from "../types.js";

export function hideBoard(board: Board): Board {
    const newBoard: Board = [];
    for (let y=0; y<board.length; y++) {
        const newRow: Cell[] = [];
        for (let x=0; x<board[y].length; x++) {
            const originalCell = board[y][x];
            const newCell: Cell = {
                shipName: originalCell.shipName,
                fired: originalCell.fired
            };
            if (originalCell.shipName !== null && !originalCell.fired) {
                newCell.shipName = null;
            }
            newRow.push(newCell);
        }
        newBoard.push(newRow);
    }
    return newBoard;
}

export function isShipSunk(
    board: Board,
    shipName: string
): boolean {
    let foundShip = false;
    for (let y=0; y<board.length; y++) {
        for (let x=0; x<board[y].length; x++) {
            if (board[y][x].shipName === shipName) {
                foundShip = true;
                if (!board[y][x].fired) {
                    return false;
                }
            }
        }
    }
    return foundShip;
}

export function getSunkShipNames(board: Board): string[] {
    const shipNames: string[] = [
        "carrier",
        "battleship",
        "cruiser",
        "submarine",
        "destroyer"
    ];
    const sunkShipNames: string[] = [];
    for (const shipName of shipNames) {
        if (isShipSunk(board, shipName)) {
            sunkShipNames.push(shipName);
        }
    }
    return sunkShipNames;
}