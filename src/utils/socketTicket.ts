import { createHmac, timingSafeEqual } from 'node:crypto';

type SocketTicketPayload = {
    playerId: string;
    expiresAt: number;
};
const TICKET_DURATION_MS = 35_000;

export function generateSocketTicket(
    playerId: string
): string {
    // Only the backend keeps the secret key
    const secret = process.env.SOCKET_TICKET_SECRET;
    if (!secret) {
        throw new Error('secret does not exist');
    }
    const payload: SocketTicketPayload = {
        playerId: playerId,
        expiresAt: Date.now() + TICKET_DURATION_MS
    }
    const newPayload = JSON.stringify(payload);
    const encodedPayload = Buffer.from(newPayload).toString('base64url');
    const signature = createHmac('sha256', secret)
        .update(encodedPayload)
        .digest('base64url');
    return encodedPayload + '.' + signature;
}

export function verifySocketTicket(
    ticket: string
): string | null {
    const parts = ticket.split('.');
    if (parts.length !== 2) {
        return null;
    }
    const [encodedPayload, signature] = parts;
    if (!encodedPayload || !signature) {
        return null;
    }
    const secret = process.env.SOCKET_TICKET_SECRET;
    if (!secret) {
        throw new Error('secret does not exist');
    }
    // Recalculate expected signature
    const expectedSignature = createHmac('sha256', secret).update(encodedPayload).digest('base64url');
    
    // Compare signatures
    const receivedBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSignature);
    if (receivedBuffer.length !== expectedBuffer.length) {
        return null;
    }
    const isEqual = timingSafeEqual(receivedBuffer, expectedBuffer);
    if (!isEqual) {
        return null;
    }

    // Decode and validate payload
    try {
        const decodedPayload = Buffer.from(
            encodedPayload, 'base64url'
        ).toString('utf-8');
        const payload: unknown = JSON.parse(decodedPayload);
        if (
            typeof payload !== 'object' ||
            payload === null ||
            !('playerId' in payload) ||
            !('expiresAt' in payload) 
        ) {
            return null;
        }

        if (typeof payload.playerId !== 'string' || 
            payload.playerId.trim() === '' || 
            typeof payload.expiresAt !== 'number' ||
            !Number.isFinite(payload.expiresAt)
        ) {
            return null;
        }
        if (Date.now() >= payload.expiresAt) {
            return null;
        }
        return payload.playerId;

    } catch {
        return null;
    }
}