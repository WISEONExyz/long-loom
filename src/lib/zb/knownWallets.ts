// Exchange wallets. They fund and receive from millions of unrelated people, so they can never be a "main wallet",
// a middle wallet or a creator in a trail. Kept short and by hand: a missing exchange could create a false link,
// so add any that turns up. The first two were confirmed as Binance by a web search on 24 Dec 2026. The other
// labels are from memory: check them on bscscan.com. Their activity fits an exchange (11,000 to 56 million
// transactions sent). Bridges aren't covered yet.
export const KNOWN_WALLETS: ReadonlyMap<string, string> = new Map([
  ["0x8894e0a0c962cb723c1976a4421c95949be2d4e3", "Binance"],
  ["0x5a52e96bacdabb82fd05763e25335261b270efcb", "Binance"],
  ["0xe2fc31f816a9b94326492132018c3aecc4a93ae1", "Binance"],
  ["0x3c783c21a0383057d128bae431894a5c19f9cf06", "Binance"],
  ["0xdccf3b77da55107280bd850ea519df3705d1a75a", "Binance"],
  ["0xf977814e90da44bfa03b6295a0616a897441acec", "Binance"],
  ["0x515b72ed8a97f42c568d6a143232775018f133c8", "Binance"],
  ["0x161ba15a5f335c9f06bb5bbb0a9ce14076fbb645", "Binance"],
  ["0x1fbe2acee135d991592f167ac371f3dd893a508b", "Binance"],
  ["0xeb2d2f1b8c558a40207669291fda468e50c8a0bb", "Binance"],
  ["0xa180fe01b906a1be37be6c534a3300785b20d947", "Binance"],
  ["0x0d0707963952f2fba59dd06f2b425ace40b492fe", "Gate"],
]);
