"""ADB WebView playtest. Requires websocket-client and a forwarded DevTools port.

Run against the isolated GPU audit app, not a learner's production session:
  python scripts/auditWorld3d.py 9223
Inputs use DevTools touch/key dispatch; the world snapshot is read-only.
"""
import json
import sys
import time
import urllib.request
import websocket

port = int(sys.argv[1]) if len(sys.argv) > 1 else 9223
page = next(p for p in json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json")) if p["type"] == "page")
ws = websocket.create_connection(page["webSocketDebuggerUrl"], suppress_origin=True, timeout=20)
sequence = 0


def call(method, params=None):
    global sequence
    sequence += 1
    ws.send(json.dumps({"id": sequence, "method": method, "params": params or {}}))
    while True:
        message = json.loads(ws.recv())
        if message.get("id") == sequence:
            if "error" in message:
                raise RuntimeError(message["error"])
            return message.get("result", {})


def evaluate(expression):
    result = call("Runtime.evaluate", {"expression": expression, "returnByValue": True, "awaitPromise": True})
    if result.get("exceptionDetails"):
        raise RuntimeError(result["exceptionDetails"])
    return result.get("result", {}).get("value")


def ready(expression):
    for _ in range(40):
        if evaluate(expression):
            return
        time.sleep(0.5)
    raise AssertionError(f"Not ready: {expression}")


def state():
    return evaluate("document.querySelector('canvas[aria-label=\"Dunia Jelajah Cahaya 3D\"]')?.__cahayaWorldState?.()")


def tap(expression):
    point = evaluate("(()=>{const e=" + expression + ";if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()")
    assert point, expression
    call("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [point]})
    time.sleep(0.08)
    call("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})


def key(code, down=True):
    call("Input.dispatchKeyEvent", {"type": "keyDown" if down else "keyUp", "key": code[-1].lower(), "code": code})


try:
    call("Page.reload", {"ignoreCache": True})
    ready("!!document.querySelector('nav[aria-label=\"Navigasi Utama\"]')")
    evaluate("location.hash='#/game'")
    ready("!!document.querySelector('button[aria-label=\"Jelajah 3D Cahaya\"]')")
    tap("document.querySelector('button[aria-label=\"Jelajah 3D Cahaya\"]')")
    ready("!!document.querySelector('canvas[aria-label=\"Dunia Jelajah Cahaya 3D\"]')?.__cahayaWorldState")
    time.sleep(1)
    before = state()
    print("INITIAL", json.dumps(before), flush=True)

    # Camera-relative right: a physical touch drag on the left joystick zone.
    dimensions = evaluate("({w:innerWidth,h:innerHeight})")
    origin = {"x": 80, "y": dimensions["h"] - 180}
    call("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [origin]})
    call("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": 125, "y": origin["y"]}]})
    time.sleep(0.8)
    call("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    time.sleep(0.6)
    moved = state()
    delta = [moved["position"][axis] - before["position"][axis] for axis in ("x", "y", "z")]
    rightward = sum(x * y for x, y in zip(delta, before["cameraRight"]))
    assert rightward > 1, ("Rightward joystick", delta, before["cameraRight"])
    assert abs(moved["velocity"]["x"]) + abs(moved["velocity"]["z"]) < 0.2, "Joystick stuck after release"
    print("JOYSTICK", json.dumps({"delta": delta, "rightward": rightward, "releasedVelocity": moved["velocity"]}), flush=True)

    # Mute must change audio without destroying/rebuilding the world.
    tap("document.querySelector('button[aria-label=\"Bisukan Audio\"]')")
    time.sleep(0.25)
    muted = state()
    assert muted["frames"] > moved["frames"] and muted["audioMuted"], "Mute restarted scene"
    assert abs(muted["position"]["x"] - moved["position"]["x"]) < 0.2, "Mute reset position"
    print("MUTE_PRESERVES_WORLD", True, flush=True)

    tap("document.querySelector('button[aria-label=\"Lompat\"]')")
    time.sleep(0.12)
    airborne = state()
    assert not airborne["grounded"], "Jump did not leave ground"
    time.sleep(1.8)
    landed = state()
    assert landed["grounded"], "Jump did not land"
    print("JUMP", json.dumps({"airborneY": airborne["position"]["y"], "landedY": landed["position"]["y"]}), flush=True)

    # Swipe the right side to orbit camera; do not alter player position.
    origin = {"x": dimensions["w"] * 0.65, "y": dimensions["h"] * 0.5}
    call("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [origin]})
    call("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": origin["x"] + 45, "y": origin["y"] + 10}]})
    call("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    time.sleep(0.2)
    camera = state()
    assert abs(camera["camera"]["yaw"] - landed["camera"]["yaw"]) > 0.1, "Camera swipe failed"
    print("CAMERA_SWIPE", json.dumps(camera["camera"]), flush=True)

    tap("document.querySelector('button[aria-label=\"Panduan Kontrol\"]')")
    ready("!!document.querySelector('[aria-label=\"Panduan kontrol 3D\"]')")
    paused = state()["frames"]
    time.sleep(0.6)
    assert state()["frames"] == paused, "Rendering while dialog open"
    tap("document.querySelector('button[aria-label=\"Tutup panduan kontrol\"]')")
    ready("!document.querySelector('[aria-label=\"Panduan kontrol 3D\"]')")
    time.sleep(0.4)
    assert state()["frames"] > paused, "Did not resume after dialog"
    print("DIALOG_PAUSE_RESUME", True, flush=True)

    start = state()["frames"]
    started = time.monotonic()
    time.sleep(5)
    end = state()
    print("RENDER_RATE", json.dumps({"fps": (end["frames"] - start) / (time.monotonic() - started), "quality": end["quality"], "drawCalls": end["drawCalls"], "triangles": end["triangles"]}), flush=True)

    evaluate("window.__auditOldCanvas=document.querySelector('canvas[aria-label=\"Dunia Jelajah Cahaya 3D\"]');true")
    tap("document.querySelector('button[aria-label=\"Kembali ke Peta 2D\"]')")
    time.sleep(0.4)
    cleanup = evaluate("({detached:!window.__auditOldCanvas.isConnected,disposed:!window.__auditOldCanvas.__cahayaWorldState})")
    assert cleanup["detached"] and cleanup["disposed"], cleanup
    evaluate("delete window.__auditOldCanvas;location.hash='#/beranda'")
    print("EXIT_CLEANUP", json.dumps(cleanup), flush=True)
finally:
    for code in ("KeyW", "KeyA", "KeyS", "KeyD"):
        key(code, False)
    ws.close()
