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
