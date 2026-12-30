# NetPulse by SWC

A glow styled network dashboard that shows IP details, basic status, heuristic safety, a WebRTC based firewall probe, and a simple speed test.

This project is static HTML CSS JS and can be hosted on any static host.

## Features
- Public IP with city region country ISP and ASN
- Online status and basic connection metrics if supported
- Heuristic safety score based on HTTPS and connection signals
- WebRTC firewall probe that inspects ICE candidate types
- Latency and download throughput speed test
- Responsive glass cards with animated glow look

## Local run
You can open index.html directly or start a quick server

Python 3
```
python3 -m http.server 5173
```
Node
```
npx serve . -l 5173
```

Then visit http://localhost:5173

## Deploy to GitHub Pages
1. Create a repository named `netpulse_swc`
2. Push the files in this folder
3. Enable Pages in Settings to deploy from the main branch root
4. Visit your Pages URL

## Notes
The safety and firewall checks are best effort and cannot fully assess router or OS level configuration. Speed test uses public endpoints and may be affected by caching and peering.

## Tool update

Cancel pending latency requests and prevent an abandoned speed test from starting a download.
