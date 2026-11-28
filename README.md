# 🎮 MAB Gamerz Live Studio

> **Production-Grade 3D Stream Overlay & PWA Mobile Controller for OBS Studio**

---

## 🚀 Features

- **📺 OBS Broadcast Screen (`/` or `/?clean=1`)**:
  - Fullscreen 60fps canvas overlay for OBS Browser Source.
  - Zero UI clutter when loaded with `clean=1`.
  - **4 Dynamic Scenes**:
    1. **Pulse Hop 3D**: Rhythm neon tile hopper with dynamic color vibes.
    2. **Horizon 3D**: Retro synthwave cyber cityline with sun & mountains.
    3. **Retro Desk**: Lo-Fi cassette player with real-time spectrum visualizer.
    4. **3D Viewer Arena**: Infinite cyber-grid playground where real YouTube commenters appear as customizable 3D Chibi avatars with live speech bubbles and interactive laser mentions!
  - **Countdown Timer**: 3m, 5m, 10m intervals with LIVE NOW indicator.

- **📱 Mobile PWA Remote Controller (`/remote`)**:
  - Installable Progressive Web App (PWA) for smartphones, tablets, or second monitors.
  - One-tap `📋 Copy OBS Browser Source URL` button.
  - Real-time zero-latency sync via Server-Sent Events (SSE) and BroadcastChannel.
  - Stream Deck style tactile buttons:
    - Instant Scene Switcher (1, 2, 3, 4)
    - Stream Status (Starting Soon, BRB / Interval, Stream Ending)
    - Timer control & presets
    - Custom interval subtitle message input
    - Connect YouTube Live stream for real comments
    - 3D Arena Controls: Active viewer count, Clear Arena (0 in arena), Camera Zoom

- **⚡ 100% Free YouTube Live Chat Fetcher**:
  - Built-in polling backend without any paid APIs or quotas.

---

## 🛠️ Quick Start

```bash
# Clone the repository
git clone https://github.com/mabarena/MAB-Gamerz-Live-Studio.git
cd MAB-Gamerz-Live-Studio

# Run the server
npm start
# or: node server.js
```

### 🔗 Two Core URLs:
1. **OBS Browser Source**: `http://localhost:3000/?clean=1`
   - Paste in OBS -> Add Source -> Browser -> Width: `1920`, Height: `1080`.
2. **Mobile Remote Controller**: `http://<YOUR_PC_IP>:3000/remote`
   - Open on your mobile phone on same Wi-Fi.
   - Tap "Install" or "Add to Home Screen" to install as a PWA app.

---

## 📦 Deployment

You can deploy this project to:
- **Vercel** / **Render** / **Railway** / **Firebase Hosting**

---

## 📄 License
MIT License © 2026 MAB Gamerz
