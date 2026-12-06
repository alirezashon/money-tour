export const services = {
  docs: 'https://alirezashon.github.io/money-tour/',
  sitemap: 'https://alirezashon.github.io/money-tour/sitemap.xml',
  package: 'https://registry.npmjs.org/money-tour/latest',
};

// Public receiving addresses published by the owner on daname.ir/buy-me-a-coffee.
const evmWallet = '0x07E260Ac44313e2Dd6a5A3398B2FFca533aC0f45';
export const wallets = {
  usdt: { symbol: 'USDT', network: 'BSC', address: evmWallet, digits: 6 },
  xtz: { symbol: 'XTZ', network: 'Tezos', address: 'tz1cSMYy1QmsGedZezt7dE7jpsRmAqHPYEDF', coin: 'tezos', digits: 6 },
  xtzBsc: { symbol: 'XTZ', network: 'BSC', address: evmWallet, coin: 'tezos', digits: 8 },
  btc: { symbol: 'BTC', network: 'Bitcoin', address: '3PR9uo4KJYjAR3dnvuSUCLKknT6DC3dhye', coin: 'bitcoin', digits: 8 },
  eth: { symbol: 'ETH', network: 'Ethereum', address: evmWallet, coin: 'ethereum', digits: 8 },
  bnb: { symbol: 'BNB', network: 'BSC', address: evmWallet, coin: 'binancecoin', digits: 8 },
  pol: { symbol: 'POL', network: 'Polygon PoS', address: evmWallet, coin: 'polygon-ecosystem-token', digits: 8 },
};

export const planPrices = { week: 2, month: 5 };

export function canonicalTx(network, input) {
  if (typeof input !== 'string') return null;
  const tx = input.trim();
  if (network === 'Tezos') return /^o[1-9A-HJ-NP-Za-km-z]{50}$/.test(tx) ? tx : null;
  const pattern = network === 'Bitcoin' ? /^[0-9a-f]{64}$/i : /^0x[0-9a-f]{64}$/i;
  return pattern.test(tx) ? tx.toLowerCase() : null;
}

export async function quoteAmount(plan, wallet, request = fetch) {
  let rate = 1;
  if (wallet.coin) {
    const url = new URL('https://api.coingecko.com/api/v3/simple/price');
    url.search = new URLSearchParams({ ids: wallet.coin, vs_currencies: 'usd', include_last_updated_at: 'true' });
    const response = await request(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('rate_unavailable');
    const data = (await response.json())[wallet.coin];
    if (!(data?.usd > 0) || !(Math.abs(Date.now() / 1000 - data.last_updated_at) < 900)) throw new Error('rate_unavailable');
    rate = data.usd;
  }
  // A small discount gives each invoice a distinguishable exact amount, never above the list price.
  const units = Math.floor(planPrices[plan] / rate * 10 ** wallet.digits);
  const spread = Math.min(9900, Math.max(1, Math.floor(units * .005)));
  const random = crypto.getRandomValues(new Uint32Array(1))[0];
  if (!Number.isSafeInteger(units) || units <= 1) throw new Error('rate_unavailable');
  return ((units - random % spread) / 10 ** wallet.digits).toFixed(wallet.digits);
}
