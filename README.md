# Orbitona

[Launch Orbitona](https://orbitona.com/) · [Field guide](https://orbitona.com/guide/) · [Standalone edition](https://orbitona.com/Orbitona.html) · [Changelog](CHANGELOG.md)

Orbitona is a 3D space explorer and gravity sandbox. Follow a moon, trace the
planets' paths through the Milky Way, visit exoplanets, or launch a
planet and see how its gravity changes the system.

![Solar System in Orbitona](docs/solar-system.png)

[Portrait preview](docs/portrait.png)

## Open Orbitona

In Chrome, open the [live app](https://orbitona.com/)
and select **Settings → Preferences → Install Orbitona** when offered, or
use Chrome's install icon in the address bar. Let the first online load
finish before going offline. Close older Orbitona tabs and windows to
finish installing an update.

On Android, launch from the installed icon for [fullscreen mode](https://web.dev/learn/pwa/app-design#fullscreen_experience).
Chrome may take time to [update existing installations](https://web.dev/articles/manifest-updates).
In a browser tab, tap **Fullscreen** in the camera controls where supported.
Browsers require a user action to enter fullscreen and can restore system
controls. On iPhone the scene extends behind the status bar, which iOS controls.

In portrait, the Solar System opens upright with a higher view over the orbits.
On phones, the camera controls sit above the interaction tools. Drag to
rotate and pinch to zoom. Turning or unfolding the phone keeps your custom
view. Tap **Reset view** to restore the default angle for the current screen.

- In **View options**, use **Layers** to show or hide paths and trails,
  **Camera** to change the angle or focus, and **Sky** for the background
  and HDR highlights. In the Solar System, **Bodies** controls names, belts,
  moon markers and true sizes.
- In **Settings**, open **Simulation** for gravity and collisions or
  **Preferences** for sound, the screensaver and installation.
- Choose the flask for **Experiments** to compare sizes and spin or try a
  gravity drop. In the Solar System, you can also measure light travel time.
  On the website, **Experiments → Field guide** opens three short activities
  in a separate tab so your current scene stays open.

The standalone edition also works offline. Save `Orbitona.html` and open it
in a WebGL 2 browser. It contains the maps, orbit data, renderer and fonts.
To run from source, use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. For the optimized site and standalone file,
run `npm run build`. Use `npm run preview` to serve the site locally.

## OLED and HDR displays

Empty space and screensaver fades use true black on every display. For a
completely black backdrop, select **View options → Sky → Off**.

On compatible HDR displays, Orbitona automatically enhances the brightest
parts of the 3D scene. Controls and captions stay at normal brightness.
Turn off **View options → Sky → HDR highlights** to use the standard image.
The browser remembers this choice.

HDR requires a browser reporting high dynamic range and a hardware WebGPU
adapter supporting [extended canvas output](https://developer.chrome.com/blog/new-in-webgpu-129).
The extra rendering pass expands highlights from the WebGL image. It is an
artistic effect, and brightness depends on the display and OS settings.
If HDR is unavailable, the app keeps the standard WebGL image.

## Take the guided tour

On your first visit, choose **Start tour** or **Skip tour**. The tour
highlights the controls in your current scene. Tap a control or choose it
under **All controls** to see what it does without activating it.
Use **Back** and **Next** or the arrow keys to move through the tour.
Escape closes it. A shared simulation opens directly.

Open **Controls** (the question mark on a phone) to **Replay tour**.
An amber dot marks new guidance. Choose **What’s new** there for just
the added or changed controls. Orbitona remembers your choice in this
browser when local storage is available.

## Today’s discovery

Choose **Today’s discovery** beside **Controls**. On a phone, look for
the amber sparkles beside the question mark. The first flyby changes
at local midnight, independently of the simulation date. If you're
already watching, reopen the viewer to see the new pick.

The daily rotation mixes stars, planets, moons and small bodies from
the full flyby catalog. Each of the 27,857 destinations gets one day
before the sequence repeats, about 76 years at the current catalog size.
Everyone on the same version sees the same pick for a given local date.
Swipe across the scene or use the left and right arrows to browse.
Pause a flyby to study it, or choose **Explore** to open the object
in the simulator. **Back to today** returns to the daily pick.

Choose **Compare** below the flyby fact to see the destination beside
Earth at the same scale. Try **Overlay** to line up their outlines.
Close the comparison to resume where you left off. Earth's flyby uses
the Moon as its reference. **Compare** appears only when the size
catalog has a radius for that destination.

Choose **Gallery** between the arrows to browse 24 flybys at a time.
Search by name or catalog designation, or choose **Solar System**,
**Beyond** or **Favorites**. Open a preview and swipe or use the arrows
to cycle through all matching flybys, even across pages. Try searching
for **TRAPPIST-1** and stepping from **e** (5 of 8) to **f** (6 of 8).
Reopen **Gallery** to return to the current preview. Tap the **×** beside
the search or filter to browse all flybys from that same object.
**Back to today** clears the selection and returns to the daily pick.

In Gallery, use the arrow keys to move between previews, Enter to open
one or Tab to reach its heart. Escape returns to the flyby with the
previous search, filter and playback setting intact.

Tap a heart in the gallery or beside a flyby title to add it to
**Favorites**. Tap again to remove it. Removing the current flyby from
Favorites keeps it on screen and drops just the Favorites filter.
Favorites stay in this browser as the daily order changes. If storage
is blocked they last until the page closes or reloads. The gallery works
offline. To watch these flybys on repeat, choose **Favorites** in the
[screensaver](#watch-the-screensaver).

Tap the **camera** to turn the current view into a postcard. Keep
**Original** or pick one of four other frames below the preview. Try
Saturn to see how the tilt of its rings changes as the camera moves.
The times are seconds into the flyby. Use the arrow keys to switch
frames when the strip has focus. Your choice stays with the card as
you change format or edit the caption.

Choose portrait, square or landscape, then keep the fact, write a
message or clear the caption. Tap **Share** to copy a link to the finished postcard.
If the browser blocks clipboard access, copy the selected link manually.
Anyone with the link can read your message and open that moment in the
flyby. The link includes the message, format, destination, sky and timing.
The original 22 highlights have dedicated pages, such as
[TRAPPIST-1 e](https://orbitona.com/p/trappist-1-e/). Their chat previews
show the destination, flyby artwork and a fact. Other destinations use
the Orbitona chat preview. Personal captions and framing stay in
the URL fragment and appear when someone opens the postcard.
No image is uploaded. **Download PNG** saves the credited image on your
device. Editing, saving and creating links also work offline.
**Back to flyby** or Escape returns to the same spot in the flyby.

Close the viewer with **×** or Escape to resume your previous scene.
Browsing keeps your place in the screensaver and works offline.
If your device requests reduced motion, the flyby starts paused.

## Find an object

Choose the **magnifying glass** or press **/** in the main app. Search a
name, catalog ID or alias across the Solar System, Milky Way and other
systems. Choose a result to go there, or use the arrow keys and Enter.
Escape closes the search. The screensaver keeps its own controls.

Open **All objects** to browse rocky planets, gas giants, ice giants,
dwarf planets or probable moons in the Solar System. Beyond the Sun,
choose exoplanets, circumbinary planets or individual stars in modeled
binary and triple systems. **Circumbinary planets** lists the 18 entries
with both stars modeled first. Try **Kepler-16 b**. The other 36 entries
use one marker for the unresolved pair. **Exoplanets** includes all 54.
Results flag discoveries marked controversial in the catalog.

You can also type a group name in the singular or plural. Try **dwarf
planets** to see all five together. Choose **Asteroids** to narrow the
list to Ceres or **Kuiper belt & TNOs** to see the four beyond Neptune.

Try **Europa** for the moon and asteroid, **KBO 136199** for Eris,
**ABO Ceres**, **Charon**, **α Centauri B** or **TRAPPIST-1 e**.
Use the type filter for planets, moons, asteroids, Kuiper belt objects
and other TNOs, stars, or entire systems. The catalog covers 27,857
individual objects and 4,889 system and belt views. Some companions have
only a catalog record. The **Current scene** filter also finds named
sandbox objects. Leaving a sandbox for the reference catalog creates
a rewind checkpoint. Alternate minor-planet designations come from
[JPL's Small-Body Database](https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html)
via [the offline index generator](scripts/update-belt-aliases.mjs).

## Follow stellar evolution

The regular Solar System clock changes the Sun's mass, radius and appearance
as the date advances beyond the JPL data. Try **Playback speed → Watch Sun
evolve** or choose the same action in **Simulation date**. The camera frames
the inner planets. You can still rotate, zoom, pause and inspect the system.

- Tap **Mercury** or **Venus** to replay the approach to the Sun. **Peak**
  pauses at the largest modeled radius. **White dwarf** shows the surviving
  orbits after the Sun sheds its envelope. The readout tracks Earth's orbital
  semimajor axis in AU. **Now** returns to today's system in real time.
- Drag the graph to compare the Sun’s radius (solid amber) with Earth’s
  perihelion (dashed blue), the closest point of its orbit to the Sun’s
  center. Both curves use the same distance scale. **Min gap** pauses
  when the Sun’s surface comes within 3.14 million km of that orbit
  in the stellar evolution model. Tap **Peak** to jump about 234,000
  years ahead. The Sun has grown, but its mass loss has widened the
  orbit enough to increase the gap to 5.14 million km. The
  [model](docs/solarFuture.md) omits tides and cannot predict whether
  Earth survives.
- The slider and Watch speed slow down near contact and compress orbital
  motion and spin. Ordinary dates and numerical speeds use the integrated
  orbital phase. Exact planet positions billions of years from now are
  unknowable. Use **True sizes** to remove the visibility enlargement.
- Visits to dated single stars with compatible masses and ages also evolve
  on their own clocks. Try **HD 10180** at year **5050000000**. Multiple
  systems, uncertain starting ages and mutual-gravity runs retain their
  original models. The clock can continue past the last stellar sample
  with the star held at that state.
- Try **HR 8799 b** at year **2785970250**. During rapid mass loss, the
  simulation follows the planet under the star’s changing gravity. In
  this model b stays bound on a slightly eccentric orbit. **Details**
  shows its eccentricity and current separation. If a planet escapes,
  you can still select it and watch its distance increase.

Choose **Evolution** (the amber Sun icon) in the Solar System or open a
star or exoplanet and choose **Evolution** there. On the Sun, try **Peak
radius**, compare Earth's orbit with Mercury's, then jump to **White dwarf**
and look at Jupiter. Use the star selector to compare example tracks.

- Select **Mercury → Orbit contact**. The crosshair marks where the Sun
  reaches the nearest point of Mercury’s orbit, at a radius of 0.3117 AU.
  Switch to **Venus** and tap **Orbit contact** again. The Sun now reaches
  0.7795 AU and nearly fills the orbit. For a circular orbit the whole
  ring lights up. This jump appears only when the model finds contact
  before the orbital forecast ends.
- Choose **Temperature** above the graph and tap **Peak radius**. In this
  model the Sun reaches 2,960 K at its largest size. Tap **Max** to jump
  ahead to its hottest point, 106,663 K, as a young white dwarf. The two
  events are about 204,000 years apart, so both ages round to 11.67 billion
  years.
- Switch between **Luminosity**, **Radius**, **Temperature** and **Mass**
  without changing the age. Each curve uses its own logarithmic scale.
  Color follows temperature. **Min** and **Max** pause at the first age
  that reaches each extreme on the available track. When a value stays
  constant, as mass does for TRAPPIST-1, the line is flat and the jumps
  are hidden.
- Play or scrub the graph, use the stage menu or tap the age to enter
  billions of years. The time scale stretches brief phases. The
  dashed vertical mark shows the reference age. **Today** returns to an
  adopted age. **Reference** indicates an uncertain age fitted to the model.
- Choose a planet to see the size and period of its orbit, starlight and
  equilibrium temperature. During playback the marker illustrates how
  orbital motion slows as the star loses mass. A dashed ellipse compares
  the orbit with its reference size. The portrait uses compressed sizes.
- Open **Model** for data sources and limitations. Back or Escape restores
  the previous view and date. A far-future calendar date also offers
  **Preview stellar evolution**. On the Sun, **View in simulation** transfers
  the selected age from today onward to the main scene and pauses there.

The offline tracks cover the Sun and 8,177 other stars. They use
[MIST and BHAC15 models](docs/stellar-tracks.md) with solar composition,
[catalog masses and age estimates](docs/stellar-parameters.md), and an
[orbital response to stellar mass loss](docs/stellar-orbits.md).
The model can show surface contact but cannot settle Earth's fate.
Tides, scattering, atmospheric evolution, mass exchange and supernovae
are outside this calculation. Each track ends at the last available
model. Search still works for stars without a reliable track.

## Watch the screensaver

Select **Start screensaver** below **Reset view**, or press **F** from a
simulation, the Milky Way or a star visit. **Settings → Preferences → Screensaver**
also has **Start now**, a switch for object details and an idle delay of
**Off**, **1 min**, **5 min** or **15 min**. The default is five minutes,
or off with reduced motion. The shorter delay that fades the controls
is independent. The simulation, including a running star visit, pauses
during the tour.

Under **Destinations**, keep **Full catalog** or pick **Discoveries** for
the original 22 highlights. Try **Sun, planets & Moon** for ten familiar stops,
or choose **Solar System**, **Moons**, **Belts & TNOs**, **Stars** or
**Exoplanets**. The number beside each choice counts its destinations.
The same selection applies to **Start now**, **F** and idle starts.

For a personal shuffle, tap a heart in **Today’s discovery**, then select
**Favorites**. Even a single favorite works. Each pass gets a different
camera path. Changes to your hearts take effect on the next start. With
no favorites, the screensaver falls back to **Full catalog**.

**Swipe left** for the next object or **swipe right** to replay the previous
flyby from the start. On a keyboard, use **→** for next and **←** for
previous. These controls work with or without captions. Going back keeps
the same camera paths. Moving forward retraces your steps and then
continues the shuffle.

With **Show object details** on, tap or click the object's name or press
**Enter** to explore it in its system. Companions without a known orbit
open their catalog record. Opening an object from a sandbox saves a
checkpoint first. Return to the Solar System and use **Rewind** to restore it.
Tap anywhere else, scroll or press **Esc** to resume your previous view.
Moving the mouse also exits when details are off.

Each flyby follows a randomized camera path for 25–31 seconds. The full
catalog covers 27,857 subjects, about 217 hours of viewing. It mixes
7,493 Solar System objects with 13,876 stars beyond the Sun and all
6,488 exoplanets. Each subject gets one turn before the next shuffle.
Companions may appear in the background of other shots. The browser saves
each shuffle separately, so switching destinations keeps your place.
Changing a list restarts its shuffle. Clearing site data resets them all.
If storage is unavailable, progress lasts until the page closes or reloads.

The flybys are illustrations, independent of the simulation date. Paired
views use catalog sizes and sampled orbital separations where available.
The camera can line up a transit or a double sunrise that would be invisible
from Earth. Objects without enough data for a relative orbit get solo views.
The star map is a backdrop from our Solar System. Surface colors and features
for unresolved objects are artistic interpretations.

## Explore the Solar System

Orbitona opens at **Now**, using the device clock and real-time playback.
With reduced motion enabled, it opens paused at the current instant.
Shared links and saved scenes keep their recorded dates. **Reset** returns
the Solar System to its reference date of 1 January 2026, 00:00 TDB.

Controls and labels fade after 15 seconds of inactivity. Tap once to
bring them back without activating a tool, or move the pointer. Menus
stay visible while you browse, search or edit settings.

- Open **Simulation date** to choose a day from 1850 onward. Time starts
  at midnight. Drag the slider through the day or choose the hour, minute
  and second on the 24-hour clock. With the slider focused, the arrow keys
  move one second. **Home** selects midnight and **End** selects 23:59:59.
- Try **29 February 2000**. The Moon preview changes from 33.1% lit at
  midnight to 28.5% at **12:34:56** and 24.6% at the end of the day.
  **Go to date** pauses at the chosen instant. **Rewind** takes you back.
  The clock uses barycentric dynamical time (TDB), independent of local
  time zones. Positions are geometric, without light travel time to an observer.
- **Enter year** always jumps to 1 January at midnight, including years
  beyond the browser calendar. **Now** follows the current time at one
  simulated second per second.
- Open **Playback speed** to choose real time, one hour per second or
  accelerated playback. **1×** is four days per second. Rates up to
  **1B yr/s** are available in the unedited Solar System. Editing orbits
  or gravity switches to sandbox evolution. Choosing a date restores the
  original system, and **Rewind** returns to the edits.

- **Full system** frames Neptune's orbit. Choose **Inner planets** to see
  Mercury through Mars. Both views use a single distance scale.
- Choose **Barycenter**, the orbit icon between **Inner planets** and
  **Moons & belts** on narrow screens.
  **View options → Camera → Solar barycenter** opens the same view.
  **Play motion** advances one year per second.
  The turquoise ring marks the Solar System's center of mass and the gold
  dot follows the Sun's center. Choose 10, 30 or 60 years of motion.
  The solid gold line shows the past and the dashed blue line shows the
  future. **Next crossing** pauses when the barycenter crosses the Sun's
  surface. Drag to rotate the view or use the calendar to explore another date.
- Under **Inside the Sun**, use the arrows or year menu to compare the
  18 times the barycenter lies inside the Sun in the 1850–2149 record.
  On a phone, tap **Passages** to reach the graph. Browsing leaves the
  clock alone. Each curve spans one passage, from left to right. The
  vertical scale always runs from the Sun's surface down to its center.
  A white ring follows the simulation while it is in the displayed passage.
  Tap **Entry**, **Closest** or **Exit** to pause there. Try **2027–2033**
  and **2003–2006** to compare a deep passage with a shallow one.
  **Rewind** restores the previous instant.
- **Enlarged** makes distant bodies visible without changing their positions,
  gravitational pull or collision radii. Click it for **True sizes**. At this
  scale, even Earth can be smaller than a pixel.
- Open **View options → Camera** and choose a body for a close look.
  **Earth & Moon** frames the lunar orbit. Click a name to see spin, axial
  tilt, speed, radius, distance and orbital estimates. Inclinations use the
  J2000 ecliptic.
- In **Moons & belts**, choose a planet or belt and search by name or
  designation. **All moons** zooms out to include the distant satellites.
  **Focus camera** shows a close-up when a radius is available.
  **View options → Bodies** controls markers for the moons and belts.
- Open **Catalog order** beside the result count. **Shortest period** and
  **Longest period** sort the full list or your current search. Try the
  asteroid belt to find **516160**, which takes about 2.52 years per orbit.
- Try **Kuiper belt & TNOs → Most eccentric** and open **Sedna**. Its
  model ellipse runs from about 76 to 1,021 AU from the Sun. Switch to
  **Most circular** to see orbits with eccentricity (*e*) close to zero.
  The sketches show each orbit face-on at the same width. The dot marks
  the Sun or the host planet. **Nearest** and **Farthest** measure from
  its center to the ends of that ellipse. Fitted positions can depart
  from the ellipse. Pluto's sketch and readings follow the 3D orbit
  when the model switches to a new ellipse after 2149.
- Open **Moons & belts → Earth & Moon** and switch to **Planet motion**.
  Choose **Play orbit** to see Earth’s center move around the turquoise
  marker. **Orbits** frames the full lunar orbit.
  **View options → Camera → Earth & Moon** opens the same view.
- For Mars through Neptune, choose the planet in **Moons & belts** and
  open **Shared center of mass**. Select an individual pair to follow only
  those two bodies, then **Whole system** to include all known mass
  contributions. The gold marker and trace have a labeled magnification
  when the physical displacement is too small to see.
- Try **Reset system → Moons & belts → Jupiter → Shared center of mass →
  Moon balance**. Jupiter’s center is 112.54 km from the shared center.
  If all nine moons with mass data lined up on one side at their current
  distances, the gap would be 226.85 km, the full width of the top bar.
  Choose **Play orbit** and watch Ganymede’s bar change sides. By
  11 January 2026 at midnight TDB, the gap has shrunk to 42.17 km.
- The signed bars measure each moon’s [contribution](docs/major-moons.md#moon-balance)
  along the line from the planet to the shared center. The signed values
  add up to the current gap, allowing for rounding and different units. Tap a moon
  to see the pair alone. **Whole system** returns to its row.
- Choose **Moons & belts → Pluto & Charon**. The turquoise circle marks their
  shared center of mass. **Play orbit** runs about 9.6 simulated hours per second,
  so a revolution takes about 16 seconds. **All 5 moons** also shows Styx, Nix,
  Kerberos and Hydra. Tap a name for a close-up. **Pluto orbit** returns to the
  view around the Sun.
- Search **Moons & belts → TNO moons** by primary, moon, alias or designation.
  **Confirmed** includes unnamed binaries. **Orbits** selects companions with
  plotted paths. **All** includes candidates. For companions without a complete
  orbit, the catalog shows available data and compares estimated diameters.
- Try **TNO moons → Orbits → Catalog order → Longest period**. Choose
  **2001 QW322** and press **Play orbit**. The companion takes about 18
  years to go around once. At one year per second, that takes about 18
  seconds to watch. Its separation ranges from 56,072 to 151,245 km.
  Watch the white dot move along the scale as the pair draws together
  and moves apart. **Pause orbit** stops the clock. **TNO moons** returns
  to the same row with your search, filter and sort order intact.
- **Play orbit** uses the Solar System clock. It picks a playback speed
  for the selected companion and shows the approximate time per turn.
  The 20× setting advances 80 days per second. Edited systems stay at
  5× or below. Playback continues at the chosen speed when you leave
  the panel, until you pause or change it.
- **View options → Camera → Pluto** opens a close-up directly.
  **Moons & belts → Kuiper belt & TNOs** also finds trans-Neptunian objects
  by their companions' names.
- **Orrery** keeps the original compressed layout and loads older Solar System
  saves. Use it to see the eight planets together at larger apparent sizes.

### Change a body's speed

Pause, choose **Reset**, search for **Moon** and tap **Speed** in its
inspector. **Prograde** adds 10% to the Moon's speed relative to Earth.
**Brake** takes off 10% in the same frame. Try **Brake** to go from
1.089 to 0.980 km/s. The estimated orbital period drops from 27.29 to
20.39 days. **Rewind** and try **Prograde** for a 40.97-day orbit.
Phones have rewind and playback buttons beside **Speed**.

Both diagrams look straight down on the orbital plane at the same scale.
The white dot marks the selected body. An amber dot marks the body it
orbits when the two markers fit. Compare the dashed current orbit with
the solid preview. **Escape** or **Surface contact** replaces the period
if the new path is unbound or reaches the other body.

These are instantaneous two-body estimates. Other bodies can change
the actual path. While the clock runs, each tap uses the velocities at
that instant. Changing speed switches the Solar System to sandbox motion.
With gravity off or a softened sandbox body as the reference, the buttons
show speeds alone. Without a reference, the controls use scene speed and
**Kick +X** sets a nearly stationary body's velocity along the positive X axis.

## Compare sizes

Open **Experiments → Compare sizes & spin** or choose **Compare sizes & spin**
in a Solar System body's inspector. Tap the first or second name to search
by name or alias. Choose **All**, **Solar System**,
**Exoplanets** or **Stars** to filter the results. Try Earth alongside
**TRAPPIST-1 e**, then choose **Overlay** to see how closely they match.
Compare the Sun with **Sirius A** to see the difference between two stars.

To find a match for Earth, tap the **other** name (Mars by default),
choose **Closest size**, then **Stars**. Sirius B comes first. Its catalog
diameter is 11.57% smaller than Earth's. Try **Solar System** for Venus
or **Exoplanets** for several planets tied at 12,756 km.

**Closest size** sorts the current search by the absolute difference in
unrounded catalog diameters. It leaves out the reference body. Each row
compares the blue and amber disks at a scale chosen for that pair.
A dashed circle marks a tiny disk. Percentages use the reference diameter
shown beside the button. Many radii are estimates, so close matches and
ties may reflect measurement uncertainty or rounding in the source data.
Tap **Closest size** again to restore the original search order.

Open **Solar System** in the picker to browse **Moons**, **Main belt** or
**Kuiper & more**. Search for **Europa** to compare Jupiter's icy moon with
the asteroid **(52) Europa**. The picker also recognizes **MPC 52**.
In **Moons & belts**, tap **Compare** on an individual object's panel for
a suggested pair. Ganymede opens beside Mercury, Juno beside Ceres, and
Pluto beside Charon. You can then change either body.

Drag across the view to turn both bodies together. With the view focused,
use the left and right arrows to turn by 15° or Home to reset the angle.
Close the comparison to resume the scene where you left it.

The [size catalog](src/engine/sizeCatalog.ts) includes the Sun, eight planets,
574 moons including Earth's, 893 main-belt objects and 159 outer objects
including two Centaurs. It uses [catalog radii](src/engine/catalog.ts) and
[companion estimates](docs/tno-sources.md), excluding objects without radii
and unconfirmed companions. Small, irregular bodies are shown as spheres
with the listed diameter. Diameters below one kilometer appear in meters.

Beyond the Solar System, 4,865 exoplanets and 6,962 other stars have
published or fitted radii. The picker skips planets flagged as controversial. The
[NASA Exoplanet Archive](docs/exoplanets.md) supplies exoplanet and host radii. For stars
in multiple systems, individual component fits take precedence. Other
stellar radii come from [Gaia DR3 and the literature](docs/stellar-parameters.md).
Treat these sizes as estimates.

The colored rulers mark diameters. A dashed circle helps locate bodies smaller
than a pixel. Both views model spheres at the same scale. The Sun, Moon and
planets use [reference mean radii](src/engine/solarData.ts) regardless of edits,
display enlargement or stellar evolution. The catalog converts exoplanet radii
using 6,378.1 km per Earth radius and stellar radii using 695,700 km per solar
radius. The volume ratio is the cube of the unrounded diameter ratio. Rings,
polar flattening and atmospheric glow are omitted. Spacing and rotation
are illustrative.

### Compare spin

**Spin** covers the Sun, Moon and eight planets. It shows both globes
at the same display size. Pick Earth and Jupiter, then press **Play spin**.
In the 9.92 hours Jupiter takes to turn once, Earth turns 149.28°.
Drag the time slider or use its arrow keys to pause and inspect any point.
**Home** goes to the start and **End** finishes the faster body's turn.
Try Uranus for a sideways axis or Venus for a slow retrograde turn.

In **Spin**, tap either name to see the tilt and time per turn of each
body. With Earth and Jupiter on screen, tap **Earth** and choose
**Closest period**. Saturn comes first. Its turn takes about 44 minutes
longer than Jupiter’s. Pick Saturn and play the comparison to see it
rotate 335.29° in one turn of Jupiter.

**Closest period** ranks the current search by the absolute difference
in unrounded sidereal periods from the other body. It leaves that body
out of the results. A retrograde turn still takes positive time. The
arrows show the same spin axes as the globes. Tap **Closest period**
again to restore the usual search order.

Move **Latitude** while playing or paused to compare the speed of the two
dots in km/h. Start at the equator, then try 60° north or south. Each dot
traces a circle half as wide in the same time, so its speed halves. On
Earth the reading drops from 1,672 to 836 km/h. At either pole the dot
stays still even as the globe turns. **Home** and **End** on this slider
select the south and north poles. Swapping or replacing a body keeps the
chosen latitude.

The [spin comparison](src/engine/spinComparison.ts) uses the simulator's
[mean sidereal rotation rates and axial tilts](src/engine/solarRotation.ts).
One turn is measured relative to the stars. Each orbit is shown edge-on,
with its normal pointing up. The Sun uses the ecliptic as its reference
plane. Arrows follow angular momentum, pointing opposite north on Venus
and Uranus. Each dot starts on the facing meridian and turns hollow on
the far side. Its speed from rotation is the circumference at that latitude
divided by the spin period. The model uses rigid spheres with each body's
[mean radius](src/engine/solarData.ts). It ignores flattening, differential
rotation and cloud motion. Starting longitudes are illustrative.

## Try a gravity drop

Choose **Experiments → Gravity drop**. Pick two of 14 solid worlds,
set a height from 1 to 100 m and press **Drop both**.
You can also start from the inspector for a rocky planet or the Moon.

At 10 m, tap **Half time** under Earth. After 0.714 s the ball has fallen
only 2.5 m. It covers the remaining 7.5 m in the same time as it speeds
up. Tap **Half height** to see how long the first 5 m takes compared
with the last 5 m. The solid line marks your stop. Try the same two
buttons under the Moon. The distances match, but the times change.

Try **First landing** with Earth and the Moon at 10 m. When the ball on
Earth lands after 1.43 s, the other ball still has 8.35 m to fall. Drag
the time slider, use its arrow keys or play at quarter speed to follow
both balls. Each side records the landing time and speed at impact.

Switch to **Toss** to launch both balls straight up from the ground at
the same speed. Choose 1, 2, 3 or 4 m/s and press **Toss both**. The
dashed lines mark the peaks on a shared height scale. Select either
**Peak** button to pause there. At 4 m/s, the ball on Earth reaches
0.81 m after 0.41 s. By the time it lands, the ball on the Moon is
still rising toward 4.93 m.

Both experiments assume a vacuum. The model uses each world's own
gravitational parameter divided by its mean radius squared, holding
gravity constant throughout the flight. A ball dropped from rest falls
a distance of ½gt². A ball tossed upward at speed v reaches its peak
after v/g seconds at a height of v²/(2g). At the same launch speed,
halving gravity doubles the peak height and the time in the air.
The model ignores rotation and local terrain.
The landscapes and ball sizes are illustrative. Closing the experiment
returns to your previous simulation time and playback setting.

## Find the closest approaches to Earth

Choose **Simulation date → Closest approaches** for any year from
1850 through 2149. Each entry is a local minimum in the distance to a
planet. Mercury can appear several times in a year, while Mars can skip
a year. Use the dates beside a planet’s name to jump to its previous or
next pass, even across years. Each jump centers the graph on the new minimum.

Try **2003 → Mars**. On August 27, Mars is 55.76 million km away and
appears 25.1 arcseconds (″) wide. Tap **30 Oct 2005** to see it shrink
to 20.1″ at 69.42 million km. The large disk and the five smaller previews
each keep a fixed scale across passes of the same planet. The scale changes
when you switch planets.

Choose **2026 → Venus** and tap the disks for **25 Sep** and **25 Oct**.
As Venus passes between Earth and the Sun, its disk grows from 43.6 to
61.2 arcseconds (″) across, while the sunlit part we see shrinks from
20.3% to 0.6%. Compare **24 Nov** to see the crescent on the other side.

Drag the distance graph or use the left and right arrows to explore
up to 30 days on either side. **Closest** returns to the minimum.
**Go to date** pauses at the displayed minute with Earth on the left
and the planet on the right. **Rewind** restores your previous state.
**Date entry** restores your original date and time without making a jump.

The [finder](src/engine/approaches.ts) samples the offline
[planetary tracks](docs/planet-paths.md) daily and refines each minimum
between its neighboring samples. Times are rounded to the nearest minute
of barycentric dynamical time (TDB). Distances use simultaneous positions
of Earth's center and the planet's center, or the planet–moon system's
center of mass for Mars and the giants. Light time is a one-way estimate
at that distance. The calendar does not predict local sky visibility.

The phase preview uses the Sun–planet–Earth angle at the displayed
minute. The [illuminated fraction](https://ssd.jpl.nasa.gov/horizons/manual.html#illuminated-fraction)
is the sunlit share of the disk as seen from Earth’s center. The
angular diameter uses a sphere of the planet’s [mean radius](src/engine/solarData.ts).
Ecliptic north is up. Lighting and size follow the geometry, while
surface maps stay fixed. The preview omits rings, atmospheric effects
and light travel corrections.

## Browse Moon phases

Select the **simulation date → Moon phases** to explore any month from
1850 through 2149. Pick a day to see the Moon's sunlit fraction and its
distance from Earth. Use the arrow keys to move by a day or a week, and
Home or End to reach the first or last day of the month. Try January 2026
and compare the 3rd, 11th, 19th and 26th.

Choose a phase time to preview a new Moon, first quarter, full Moon or
last quarter. Try **May 2026** to compare the full Moons on the 1st and
31st. Picking a day in the grid returns the preview to midnight TDB.

Choose **Distance** to see how the Moon's apparent size changes. Tap
**Perigee** for a close pass or **Apogee** for a distant one. At perigee
on 1 January 2026 the Moon spans 33.15 arcminutes (′) at 360,348 km.
At apogee on 13 January it spans 29.46′ at 405,438 km. The first disk
appears about 12.5% wider. Try the **Full** button to see how the timing
of the full Moon differs from the closest pass.

Drag the graph to scrub through the month. With the graph focused, arrow
keys step an hour, Page Up and Page Down step a day, and Home and End
select the first and last seconds of the month. Tap **Distance** again to
return to the grid with the same time selected.

Browsing leaves the simulation alone. The preview opens at the time you
set in **Simulation date**. **Date entry** copies the displayed date and
time back to the form, including a selected phase time. **Go to date**
pauses at the time shown.
In an edited system, this restores the reference positions. Rewind returns
to your edits. The Moon icon beside the clock, where space permits, tracks
the current simulation time in the reference Solar System.

The [calendar](src/engine/moonPhase.ts) samples the Sun, Earth and Moon
at midnight TDB using a separate copy of the DE440s simulation. The angle
at the Moon gives the illuminated fraction as seen from Earth's center.
“Near” indicates a geocentric ecliptic longitude difference within 7° of a
principal phase.

The phase buttons use the [offline tracks](docs/planet-paths.md) to find
when the Moon's geometric ecliptic longitude as seen from Earth's center
passes 0°, 90°, 180° or 270° ahead of the Sun's. Times are estimates rounded
to the nearest TDB minute. The [US Naval Observatory](https://aa.usno.navy.mil/faq/moon_phases)
uses apparent longitudes and publishes [phase times in Universal Time](https://aa.usno.navy.mil/data/MoonPhases).

The distance graph samples the separation between the centers of Earth and
the Moon every six hours. Around each local minimum or maximum, the calendar
finds the nearest or farthest whole TDB minute on the offline tracks.
One month can contain two perigees or two apogees. The portraits on the
pass buttons share a scale. Their widths use the Moon's mean radius and
the viewing angle from Earth's center, which differs from the view at a
specific location on Earth's surface.

The [lunar map](docs/map-credits.md#moon) stays centered on the near side.
Waxing lights the right side and waning lights the left. The illustration
omits libration, local viewing orientation and eclipse shadows.

## Measure light travel time

Open **Experiments → Light travel time** and choose **Send pulse** to
watch a round trip from Earth to the Moon in real time. Use **Send from**
and **Send to** to pair any two of the Sun, eight planets and Moon.
The double arrow swaps the endpoints. Changing either end cancels the
pulse. Longer trips play at the speed shown on the button.

Try **Reset system**, then send from the **Sun** to **Earth**. Choose
**One way** to pause when Earth replies, 8 min 11 s after launch.
Check marks show that Mercury, Venus and Earth have received sunlight.
Tap the right arrow beside **Earth reached** to pause at the Moon,
0.996 seconds later. Tap again to see sunlight reach Mars while Earth's
reply heads back to the Sun. **Round trip** jumps to the echo at 16 min 21 s.

The arrival arrows step backward and forward through the worlds reached
by the time the echo returns. Each stop shows the gap since the previous
arrival, measured from the original launch for the first world. Times
use the unrounded distances, so even when Earth and the Moon share one
slider tick on a trip from the Sun to Neptune, you can visit each arrival
separately. Simultaneous arrivals share a stop.

Use **Pause pulse** or drag the time slider to stop anywhere along the
trip. With the slider focused, the arrow keys step through the trip and
**Home** and **End** jump to the start and finish. Each bar shows the
fraction of that world’s one-way distance covered by a signal sent at
the same instant. The check marks use the unrounded arrival times.

Starting a pulse or moving the slider freezes all distances for the
experiment. The list returns to live distances a few seconds after
playback ends. A manual jump stays paused until you choose **Cancel
pulse** or start playback. Tap a row to change the destination.
**Light from Earth** in a body’s inspector starts at Earth.

Orbitona divides the straight-line separation between the modeled centers
by 299,792.458 km/s. The round trip assumes stationary endpoints and an
instant reply. Mars and the giant planets use their system barycenters.
The diagram illustrates the timing and omits the relative sizes and
distances. These estimates leave the simulated positions unchanged.

## Choose the sky background

Open **View options → Sky**. **Steady** keeps a field of real stars
centered on the Milky Way’s core in Sagittarius, with the original gentle drift as you orbit.
Use **Rotating** to see the sky in the direction the camera faces or **Off**
for a plain black background. The browser remembers this preference when
local storage is available. The dedicated Milky Way views keep their own
sky orientation.

## Explore the Milky Way and other stars

Open **Milky Way** from the Solar System toolbar. Look for the spiral on
smaller screens. After a sandbox edit, choose a date to restore the reference
system. The four views share the same orientation in space.

- **Planet paths** shows the Sun and planets traveling through the Galaxy.
  Press **Play motion** to see a year of history roll forward. Pick Earth
  or another planet for one orbital period, or choose all eight for a
  two-year trail. Drag to orbit the Solar System's current center of mass.
  Pinch or scroll to zoom toward that same moving point. **Side view**
  reveals the distance traveled. **Along motion** looks forward along our
  direction of travel. The date picker and simulation speed carry back to
  the Solar System. History stops at the start of the calendar in 1850.
- **Galactic orbit** follows the Solar System's center of mass for one
  modeled turn of about 241 million years. Press play or drag the curve.
  Tap a reading to change the graph without changing the time. Tap a blue
  ring on the orbit or use the arrows to pause at a marked point.
  - **Disk height** marks five crossings of the Galactic plane. At the
    first, about 37.2 million years into the model, the Solar System
    moves south through the plane at 8.8 km/s. The next is northbound.
  - Choose **Orbital speed** and tap the right arrow to reach the first
    speed peak. At 252 km/s the Solar System is still moving inward
    at 0.5 km/s. Choose **From center** and tap the right arrow again.
    About 330,000 years have passed. The Solar System is at a near point,
    8.23 kpc from the center. Tap once more to reach the far point,
    10.18 kpc away, where it travels at 204 km/s.
  - **Return to present** resets just this clock. The map looks down
    from Galactic north. Spiral arms stay fixed on the present-day
    [ESA Gaia illustration](docs/galaxy-map.md). The actual future
    orbit is uncertain.
- **Our sky** shows the same [NASA sky map](docs/sky.md) as the simulation.
  Face the Galactic center or our direction of travel. Tap a bright star,
  or choose **Find a star** to search by name, constellation or catalog ID.
  **View options → Sky → Explore stars** opens the search directly.
- **Nearby** starts with a 15-light-year radius around the Sun. Drag to
  rotate the view and zoom out for a larger sample. The rings lie parallel
  to the Galactic disk. Select a star to see its distance, spectral type
  and apparent visual magnitude. Use **Show in sky** and **Show in 3D**
  to switch views without losing the selection.

In **Find a star**, choose **Nearest** to sort by distance from the Sun or
**Brightest** to sort by apparent visual magnitude from Earth. Lower
magnitudes mean brighter stars. Enter a full constellation name to see only
its stars. Try **Orion** and switch between the two lists. GJ 3379 is closer,
but Rigel looks brighter.
Stars without the selected measurement appear last. **Best match** restores
name and ID matching priority. Clear the search to browse the full catalog
in either order or return to **Highlights**.

Select **Vega** and tap **Compare**. With the search field empty, choose
**Sky angle**. The closest entry on the sky, HIP 91552, appears just 0.76°
from Vega but lies about 452 light-years from it in the catalog. Switch
to **3D gap** and select **Gl 747A**. It appears 8.83° away yet lies only
about 4.52 light-years from Vega. Try a constellation name to limit either list.

Choose **Show in 3D** and drag to rotate the map. The solid line joins
the two stars. Dashed lines run from the Sun to each star. **Change** or
a tap on another star replaces the second star. **Swap** reverses their
roles and centers the new second star in **Our sky**. A wide pair can
span more than one screen. Close the comparison to keep the first star.
The [estimates](docs/stars.md) use fixed catalog positions. A missing
distance leaves only the sky angle. **Unresolved** means the catalog
cannot distinguish the two positions.

The [planet tracks](docs/planet-paths.md) combine the selected date’s planetary positions
with the [modeled Galactic motion](docs/galactic.md) of the entire system,
about 53 AU per year. Perspective shortens the apparent trails. The Sun
and planet disks are enlarged by default. The planetary calendar holds
while you explore the other three views.

The [offline catalog](docs/stars.md) contains 9,285 stars drawn primarily
from HYG and the 10 parsec sample. The sky and star positions are fixed
at J2000. Distances are estimates. Stars without a measured distance
are absent from the 3D map. Colors and symbol sizes are illustrative. Outside
the solar neighborhood the sample favors bright stars.

## Visit the Star Wars galaxy

Open the scene menu (usually **Solar System**) and choose **Star Wars galaxy**.
Choose **Jump to Tatooine** to see its twin suns, or visit any of the
12 worlds on the chart. Use **Galaxy map** to plan your next jump.

To find the missing courier, follow the arrow in the scanner. Drag the
globe or use the **Turn** button until the beacon sits inside the ring.
At 100%, tap the beacon, choose **Decode signal** or press Enter with
the globe focused. The message contains a clue to another world. Match
it to the descriptions on the map, or choose **Reveal** for help.

You can find the signals in any order. Open **Signal log** (the radio
icon) to reread the illustrated messages or start over. Recover all 12
to pick up a final transmission. Progress stays in this browser when
local storage is available. With storage blocked it lasts until reload.
For a clear view, toggle the scanner beside the world name. Scanner
tones follow **Sound effects** in Preferences.

On the map, use the left and right arrows to change destinations. With
the globe focused, the arrow keys rotate it. Escape returns to the map
from orbit and closes the map from there. Reduced motion skips the jump
animation. Your simulation stays paused while you explore and resumes
its previous playback state when you close the chart.

The [worlds](src/engine/starChart.ts) are fictional. The locations and
routes are schematic, and the [globe artwork](src/engine/farWorld.ts)
is generated locally. See the [Star Wars Databank](https://www.starwars.com/databank)
for the setting behind the destinations.

## Travel to another star

Choose **Exoplanets** (the telescope on small screens). Search for a star
or planet, try **TRAPPIST-1** for seven close orbits or **HR 8799** for
widely separated giants. You can also select a star in **Our sky** or
**Nearby** and choose **Travel**. A star with no linked discoveries can
still be visited. Flight time is compressed. When the distance is unknown,
Orbitona opens the destination directly and omits its surrounding star field.

Choose **Play orbits** to start an independent clock at the Solar System's
date. Open **Simulation date** to set a date and time to the second in TDB.
Choose a speed, including real time, or tap a planet to follow it.
**System** restores the full view. **Find a system** starts another
journey. **Solar System** returns you to the original calendar.

The [offline catalog](docs/exoplanets.md) covers 6,488 confirmed entries
around 4,877 hosts in the NASA Exoplanet Archive snapshot of 17 December
2026, including 59 flagged as controversial. The [orbital model](docs/exoDynamics.md)
can plot 6,123 paths. Published timing anchors set the initial orbital
phase for 5,349. The remaining 774 use illustrative phases. The 365
planets without usable orbits are available as individual illustrations.

Open **Details** for measurements, references and assumptions. By default,
the app draws the published orbital fits with approximate host reflex motion.
Unknown orientations, unresolved companions and timing variations limit
positional accuracy. Colors and surfaces are artistic
interpretations. **True sizes** uses measured radii and omits disks for
objects with unknown radii.

### Watch a transit

In **Exoplanets**, search for **TRAPPIST-1 e**, visit the planet and
choose **Transit**. Press **Play transit** or move the slider below the
light curve to follow the planet and the corresponding point on the curve.
Tap **Midpoint** and slowly raise **Path height**. At first the dip gets
shorter but stays 0.501% deep. Once part of the planet extends beyond the
star at midpoint, the dip gets shallower too. At **Grazing** the dip is
0.247% deep and lasts 35.7% as long as at **Center**. At **Miss** the
light curve is flat.

Path height measures how far the planet’s center passes above the star’s
center, as a percentage of the star’s radius. The slider gives extra room
to partial crossings so you can explore the edge even with a small planet.
Changing the height pauses playback in place. Escape returns to the visit
and resumes the orbit clock if it was running.

The [preview](src/engine/transit.ts) works offline for 4,452 transit
discoveries with both radii in the catalog. It skips controversial
detections and systems with multiple stars. The model treats the planet as
an opaque disk and the star as uniformly bright, so the fraction of light
blocked equals the [fraction of the star’s disk covered](https://hackanexoplanet.esa.int/challenges-size/).
The brightness scale and projected speed stay fixed across paths for each
planet. Duration compares the time from first to last contact with that
of a central crossing.
The straight paths and timing are illustrative. Actual transits depend on
viewing angle, orbital motion and the star’s brightness near its edge.

## Explore mutual gravity

Visit **Kepler-16** or **TRAPPIST-1** and turn on **Mutual gravity**. The
[simulation](docs/exoGravity.md) starts from the fitted state at the displayed
date and calculates the forces between the stars and planets. This option
is available for 4,527 systems. Planets without usable masses, including
those with only minimum masses, follow the flow of gravity as tracers.
Unresolved companions exert no separate force.

The paths record recent motion. Select a planet or pair and open **Details**
to see its separation and **Offset from fit**, the difference in relative
position from its fixed orbit at the same time. The difference reflects both
gravitational effects and uncertainty in the initial state. The speed setting
is a target. The clock slows to resolve close encounters and stops on detected
contact. A date jump starts a fresh run from the fits. Turning gravity off
restores the fits at the current date.

## Follow a shared center of mass

Open **Exoplanets → Multiple stars**. The 34 modeled systems contain 70
stars and 31 catalog companions. Tap **Play orbits** to advance the date.
The green crosshair follows the center of mass of the selected system.
Tap **Barycenter** to hide it, or **System details** for masses, separations,
assumptions and published sources. The button with the orbital period
previews one revolution on a temporary clock. Play or drag the slider,
then close the preview to return to the same date.

- **Kepler-16** shows a planet orbiting both stars. Select **Binary** to
  zoom in on the stellar pair. Tap **41.08 d orbit** and compare **Closest**
  with **Farthest**. The stars move at 69.77 km/s relative to each other
  when 0.1885 AU apart and slow to 50.58 km/s at 0.2601 AU.
  **Kepler-47** has three circumbinary planets.
- **Alpha Centauri** shows the wide orbit of Proxima and the tight pair.
  Switch to **AB pair** or **Around Proxima** to resolve each subsystem.
  The half-million-year preview illustrates an uncertain fitted ellipse.
- **LTT 1445** has two planets around A and a close BC pair. **Struve 2398**
  has a planet around each star. Select **Around A** or **Around B** to
  follow that star's local system.

The small diagram shows the fitted relative orbit face-on. The gold point
holds the first body fixed and the blue ring follows the second. Dots mark
equal time intervals. Wider gaps mean faster motion. The readings measure
the full separation and relative speed, even when you turn the 3D view
edge-on. In a wider pair, either point can represent the center of mass
of a whole subsystem. **Around** views follow the planet with the shortest
fitted period relative to its star. A circular fit has constant separation
and speed, so there are no jumps.

See the [center-of-mass calculation](docs/exoDynamics.md#multiple-stars),
[circumbinary solutions](docs/circumbinaries.md), [planet-hosting binaries](docs/planetPairs.md)
and [visual pairs](docs/visualPairs.md). Systems without a supported stellar
orbit retain a single marker. The one-orbit preview uses fitted motion.
Turn off mutual gravity to return to this preview.

## Try a first orbit

Choose **Orbit Challenge** from the Solar System menu. Press and hold a
short distance from the Sun. Drag toward either green target to aim for
a circular orbit in that direction. Drag beyond the dashed blue ring to
exceed escape speed. Release to launch, or tap once to set the circular
velocity automatically. Complete one revolution to win.

The **Orbit Challenge** dial follows the newest planet you launch with
Slingshot or Orbit drop. The tick marks its starting direction from the
Sun. Watch the dot sweep out a full 360° in either direction. If the
planet turns back, the arc shrinks. A new planet starts a fresh attempt
until you win. Use **Rewind** to recover the previous attempt.

The timer counts simulation seconds from launch. Try a circular orbit,
then **Try again** farther from the Sun and compare the two times.
Speed up playback to finish sooner on your clock. The dial stops at the
first full turn even if the simulation keeps running. Saves and links
keep the result. Older wins without a recorded time still show as complete.
Older attempts resume from their saved angle, which can omit the first
frame of motion. Start a fresh attempt for a timed comparison.

The dial measures the angle in the launch plane relative to the moving
Sun, as seen from above. The speed and shape hints use the same
instantaneous two-body calculation as Slingshot, with the Sun as the
attractor. Reaching escape speed doesn't guarantee a clear path. If a
collision costs you your planet, launch another. If the Sun is gone,
choose **Try again** to restore the scene.

**Slingshot** shows your speed relative to the named attractor. The Solar
System uses km/s and other scenes use model units. The two targets and
the ring mark where to drag, while the colored path forecasts the flight.
Zoom in if the targets are too close together to see. The speeds assume
only the attractor and the launched body. Other bodies can deflect the
flight, and even a fast launch can end in a collision.

For an automatic launch, try **Orbit drop** or press **2**. Hold beside
the Sun in **Orbit Challenge** and drag outward. Watch the speed fall
and the time for one orbit increase. Hold **Shift** to reverse the arrows,
or tap **Prograde** before you drag. Release to place the body. A tap
still places it immediately.

The [ring](src/engine/orbitDrop.ts) passes through the drop point and
shows a circular orbit relative to the named attractor. Its radius is the
distance between centers. Speed is relative to the attractor. Both use
model units in sandbox scenes and AU and km/s in the Solar System.
The period estimate uses the simulation clock and assumes just these
two bodies. Others can change the path. A cross warns of immediate
contact or replacement of the attractor at the body limit. With gravity
off the new body matches the attractor’s velocity. In an empty scene it
starts at rest.

Pause **Orbit Challenge**, choose **Gravity well** or press **4**, then
hold beside the Sun. Drag the well to see how the added acceleration
changes. The arrows point inward for **Attract** and outward for **Repel**.
Tap **Attract** before holding to switch direction, or hold **Shift**
to reverse even when the pointer is still. Press **V** for the combined
acceleration and velocity vectors.

The white ring marks the body with the largest acceleration from the well
alone. The readout gives its 3D distance from the well and the magnitude
of that acceleration. In the Solar System it uses AU and metric units.
Elsewhere it uses model distances and seconds on the simulation clock.
The [well](src/engine/gravityWell.ts) works even with mutual gravity off.
Its pull peaks about 1.41 model units from the center and falls to zero
right at the center. Catalog markers and the individual stellar groups
in Galaxy Collision stay out of the ranking.

Release while paused to leave the system and rewind history untouched.
Hold during playback to apply the force, or press **Space** while holding.
Applying a well switches the reference Solar System to sandbox motion.
**Rewind** restores the scene just before the force took effect.

The other scenes include Solar System, Binary Stars, Black Hole, Figure Eight,
Trojans and Galaxy Collision. Try Figure Eight with trails enabled to see three
stars trace the same path.

To build a ring, pause **Orbit Challenge**, select **Asteroid belt** or
press **5**, then drag outward from the Sun. The violet band marks the
inner and outer launch radii. Dots show where the 26 asteroids will start.
Hold **Shift** to flip the arrows without moving the dots, or tap
**Prograde** before dragging on a touch screen. Release to place the
belt and press **Play** to see how it evolves. **Rewind** undoes the
whole placement.

The [preview](src/engine/asteroidBelt.ts) names the body at the center
or shows **Free space** when the belt is unanchored. Radii are measured
in the launch plane, in AU for the Solar System and model units elsewhere.
The asteroids start at slightly different heights. Gravity and collisions
can move them outside the band. Near the 185-body limit, the preview
shows which new asteroids will remain and how many existing bodies the
belt will replace.

| Control | Action |
| --- | --- |
| Explore · 3 | Select a body or its name, follow it, inspect its orbit or change its velocity. |
| Slingshot · 1 | Choose a body, mass, radius and name. Drag to set the launch velocity. |
| Orbit drop · 2 | Hold to check the direction, radius, speed and orbit time. Release to place a body. |
| Gravity well · 4 | Hold while paused to preview. Hold during playback to attract or repel bodies. |
| Asteroid belt · 5 | Drag outward to set the size of a ring. |
| Supernova · 6 | Select a body to detonate it. |
| Space · Z · R | Pause or resume, rewind one checkpoint, reset the current scene. |
| E · Q | Trigger a comet shower or a rogue star. |
| G · T · V · L | Toggle the gravity grid, motion trails, vectors and names. |
| C · H · Esc | Center the view, hide or show the interface, close a panel or return to Explore. |

Drag in Explore to rotate. Right-drag rotates with any tool, middle-drag pans,
and scrolling or pinching zooms. Hold Shift to invert orbit, belt or gravity
well direction. On touch screens use the direction controls instead.

## Save, rewind and share

- **Save and load** stores named snapshots in the current browser. A snapshot
  includes the camera, settings, body positions, velocities and challenge progress.
  Loading pauses the scene. Motion trails and short-lived visual effects start fresh.
- **Rewind** or **Z** goes back one checkpoint. **Save and load → Rewind
  history** lets you preview up to 60 checkpoints from this session. Orbitona
  records about once per second during playback and just before an action.
  Try sending a comet shower with **E**, then a rogue star with **Q**.
  Choose **Jump to action → Before comet shower** to see the original scene.
  Drag the slider or use the arrow keys to step through time. **Home** and
  **End** select the oldest and newest checkpoints.
- To keep a checkpoint without rewinding, choose **Before rogue star**,
  name it **Comets in flight** and press **Save copy**. You can save several
  moments as you browse. **Close** returns to your previous play state with
  the full history intact. Load a copy from **Save and load** even after
  rewinding or reopening the app in the same browser.
- Each top view fits the simulated bodies to the frame. Dot sizes indicate
  body types. Catalog objects and galaxy tracers are omitted from the diagram.
  **Rewind and pause** restores the selected moment and discards later
  changes and checkpoints. Named saves remain available.
- **Share** copies a **Short view** for the unedited Solar System from
  1850 through 2149, including during playback. It opens paused at the same
  simulation time with the camera angle, zoom, focus, layers and speed.
  Orbitona calculates positions and spin from its calendar. Small differences
  from live integration are possible.
- Choose **Exact snapshot** and **Copy simulation link** to preserve the full
  physics state, including velocities, body ages and accumulated rotation.
  Custom scenes, Watch Sun and dates outside the calendar automatically use
  this longer link. Both link types keep simulation data in the URL fragment.
  Links to localhost only work with a matching local server.
- **Copy app link** copies just [orbitona.com](https://orbitona.com/).
  Chat apps that support link previews can show Orbitona’s [Saturn banner](public/orbitona-saturn.jpg)
  for the app and simulations. The banner and [postcard previews](public/postcards)
  use the flyby renderer, [planet and moon maps](docs/map-credits.md) and
  [NASA SVS star field](docs/sky.md). Rebuild the postcard artwork with
  `node scripts/discovery-previews.mjs --postcards` using Chrome.
- The standalone file shares a snapshot code instead. Paste a code or a link
  into **Save and load → Open a link or snapshot code**. No account or upload
  is required.

## Model and implementation

The reference Solar System uses [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/manual.html)
positions and velocities relative to the Solar System barycenter. The
[initial data](src/engine/solarData.ts) include the exact query settings,
[gravitational parameters](https://ssd.jpl.nasa.gov/astro_par.html) and
[mean radii](https://ssd.jpl.nasa.gov/planets/phys_par.html). Earth and the
Moon move separately. Mars and the four giant planets each represent a
planetary system at its center of mass. Their displayed radii describe the
planets alone. [Rotation axes and rates](src/engine/solarRotation.ts) use
[JPL's planetary constants](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc).
Axes stay fixed at the epoch. The Sun and planets use mean spin rates.
The [surface maps](docs/map-credits.md) cover all eight planets, the Moon,
Pluto and Charon. The renderer adds atmospheric lighting, rings and shadows.
Cloud patterns, solar activity and the modeled surfaces of other moons and
small bodies are illustrative. For rocky bodies without detailed maps, the
renderer can generate irregular shapes and [impact craters](src/engine/rockyTerrain.ts).

The [integrator](src/engine/physics.ts) advances all ten bodies together.
It uses a fourth-order composition of velocity Verlet for Newtonian gravity,
the leading solar relativistic correction and Earth's quadrupole term for
the Moon. Steps span at most 36 simulated minutes. An [independent check](tests/solar.test.mjs)
compares Sun-relative positions against Horizons on 1 January 2027. At
that date, all eight planet positions were within 1 km and the Moon within
5 km. Errors vary with time. The force model omits individual asteroids
and higher-order terms.

### Dates and satellite orbits

From 1850 through 2149 the [calendar](src/engine/calendar.ts) uses states sampled every 64 days
from [JPL DE440s](https://ssd.jpl.nasa.gov/planets/eph_export.html).
It integrates from the nearest sample and refreshes the unedited system as
the date advances. At [five test dates](tests/calendar.test.mjs) across
those three centuries, planet and planetary system positions differed from
the original kernel by less than 9 m, and the Moon by less than 398 m.
These checks measure agreement with the kernel at specific times. Actual
uncertainties depend on the object and date.

After 2149 the [extended model](docs/solarFuture.md) uses JPL DE440 and DE441
states with ten-body integration between them, through 6 March 17190 TDB.
The clock shows **JPL + gravity** during this interval. Positions of most
other moons and small bodies are approximate beyond 2149.

**Kepler estimate** continues from the last reference state. Slow solar
mass loss expands the orbits and changes their periods. The Sun's recoil
accounts for the surviving planets. Subsequent perturbations are omitted.
From 10 million years onward the playback controls include the solar timeline.
The calendar repeats the Gregorian rules every 400 years. Its numerical limit
is about 24 trillion years, when days stop being individually representable.
Clock precision and physical meaning fade much earlier.

The **10 bodies** counter tracks objects under mutual gravity. The
[satellite catalog](https://ssd.jpl.nasa.gov/sats/discovery.html) adds
455 orbits to Earth's independently integrated Moon. That gives 456 moons
of the eight planets, including 2 at Mars, 115 at Jupiter, 293 at Saturn,
29 at Uranus and 16 at Neptune. The catalog uses JPL satellite kernels and
Horizons at the reference epoch. Daphnis and S/2009 S 1 use estimated
orbits. Unknown radii appear as markers and estimated radii are labeled.

The catalog contains 4,096 main-belt asteroids, 2,743 Kuiper-region objects,
Eris, Sedna, Gonggong and 22 additional satellite hosts. Two of the extra
hosts are Centaurs with candidate companions. Eleven landmarks
including Ceres and Pluto use [Horizons elements](scripts/update-belts.mjs).
The remaining entries come from [JPL's Small-Body Database](https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html).
The catalog is a sample to keep the offline app small. Marker sizes are illustrative.

Orbitona uses [JPL ephemeris fits](docs/major-moons.md) for 37 moons of
Mars through Neptune, as well as a separate model for Pluto. The remaining
[catalog orbits](src/engine/catalog.ts) use fixed Keplerian elements.
Their positions can drift, especially far from 2026 or for strongly
perturbed moons. Catalog entries do not participate in collisions or add
forces to the integrator. The planetary date checks above apply only to
the ten integrated bodies.

The data is included in the repository. To refresh it, run
`python3 scripts/moons.py`, `node scripts/update-belts.mjs`,
`node scripts/update-belts.mjs --distant`, and
`python3 scripts/planet-epochs.py /path/to/de440s.bsp` with the original
[NAIF kernel](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de440s.bsp).

### The Sun's motion

In the unedited Solar System, the origin is JPL's Solar System barycenter.
Orbitona evaluates the [Sun's DE440s position and velocity](docs/sun-ephemeris.md)
directly from 1850 through 2149. The ten simulated bodies alone omit part
of the mass in JPL's model. To keep the Sun aligned with the ephemeris,
the [engine](src/engine/solarCenter.ts) applies the same position and
velocity correction to all ten bodies. Their relative states stay intact.

The view uses the Sun's true radius. Distance and speed use all three
spatial components, even when looking edge-on. The path connects samples
about a month apart, with labels at January 1 TDB. Near the ends of the
calendar the displayed interval shifts to stay within the available data.
For surface crossings the app solves for the instant when the distance
equals the nominal solar radius of 695,700 km. For example, the barycenter
enters the Sun on March 8, 2027 and exits on February 9, 2033 in this model.
The distance reaches its minimum when the Sun's position and velocity
relative to the barycenter are perpendicular. In that passage the two
centers come within 93,279 km on January 25, 2030. Durations are rounded
to the nearest day. The record starts inside the Sun, so the first graph
begins at **Data start** and shows only the available part of that passage.

After an edit, Orbitona uses the live mass-weighted position and velocity
of the simulated bodies. The path records recent motion relative to that
moving center. Playback in this view advances 20 days per second. The
reference forecast and surface crossing controls return when you restore
the unedited system.

### Planetary centers of mass

The [center calculation](src/engine/barycenters.ts) uses live masses and
positions for Earth and its Moon. For Mars through Neptune, the integrator
tracks each system's center of mass. Orbitona offsets the rendered planet
from that point using the sum of each planet-relative moon vector weighted
by its share of the system mass. The system mass already includes the
moons. For a pair, the denominator uses just the planet and selected moon.
Switching the camera leaves the bodies in the same physical positions.

[JPL satellite models](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/satellites/)
supply gravitational parameters for 2 moons of Mars, 9 of Jupiter, 16 of
Saturn, 6 of Uranus and 7 of Neptune. These include model estimates such
as Puck’s. The 415 other catalog moons have no individual mass assigned
and remain visible. Mercury and Venus have no moons.

In **Planet motion**, the gold dot tracks the planet center and the
turquoise marker tracks the chosen barycenter. The Earth view uses true
scale. For the other planets only the gold displacement is magnified.
The planet itself, the moons and the numerical distances retain their
physical scales. A pair’s orbital guide uses the instantaneous two-body
ellipse. In a multi-moon system the line traces recent motion as the
clock advances. Date jumps clear that trail.

[Reference tests](tests/barycenters.test.mjs) compare modeled offsets with
[JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) on January 1 and
December 18, 2026 TDB. The six January offsets and five December offsets
all agree to within 20 meters. Differences reflect the included moons,
their fitted masses and orbital approximations. These sample checks give
no error bound for other dates.

### Pluto, Charon and other trans-Neptunian companions

The [Pluto model](src/engine/pluto.ts) evaluates the Sun-relative position
of the whole system from DE440 and its internal motion from
[JPL PLU060](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/satellites/plu060.cmt).
It uses geometric positions at the selected TDB date. The heliocentric
ellipse is a guide at the 2026 epoch. In the local view the camera follows
the mass-weighted center of Pluto and Charon. The six-body center also
includes the small moons, so those two centers differ slightly.
Pluto moves about 2,132 km from the pair center, outside its 1,188 km
radius. Charon moves about 17,464 km from it. Paths show one revolution
near the selected date. The meshes share one physical scale. Dots help
locate subpixel moons.

The offline approximation was compared with the original kernel at 438,292
six-hour checkpoints across 1850–2149. Maximum sampled position differences
were under 1 m for Pluto, Charon and the system barycenter and under 0.52 km
for the four smaller moons. These figures describe the compression error.
The underlying JPL predictions have their own uncertainties. Outside the
calendar in edited scenes, local motion continues at mean rates. To rebuild
the series, install NumPy and run `python3 scripts/pluto-series.py /path/to/plu060.bsp`
using [the original kernel](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/satellites/plu060.bsp).

Pluto and Charon use synchronous IAU mean spins. The four smaller moons
use [JPL radii](https://ssd.jpl.nasa.gov/sats/phys_par/) and
[New Horizons axis ratios, spin poles and periods](https://arxiv.org/abs/1604.05366).
Their rotations extrapolate the flyby measurements with arbitrary starting
longitudes. The model omits long-term changes in those spins.

The [December 2026 inventory](docs/tno-sources.md) adds 123 confirmed
companions beyond Pluto and 36 candidates, including two around Centaurs.
Together with Pluto's moons there are 128 confirmed companions in this
section. The app draws 59 of them, including 54 from
[published orbit solutions](docs/mutual-orbits.md). Eleven of these
solutions have ambiguities. Phase errors can grow over time, especially
far from the observation dates. For systems with a known mass fraction,
the primary also moves. Other relative orbits use a stationary primary.
An unavailable diameter leaves a marker. An unavailable orbit leaves the
companion in the catalog with no plotted position.

### Sandbox

The sandbox scenes use softened gravity, velocity Verlet and a playback
clock in model units. The black hole, dust and gravity grid are illustrative.
The engine supports 185 bodies and recycles small bodies first at the limit.

**Galaxy Collision** starts with two unnamed spiral disks. At 1× speed,
watch for the first close pass around 15 seconds and a single remnant
around 58 seconds. Tap either bright nucleus to follow it and see how
fast the separation is changing. A negative radial speed means the cores
are approaching.

Choose **Origins** to follow the 2,048 stellar groups from each disk.
Disk A starts in blue and disk B in orange. Each group keeps its color
as the two disks mix. Pause around **00:00:22** and switch between
**Disk A** and **Disk B** to see where the two tidal tails came from.
The bright cores stay visible. **Starlight** restores the original colors.

The counts show how many groups from each disk are currently more than
30 model units from the nearest core, measured in 3D. Both disks start
inside that distance. Groups can fall back, so the counts can go down.
After the cores merge, both counts use the remaining core. Switching
views leaves the motion unchanged. Saves, shared links and rewind
checkpoints remember the view.

![Two spiral disks at the beginning of Galaxy Collision](docs/galaxy-collision.png)

The disks begin with [trailing spiral arms](https://galaxiesbook.org/chapters/IV-04.-Internal-Evolution-in-Galaxies_3-Spiral-structure.html).
Trace an arm outward and it curves against the spin. The inner stars
orbit faster than the outer stars. Following the [restricted encounter
model of Toomre and Toomre](https://www.giss.nasa.gov/pubs/abs/to03000u.html),
4,096 groups of stars move under the gravity of both galaxies. Their paths
form bridges and tidal tails. The body count tracks the massive cores
and any sandbox objects you add.

The [simulation](src/engine/galaxy.ts) uses softened, extended masses and
an approximate drag during halo overlap. The stellar groups exert no
gravity of their own. The [renderer](src/engine/galaxyField.ts) illustrates
dust and star-forming regions using [M51 as a visual reference](https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-51/).
The encounter uses model units and omits gas dynamics and star formation.
Saves and links include each group's position and velocity, so links for
this scene are longer than for the other presets.

Orbital paths are instantaneous two-body estimates. Trails record actual motion.
The slingshot predicts moving bodies through the first contact using a copy of
the simulation. In dense systems it simplifies interactions between the lightest
bodies. It approximates other bodies' shattering by their combined center of mass.

- [Physics and forecasts](src/engine/physics.ts)
- [Initial conditions and framing](src/engine/presets.ts)
- [Planet and star materials](src/engine/bodyArt.ts), [textures](src/engine/celestialTextures.ts) and [sky](src/engine/sky.ts)
- [Snapshots and history](src/engine/snapshots.ts)
- [Scene controller](src/engine/orbitalEngine.ts) and [audio](src/engine/sound.ts)
- [App](src/App.tsx) and [control panels](src/controls.tsx)

## Keep the tour current

The [tour](src/Guide.tsx) reads the main toolbars in [App](src/App.tsx).
Give each new control an accessible label and a short explanation using
`guide` on `IconButton` or `data-guide` on a plain button. It then appears
in **All controls**. To include it in the short walkthrough too, assign
a unique positive `step` or `data-step` in the desired order. The tour
uses the existing tool hints and scene descriptions in
[controls.tsx](src/controls.tsx).

When behavior changes behind an existing button, update its explanation
in the same edit. **What’s new** compares the previous visit’s labels,
instructions and inclusion in the walkthrough. For changing button labels
like Play and Pause, use `toggleLabel` so temporary states do not count as
updates. The browser test checks that the main toolbars have hints, the
picker covers their visible buttons, and every step works before publishing.

## Publish to GitHub Pages

Every push to `main` starts the [Pages workflow](https://github.com/DoomiestDoom/Orbitona/actions/workflows/pages.yml).
It installs dependencies from the lockfile, runs the unit tests and builds
both editions once. Each `tests/browser/*.test.mjs` file runs on a separate
runner against the same Pages artifact. GitHub Pages publishes that artifact
only after every suite passes.

To redeploy the current `main`, select **Run workflow** on the workflow page.
Check [revision.txt](https://orbitona.com/revision.txt)
for the commit currently served by Pages.

### Support banners and Google AdSense

[adsense.json](adsense.json) holds public IDs only. The build uses
`publisherId` for the [ads.txt declaration](https://orbitona.com/ads.txt)
and verification tags. Empty slots show Orbitona’s own Ko-fi banner without
contacting Google or Ko-fi. The simulator reserves space outside the 3D
viewport, including in experiments and discoveries. Both manual and automatic
screensavers reclaim the entire window. The guide has one inline placement
between the first two experiments. Offline visits, embedded pages, the privacy
page and the standalone edition have no banner.

1. In AdSense, add `orbitona.com` under **Sites**. Choose **Meta tag**,
   [verify the site and request review](https://support.google.com/adsense/answer/7584263).
2. Keep **Auto ads** off. Leave automatic ad experiments and
   [mobile ad size optimization](https://support.google.com/adsense/answer/9139818)
   off to preserve the placement and size limits.
3. Review the [privacy policy](https://orbitona.com/privacy/) against the actual
   site settings. In **Privacy & messaging**, use that URL and publish the
   relevant messages. For Google's [European regulations message](https://support.google.com/adsense/answer/10961068),
   include consent, refusal and manage options. Review the
   [US state options](https://support.google.com/adsense/answer/10961479) too.
4. Once the site is **Ready** and privacy settings are in place,
   [create separate responsive display units](https://support.google.com/adsense/answer/9274025).
   Set `guideSlot` and `simulatorSlot` to the respective quoted numeric
   `data-ad-slot` values and deploy. Clear either slot to restore its house
   banner without losing verification.
5. Confirm the applicable consent and withdrawal links on both pages.
   Never click live ads to test them. After building, run
   `node --test tests/browser/adsense.test.mjs` for a network-isolated check.

Orbitona requests at most one Google ad unit per page load on the official domain.
The simulator uses a 300 × 50 placement on large desktop browser windows
(at least 1366 × 740) with a mouse or trackpad. Follow Google's
[sticky unit rules](https://support.google.com/adsense/answer/10734935)
and review [placement and accidental clicks](https://support.google.com/adsense/answer/1346295)
before activation. Touch screens, modal views, placement tools, Orbit
Challenge, incoming shared simulations and postcards use the local banner.
The guide's inline unit supports 320 × 50, 468 × 60 and 728 × 90.
Blocked or unfilled units revert to the
support link. Waking from screensaver never refreshes an impression.

For a future paid edition, [canShowBanners](src/advertising.ts) gates both
surfaces before layout or ad requests. A response marked with
`<meta name="orbitona-access" content="ad-free">` omits both kinds of banner.
The current static site has no checkout or paid accounts. A payment service
would need to verify purchases and restore access across devices before
setting that flag. Keep personalized responses out of shared and offline
caches and keep payment secrets off the client. Ko-fi tips are independent.

## Verification

```sh
npm test
npm run build
npm run test:browser
```

For a quick check after building, `npm run test:browser:smoke` verifies the
install metadata, postcard previews, orbit playback and discovery search.
Run a single feature with a command such as
`node --test tests/browser/navigation.test.mjs`. The full local command runs
two files at a time. Pages always runs all files, including the smoke tests.

Each browser test runs the standalone file offline in an isolated Chrome or
Chromium session. Set `CHROME_BIN` if the browser is outside your PATH. On
Linux without a display, use `xvfb-run -a npm run test:browser` to enable
local OpenGL rendering. GitHub Actions uses Chrome's SwiftShader renderer.

The suite checks true sizes, planetary readings, lunar distance, date jumps, real
time, fast playback, Pluto and Sedna, catalog search, tap to wake, Slingshot
aiming, orbit completion, rewind, reload persistence and snapshot import.
The unit tests cover
gravity, collisions, the solar ephemeris, catalog orbits, the Figure Eight
forecast and snapshot validation. Milky Way tests check the Galactic orbit,
planetary tracks, star catalog, sky alignment and camera framing. The browser
test also follows a star from the sky into the 3D neighborhood offline.

On a machine with accelerated WebGL and WebGPU, run
`ORBITONA_TEST_HDR=1 npm run test:browser` to also simulate an HDR display,
measure the floating-point output and verify recovery after GPU device loss.
