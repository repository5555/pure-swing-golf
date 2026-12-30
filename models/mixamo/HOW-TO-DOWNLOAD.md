# Getting the realistic golfer from Mixamo

Mixamo (mixamo.com) is Adobe's free library of motion-captured characters and animations.
It needs a free Adobe account.

1. Go to **mixamo.com** and sign in.
2. **Characters** tab: pick a realistic-looking human character you like.
3. **Animations** tab: search **golf** and pick the full **drive** swing.
   Click **Download** with these settings:
   - Format: **FBX Binary (.fbx)**
   - Skin: **With Skin**
   - Frames per second: **30**
   - Keyframe Reduction: **none**

   Save it into this folder as `golf_drive.fbx`.
4. Search **golf putt**, pick the putting stroke, and download it with the same settings
   **except Skin: Without Skin**. Save it here as `golf_putt.fbx`.
5. Optional: if there's a golf **chip** or **pitch** swing you like, download it the same way
   (Without Skin) as `golf_chip.fbx`.

Then tell Claude the files are in place. Blender will convert them into one small,
phone-friendly `models/golfer.glb`, attach a club to his hands, and sync the swing to your finger.

## Other movements (after a shot, teeing up, celebrating…)

Any Mixamo animation works, whoever is shown doing it: only the movement is used. Format **FBX Binary**, **Without Skin**
(either is fine), **30** or **60** frames per second, Keyframe Reduction **none**. Save it in this folder under any name.

Then `tools/mixamo_moves.py` packs the ones it lists into `models/moves.bin`.

## Which recording does what

| When | Recording |
| --- | --- |
| Teeing the ball up | Golf Tee Up, Golf Tee Up (2) |
| Walking in to a full shot | Golf Drive Setup, Golf Drive Setup (1) |
| Reading a putt | Golf Pre-Putt (crouches), Golf Pre-Putt (1) (hangs the putter) |
| End of a full swing | Golf Drive (1), (2) and (4); golf_drive |
| End of a pitch (big, part swing) | Golf Chip (3) |
| End of a long chip | Golf Chip |
| End of a medium chip | Golf Chip (2) |
| End of a short chip | Golf Chip (1) |
| End of a long putt (30 ft and up) | Golf Putt (1) |
| End of a medium putt (12-30 ft) | Golf Putt |
| End of a short putt (under 12 ft) | Golf Putt (2) |
| Picking up the tee, watching it go | Golf Post-Swing, Golf Post-Swing (2), Golf Post Shot |
| Trying to steer the ball | Golf Post Shot (1) |
| A bad shot | Golf Bad Shot, (1) and (2) |
| Walking off | Standard Walk |
| Small fist pump | Golf Putting Victory |
| Fist pump, then to the hole | Golf Putt Victory (1) |
| Big celebration | Golf Putt Victory |
| Ball out of the hole, a wave | Golf Putt Victory (2) |
| A missed putt | Golf Putt Failure, Golf Putt Failure (1) |

## Copies (safe to delete)

- Golf Post-Swing (1): the same as Golf Post-Swing
- Golf Tee Up (1): the same as Golf Tee Up
- Golf Drive (3): the same as golf_drive
- Golf Putt and golf_putt are the same; so are Golf Chip (2) and golf_chip. Keep both of each: the swing and the moves are built from different ones.

Not used: Golf Drive (looks like Golf Drive (3) in slow motion). Standard Walk (1) is the same walk, with the Brian character.
