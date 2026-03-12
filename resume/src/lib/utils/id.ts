export function createId(): string {
    if (typeof globalThis !== "undefined" && globalThis.crypto?.randomUUID) {
        return globalThis.crypto.randomUUID();
    }

    const random = Math.random().toString(36).slice(2, 10);
    return `id-${Date.now().toString(36)}-${random}`;
}
