const { app, BrowserWindow } = require("electron");
const { spawn } = require("child_process");
const http = require("http");
const path = require("path");

app.commandLine.appendSwitch("disable-backgrounding-occluded-windows", "true");
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("enable-zero-copy");
app.commandLine.appendSwitch("disable-gpu-vsync");
app.commandLine.appendSwitch("disable-gpu-compositing");

let serverProcess;

function isServerRunning() {
  return new Promise((resolve) => {
    const req = http.get("http://localhost:3000", () => {
      resolve(true);
    });
    req.on("error", () => {
      resolve(false);
    });
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function startServer() {
  return new Promise((resolve) => {
    serverProcess = spawn("node", ["server.js"], {
      cwd: path.resolve(__dirname),
      shell: false,
      stdio: ["ignore", "pipe", "pipe"]
    });

    serverProcess.stdout.on("data", (data) => {
      const message = data.toString();
      process.stdout.write(message);
      if (message.includes("CS2 GSI listening on port 3000")) {
        resolve();
      }
    });

    serverProcess.stderr.on("data", (data) => {
      process.stderr.write(data.toString());
    });

    serverProcess.on("close", (code) => {
      console.log(`Server exited with code ${code}`);
      serverProcess = null;
    });
  });
}

function createWindow() {
  const { screen } = require("electron");
  const display = screen.getPrimaryDisplay();
  const { width, height } = display.bounds;

  const win = new BrowserWindow({
    width,
    height,
    x: 0,
    y: 0,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    hasShadow: false,
    skipTaskbar: true,
    backgroundColor: "#00000000",
    webPreferences: {
      nodeIntegration: false,
      backgroundThrottling: false,
      offscreen: false,
      contextIsolation: true
    }
  });

  win.webContents.session.clearCache();
win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true, "screen-saver");
  win.setBounds({ x: 0, y: 0, width, height });
  win.loadURL("http://localhost:3000");
}

app.whenReady().then(async () => {
  const already = await isServerRunning();
  if (already) {
    console.log("Server already running, skipping spawn");
  } else {
    await startServer();
  }
  createWindow();
});

app.on("window-all-closed", () => {
  if (serverProcess) serverProcess.kill();
  if (process.platform !== "darwin") app.quit();
});

app.on("quit", () => {
  if (serverProcess) serverProcess.kill();
});