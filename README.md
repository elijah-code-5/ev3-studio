# EV3 Studio

Block-programming studio for EV3-style robots, with a 3D simulator.
Import a BrickLink Studio (.io) or LDraw (.ldr / .mpd) model, program it, and drive it in 3D.
USB and Bluetooth control of a real EV3 brick (untested on real hardware).

## Install (Linux)

Download the x86-64 AppImage and run it without requiring FUSE:

```sh
curl -L -o EV3-Studio.AppImage https://github.com/elijah-code-5/ev3-studio/raw/main/EV3-Studio-x86_64.AppImage
chmod +x EV3-Studio.AppImage
./EV3-Studio.AppImage --appimage-extract-and-run
```

The first run adds "EV3 Studio" to your app launcher. After that, start it from the launcher.

## Run a program in the simulator

1. Open **3D Test** in the top bar. The built-in EV3-style robot is ready to use; importing a model is optional.
2. In the **Run** section, choose a program and press **Run**. You can also use the editor's green play button after choosing **Run: 3D simulator** in the hardware panel. The editor's initial run target is **log only**, which does not move or display the robot.
3. Drive manually with **W/A/S/D** or the arrow keys while the 3D page is open. Use **Stop** or **Reset** as needed.

To import a model, use **Import model…** and choose an LDraw `.ldr`/`.mpd` file or BrickLink Studio `.io` file in the desktop app. For detailed geometry, choose an installed LDraw library folder when prompted in the 3D panel.

## Linux graphics troubleshooting

The desktop app enables Chromium's SwiftShader fallback for WebGL when a Linux graphics driver cannot provide a working context. Hardware acceleration remains available when supported. On a Dell XPS 15 9560, update the Intel/NVIDIA graphics drivers and restart the app if the 3D view is still blank. The simulator requires WebGL; a browser or desktop session with WebGL disabled cannot render the 3D view.

If the AppImage does not start, use the `--appimage-extract-and-run` command above. It avoids depending on a system FUSE mount.

## Tests

```sh
node --test tests/*.test.js     # simulator, runner, EV3 protocol, transports, LDraw/.io import
node tests/e2e.js               # full app in a browser, needs Playwright
```

Not an official LEGO product. LEGO and MINDSTORMS are trademarks of the LEGO Group.
