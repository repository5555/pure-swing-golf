# Pure Swing Golf: course master plan

One piece of Pacific Northwest coast, laid out as a single property. Every hole sits on the same
land, so the coastline, cliffs, river, creeks, hills and mountains are identical from every tee,
camera angle and map. Everything shared lives in `src/world.js`; the holes live in `src/course.js`.

**Status:** the 3-hole demo (the original holes) is still the main game on the title screen. The
course is called **Seastack Shores**: play its front nine, its back nine or all 18 (par 72, about 6,820 yd).

**Rules the code enforces on the property:**
- A bunker never touches a green. One that would is moved off it, or dropped if there's no room.
- No bunker or fairway on a cliff top or within about 15 yd of the sea. Fairways are trimmed or
  narrowed there. A par 3 whose apron would hang over the water gets a bailout area beside the green.

## The property

- **Coordinates:** yards, with x running east and y running south (north is up on the map).
  Heights are yards above the sea.
- **Coast:** the ocean lies to the west and south. Along it are 9–26 yd bluffs and a rocky foot
  with sea stacks. There's a sandy cove at the river mouth, an inlet on the south-west shore, and
  a small ravine cove on the south shore.
- **Fresh water.** All of it runs downhill and reaches the sea:
  - **The river** comes down from the mountains in the north-east, winds through its valley and
    enters the cove under the clubhouse.
  - **Mill Creek** runs down from the south-east hills, through the 3rd hole's pond, across the 1st
    in front of its green, and joins the river.
  - **Home Creek** rises in a hollow east of the 9th, crosses it, and reaches the cove.
  - **The Ravine** runs to the south shore, crossing the 4th short of its green and passing in
    front of the 5th tee.
- **Land:** the ground rises inland and climbs into foothills to the north-east. Landforms were
  shaped for the course: the tee knolls on 3, 4, 5, 6 and 7, the ridge the 8th climbs, the hollow
  on the 2nd, and the clubhouse terrace.
- **Clubhouse:** on the terrace above the cove, beside the 1st tee and the 9th green.

## The front nine (built): par 36, about 3,400 yd

| # | Hole | Par | Yds | Character |
|---|------|-----|-----|-----------|
| 1 | The Opener | 4 | 360 | Gentle uphill start along the river valley; Mill Creek crosses in front of the green |
| 2 | Spruce Hollow | 4 | 418 | Inland and forested; the drive drops into a hollow, then the approach climbs to the green |
| 3 | Over the Pond | 3 | 164 | High tee down over the pond on Mill Creek |
| 4 | The Ravine | 5 | 538 | Falls 70 ft toward the sea. The second shot must carry the ravine; the green sits near the cliffs (risk–reward) |
| 5 | Cliff Walk | 4 | 430 | Along the south cliffs, the ocean down the whole left side, the tee shot over the ravine's cove |
| 6 | The Inlet | 3 | 175 | Across a rocky inlet to a green on its far edge, with bailout room to the right |
| 7 | The Lookout | 4 | 401 | High tee on the bluff with the ocean down the left; plays 56 ft downhill |
| 8 | Ridge Climb | 4 | 415 | Turns inland and climbs 39 ft to a green on the ridge |
| 9 | The Long Way Home | 5 | 512 | Off the ridge, across Home Creek, and down to the clubhouse |

The routing is a loop: holes 1–3 go inland, 4–6 head out to the coast, and 7–9 come back to the
clubhouse. Each green is 40–80 yd from the next tee.

## The back nine (built): par 36, about 3,410 yd

North of the river: over the cove, up the cliffs, round through the big timber and home.

| # | Hole | Par | Character |
|---|------|-----|-----------|
| 10 | Over the Cove | 4 | From beside the clubhouse, over the cove to the far bank |
| 11 | The Ledge | 3 | Out to a green on the cliff, nothing but sea behind |
| 12 | The Bite | 4 | Round a bay: bite off as much of it as you dare |
| 13 | Big Timber | 5 | Long, inland and tree-lined, climbing to the green |
| 14 | Heron Pond | 4 | Downhill, a pond short and right of the green |
| 15 | Fern Creek | 3 | From a high tee over the creek |
| 16 | River Bend | 4 | Falling and bending right, towards the river |
| 17 | Temptation | 4 | Short enough to go for: creek and sand if you miss |
| 18 | The Long Crossing | 5 | Down off the hill and over the river to the clubhouse |

## How to add a hole

1. Add an entry to `NINE` or `BACK` in `src/course.js`. Give it a playing line
   drawn on the property from tee to pin, with fairways, bunkers and the green measured along that
   line (`s` yd from the tee, `o` yd right or left).
2. The hole picks up the shared coast, sea, rivers, creeks, terrain and mountains by itself.
3. Open `devtest/property.html` (dev only) to see it on the property map, with its tee and pin
   heights and the water it touches.

Typical cost: about an hour or two per hole to lay out and play-test, since nothing about the land
needs building again. New coastline or water features go in `src/world.js`.
