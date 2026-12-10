# Pure Swing Golf (prototype)

A top-down golf game where **the swing is a finger (or mouse) gesture**.

## Run it

```powershell
& "C:\Program Files\nodejs\node.exe" server.js
```

Then open the "This computer" link it prints. To play on your phone, connect the phone to the
same Wi-Fi and open the "Phone" link. Windows may ask to allow Node through the firewall the first time.

## How the swing works

In the swing pad (bottom right): touch the ball, pull down (backswing), then swing up through the ball.

| What you do | What it changes |
| --- | --- |
| How far you pull down | Power (the gold line is 100%; past it is overswing) |
| Backswing time ÷ downswing time | **Tempo**: about 3:1 is ideal (2:1 for putts). Off-tempo hurts contact |
| Downswing speed | **Pace**: rushing shuts the face (pull/hook), decelerating opens it (push/slice) |
| Sideways wobble on the way up | **Line**: wobble costs contact and accuracy |
| Angle of the stroke through the ball | **Path**: up-and-right = in-to-out (draw), up-and-left = out-to-in (fade) |

The ball starts mostly where the **face** points and curves by **face minus path**, as a real ball does.
The spin ball (bottom left) adds backspin (stops or spins back on the green) or topspin (more roll).

Feel knobs live in `TUNING` at the top of [src/swing.js](src/swing.js).

## Files

- `src/swing.js`: the swing pad and swing analysis
- `src/shot.js`: clubs, ball flight, bounce and roll
- `src/course.js`: the three holes and their geometry
- `src/render.js`: course art and drawing
- `src/main.js`: game flow, camera, input
- `src/hud.js`, `src/audio.js`: on-screen UI and sounds
