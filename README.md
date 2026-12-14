# Jetping

Jettyrudra is an original little armored courier. Set a reminder and Jettyrudra flies in, lands, stands up beside the message and takes off when you respond. Try **Preview reminder** to see the full motion immediately.

![Jettyrudra landing beside a desktop reminder](art/preview.webp)

The project contains a public web app, a desktop companion, and the Blender source for the original character. All runtime artwork and fonts are bundled. The website uses plain HTML, CSS and JavaScript, with no production npm dependencies.

## 1. Publish the website

1. Extract the ZIP. Open the folder that contains `package.json`, `vercel.json`, `public` and `desktop`.
2. Create a GitHub repository and commit the **contents** of this folder. Include the hidden `.github/workflows/desktop.yml` file for desktop releases. GitHub Desktop or the commands below will include it. Check the repository root for `vercel.json`. Uploading just the ZIP will not deploy the project.
3. In [Vercel](https://vercel.com/new), import the GitHub repository. Use the project root and the **Other** preset. The included configuration runs `node scripts/build.mjs` and serves `dist`. No API keys, database or environment variables are required for reminders.
4. Select **Deploy**. Open the public HTTPS production link directly and test it in a normal browser window. Check that visitors can open it while signed out.
5. Click **Preview reminder**. Then select **Drink water → Custom → 1 minute → Set reminder**. Try **Enable alerts** and **Float Jettyrudra** separately. Check Done, Snooze and the Completed list.

### Optional Git commands for a new, empty repository

Open the extracted folder in VS Code, then open a terminal there. Replace YOUR-NAME and YOUR-REPO with your GitHub account and repository name. These commands assume that Git is installed and you created an empty repository.

```sh
git init
git add .
git commit -m "Add Jetping reminder companion"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/YOUR-REPO.git
git push -u origin main
```

## 2. Choose how Jettyrudra appears

| Mode | What visitors get | What must stay open |
| --- | --- | --- |
| Web page | Animated reminder, chime and optional system notification | The page or installed web app |
| Float Jettyrudra | A small, always-on-top browser window that shows the next reminder, Jettyrudra and the action buttons | The original tab and floating window in a browser with Document Picture-in-Picture |
| Desktop companion | A transparent, frameless overlay above ordinary windows on the active display | The companion running on the device |

The browser requires a direct user click to open a floating window. Notification permission only enables system notifications. A normal website cannot silently draw a transparent pet over arbitrary apps. The small window works on supported desktop browsers such as recent Chrome and Edge. Other browsers keep the in-page experience.

The web app stores data per browser profile and origin. Browser timers may be delayed, especially on phones or in inactive tabs. Closing the tab stops web scheduling. The service worker supports offline loading after a successful visit and notification clicks. There is no push server, background web scheduler or device wake-up. Upon reopening, missed reminders appear for review. Use a device alarm for anything time-critical.

### Reminder controls

- Choose a delay or **At time** for a local date and time. Custom delays take minutes, hours or days.
- Repeat by interval, day, weekday or week. For weekdays, pick a weekday for the first alert. Calendar repeats use the device’s local clock. Fixed intervals use elapsed time.
- **Done** records the completion and advances recurring tasks to the next future occurrence. Snooze delays this occurrence for five minutes and preserves the original repeat cadence.
- The close button hides the card. The reminder stays in the list until you respond. Simultaneous reminders appear in order.
- Pause prevents delivery. Resuming before the scheduled time preserves it. An overdue one-time reminder uses the delay remaining at pause. Recurring reminders advance to the next occurrence.
- Select the sliders icon for reduced motion, sound and data transfer. Browser audio may require a click after reload. Up to 250 active tasks and the last 100 completions are retained.
- No reminder text is sent to a Jetping server. Anyone using the same local browser profile can see its data. Clearing site data removes reminders. System notifications may display text on the lock screen.

## 3. Make desktop downloads available

The website works independently. This step adds downloadable builds for the transparent desktop effect.

1. Use a public GitHub repository for public downloads. On GitHub open **Actions → Build desktop apps → Run workflow** on the default branch. For the first release use `v1.0.0`.
2. The workflow builds Windows x64 EXE, macOS Intel and Apple silicon DMG files, and Linux x64 AppImage on separate runners. It creates a **draft** GitHub release. If organization settings restrict release creation, the build artifacts remain available on the workflow page.
3. Review and test each supported platform, then open **Releases** and publish the draft when ready. The workflow creates unsigned builds. Operating systems may flag or block unsigned apps. For public distribution, configure [code signing](https://www.electron.build/code-signing) and, on macOS, notarization. Update the workflow’s signing configuration and release notes when doing that. Keep signing keys in protected CI secrets.
4. Visitors choose **Desktop app → Check desktop releases** on the website. Vercel supplies the repository name for GitHub imports when system environment variables are exposed. To set the link explicitly, set `JETPING_REPO` to `owner/repository` under the Vercel project's environment variables and redeploy. Use `off` to disable the link. Never set this value to a token.
5. Open the companion and create a task there. On Windows and macOS the window hides to the tray or menu bar when available. On Linux minimize the main window to keep the app running. Quitting stops scheduling. Windows on protected desktops, exclusive full-screen applications and some Linux window managers may not display overlays.

To move existing tasks, use **Settings → Export reminders** in the browser, followed by **Settings → Import file** in the companion. The JSON file contains readable reminder text. Keep it private. Only active reminders transfer. After checking the import, pause or delete the originals to avoid duplicate alerts. Copies run independently.

For a later desktop release, bump the version under `desktop` with `npm version patch --no-git-tag-version`, commit both package files and choose a matching new tag in Actions. Web updates deploy separately through GitHub and Vercel.

## Local development

Use Node.js 24 LTS. In the project root, run the following commands. The website has no install step.

```sh
npm test
npm run build
npm start -- --dist
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Use Ctrl+C to stop. The server binds only to loopback. For quick edits, `npm start` serves `public`. Close all tabs or clear the development site's service worker cache if an old build remains visible. Production builds hash the files to version the cache.

To run the desktop app, open a separate terminal in the project root.

```sh
cd desktop
npm ci
npm start
```

The first start downloads Electron. To package for the current operating system, run `npm run dist` inside `desktop`. The output is in `desktop/dist`. Do not commit node_modules, installers or build folders. Local edits to the website are shared by the desktop source. Rebuild installers to include changes.

## Source map

| File or directory | Purpose |
| --- | --- |
| `public/index.html`, `public/style.css` | Responsive UI, illustrated landing scene and reminder card |
| `public/js/app.js` | Form, storage, notification permission, chimes, tab coordination and floating window |
| `public/js/schedule.js` | Date arithmetic, snooze, completion, repeat logic and import validation |
| `public/js/flight.js` | Timed 3D poses, jet exhaust, impact sparks and action buttons |
| `public/assets` | Robot portrait, motion atlas, original vector art, Plus Jakarta Sans and its OFL license |
| `desktop` | Electron shell, local asset protocol, sandboxed preload bridges, tray and overlay |
| `art/jet.py`, `art/pack.py` | Editable 3D model, camera, materials, rig, animation poses and WebP packaging |
| `scripts`, `tests` | Production build, local server and dependency-free scheduler tests |

### Rebuild Jettyrudra’s artwork only if you change the model

Deployment uses the included images. To generate them again, use Blender 4.3 with Cycles and Python with Pillow. Run the following in Bash from the project root. The first command renders the high-resolution hovering pose. Frames 40–46 intentionally hold frame 39, so the packing script skips them.

```bash
blender -b -P art/jet.py -- "$PWD/art/frames" 1100 104 -1
blender -b -P art/jet.py -- "$PWD/art/frames" 448 28 {0..39} {47..61}
python -m pip install Pillow
python art/pack.py art/frames
npm run build
```

Keep the generated `public/js/nozzles.js` with the atlas. The flight renderer uses those projected boot coordinates to align the jet trails.

### Platform references

- [Document Picture-in-Picture](https://developer.chrome.com/docs/web-platform/document-picture-in-picture)
- [Notifications](https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API) and [background timers](https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout#timeouts_in_inactive_tabs)
- [Vercel Git integration](https://vercel.com/docs/git/vercel-for-github) and [system variables](https://vercel.com/docs/environment-variables/system-environment-variables)
- [Electron custom window styles](https://www.electronjs.org/docs/latest/tutorial/custom-window-styles)
