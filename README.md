# STEP to Isometric Screenshot

A web app that lets you upload a 3D **STEP** (`.step` / `.stp`) file and get an **isometric 2D screenshot** of the part. No npm or build step required.

## How to run

1. **Option A – Local server (recommended)**  
   From this folder, start any simple HTTP server, then open the URL in your browser.

   **Python 3:**
   ```bash
   python -m http.server 8080
   ```
   Then open: **http://localhost:8080**

   **Python 2:**
   ```bash
   python -m SimpleHTTPServer 8080
   ```

2. **Option B – Direct file**  
   Open `index.html` in your browser (double-click or File → Open). The STEP engine (WASM) is loaded from a CDN, so you need internet access on first load.

## Usage

1. Click **Choose STEP file** or drag and drop a `.step` or `.stp` file.
2. Wait for the model to load (first load may take a few seconds while the WASM engine initializes).
3. Click **Take isometric screenshot** to capture the current view.
4. Click **Download image** to save the screenshot as a PNG.

## Tech

- **occt-import-js** (CDN) – reads STEP in the browser via WebAssembly.
- **Three.js** (CDN) – orthographic camera for isometric view, Phong shading, PNG export.

All scripts are loaded from CDNs; no `npm install` or build step.
