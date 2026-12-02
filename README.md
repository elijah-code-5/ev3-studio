# EV3 Studio

Block-programming studio for EV3-style robots, with a 3D simulator.
Import a BrickLink Studio (.io) or LDraw (.ldr / .mpd) model, program it, and drive it in 3D.
USB and Bluetooth control of a real EV3 brick (untested on real hardware).

## Install (Linux, one command)

```
curl -L -o EV3-Studio.AppImage https://github.com/elijah-code-5/ev3-studio/raw/main/EV3-Studio-x86_64.AppImage && chmod +x EV3-Studio.AppImage && ./EV3-Studio.AppImage --appimage-extract-and-run
```

The first run adds "EV3 Studio" to your app launcher. After that, start it from the launcher.

## Tests

```
node --test tests/*.test.js     # simulator, runner, EV3 protocol, transports, LDraw/.io import
node tests/e2e.js               # full app in a browser, needs Playwright
```

Not an official LEGO product. LEGO and MINDSTORMS are trademarks of the LEGO Group.
