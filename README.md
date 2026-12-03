# Funding Radar

**[Open the live dashboard](https://kingsyakur-funding-radar.netlify.app)**

Solana perpetuals traders often compare execution prices but miss the recurring cost of keeping a position open. Funding Radar lets a trader check SOL, BTC, or ETH across Phoenix, Pacifica, Velocity (formerly Drift), and Jupiter before choosing where to open one side or a two-venue hedge.

## What it does

- Compares each venue’s hourly cost of holding a long or short. Positive means you pay; negative means you receive.
- Finds the lowest-cost venue for each side and the best distinct-venue long/short pair at equal notional. The annualized figure scales one hour by 8,760 without compounding; it is not a forecast.
- Shows mark, reference price, basis, and estimated one-sided OI where the source provides the inputs. Jupiter’s reference price is shown without inventing a separate mark or OI.
- Excludes failed and stale sources from rankings, basis spreads, and alerts. Set an asset-specific threshold to receive a browser notification while the tab is open.

## Data and limitations

| Venue | Source | Interpretation |
| --- | --- | --- |
| Phoenix | [Market stats WebSocket](https://docs.phoenix.trade/api/websocket) | Current hourly funding, live mark and oracle, and base OI. |
| Pacifica | [Market price REST endpoint](https://docs.pacifica.fi/api-documentation/api/rest-api/markets/get-prices) | Estimated next hourly funding, mark and oracle. Halves the API’s combined long + short base OI before converting to USD ([cross-check](https://github.com/DefiLlama/dimension-adapters/blob/master/open-interest/pacifica-oi.ts)). |
| Velocity (Drift) | [Market stats and funding records](https://docs.velocity.exchange/developers/data-api), via same-origin proxy | Last settled hourly rate, divided by the same interval’s oracle TWAP to convert quote/base into a fractional rate. One-sided OI is the average of absolute long and short base OI. |
| Jupiter | [Pool Info and Market Stats](https://perps-api.jup.ag/v1/docs) | Pool-backed borrow fees, not trader-to-trader funding. Both sides pay. The API gives a reference price but no separate mark or OI. |

Mark-to-reference basis is `mark / reference - 1`; the basis spread is the range across venues with fresh values. Estimate OI notional by multiplying base units by the reference price. Where an upstream source omits snapshot time, the page shows age since retrieval. Velocity’s settled funding timestamp is tracked separately from price snapshot age. Fees, slippage, basis risk, and liquidation risk are not modeled, and the best rate does not imply the best trade.

## Run locally

Requires Node.js 22 or newer. No npm install, credentials, wallet, or RPC provider is needed.

```sh
node serve.mjs
# Open http://localhost:8080
node --test
```

Netlify deploys the `public/` directory as a static site. Its `_redirects` file proxies only the public Velocity reads, which do not allow browser cross-origin requests.

## Hackathon scope

Built from scratch during the December 1–8, 2026 Solana Perps and Prediction Markets hackathon. The dashboard consumes public data from Solana programs’ venues. It does not connect a wallet, submit transactions, or require capital.

MIT licensed. Venue APIs and data remain subject to their respective providers’ terms.
