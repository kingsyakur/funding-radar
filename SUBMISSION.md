# Funding Radar

**One-liner:** Compare the real cost of keeping a Solana perp position open across venues before you place the trade.

**Track:** Perps and Prediction Markets — Main Track

**Description:** Two venues can show similar entry prices but very different holding costs. Funding Radar brings Solana’s Phoenix, Pacifica, Velocity (Drift), and Jupiter venues into one read-only view across SOL, BTC, and ETH. It ranks long and short costs, shows the best distinct-venue carry at equal notional, and reports mark-to-oracle basis and estimated open interest where data is available. Jupiter’s borrow fees are compared as costs on both sides, not relabeled as funding. Stale quotes stay visible for diagnosis but do not drive rankings or notifications.

**Who uses it:** A trader choosing a venue for a long or short, or checking the carry economics of holding opposite positions at two venues.

**What’s new:** The entire app was built during the December 1–8 hackathon: live feed adapters, hourly cost and basis calculations, stale-feed handling, a dashboard, and a browser threshold alert.

**Why Solana:** The same asset trades across multiple Solana perp engines with different funding or borrow mechanics. A single no-wallet dashboard makes the economics of those Solana markets comparable without obscuring protocol differences. It reads public market data and does not execute trades.

**Demo:** Open the dashboard, switch from SOL to BTC or ETH, inspect both the two-venue carry and the basis spread, then arm a threshold alert for the selected asset. Any annualization is a point-in-time scenario, not a guaranteed return.

- Live: https://kingsyakur-funding-radar.netlify.app
- Repository: https://github.com/kingsyakur/funding-radar
