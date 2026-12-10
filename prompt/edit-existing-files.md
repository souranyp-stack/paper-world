This folder is the final, verified build of The Christmas Paper World. It is an interactive 3D papercraft Christmas village made of plain ES modules (`index.html`, `style.css`, `src/*.js`) on three.js 0.170 and GSAP 3.12.5 from jsDelivr. There is no build step and there are no asset files. A blank sheet prints its template and folds up into the village over 28 seconds on one GSAP timeline. After that it can be orbited, clicked, walked through in first person and rewound.

Use these files as the source of truth. Do not rewrite, reformat, re-indent or "clean up" any part of them. Do not change any timing, layout position, colour, spring preset, camera key or shader constant unless I ask. Every piece of build state is a pure function of the build time T, so keep it that way: never accumulate build state from frame to frame.

Serve the folder with `python3 -m http.server 8765`, then open http://localhost:8765/?mute&t=28 to confirm it runs. It should show no console errors and a wide view of the finished village at dusk, with the dock at the bottom. Check every change muted (`?mute`), and use `?t=N` to look at any moment of the build.

Then [describe the one change you want]. After the change, take before and after screenshots at the same `?t=`, check the console, and commit with an imperative subject and a body that explains what changed and why.
