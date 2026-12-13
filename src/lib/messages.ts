// Plain-text messages Long Loom asks wallets to sign. Browser-safe (no Node imports).
// Long Loom only ever asks for messages starting "Long Loom seal" or "Long Loom witness": never transactions or approvals.

export const witnessMessage = (asset: string, nonce: string) => `Long Loom witness\nasset: ${asset}\nnonce: ${nonce}`;
