<p align="center"><img src="../../docs/media/sprig-desktop/sprig-icon.png" width="120" alt="Sprig, a folder with a sprout, smiling"></p>

**[Download the latest Sprig](https://github.com/hr-initiative-desk/hr-initiative-mvp/releases/latest)**

## Sprig, your HR desk buddy, on your desktop

Sprig floats over every app on your screen: no window around her, always on top. She shows how many things need your yes (counts only, never titles), takes a note to the desk that waits for a person's approval, and opens the Live Room in one click.

![Sprig floating over the HR Initiative Desk](../../docs/media/sprig-desktop/sprig-floating.png)

Press her for the menu:

![Sprig's menu: Join the Live Room, Note to the desk, Needs your yes, AI help, Quiet mode](../../docs/media/sprig-desktop/sprig-menu.png)

### Download

| Your computer | File | First open |
|---|---|---|
| Mac (Apple silicon and Intel) | `Sprig_*_universal.dmg` | Drag Sprig to Applications. macOS says it cannot check the developer: open System Settings, Privacy and Security, press **Open Anyway**. |
| Windows | `Sprig_*_x64-setup.exe` or `.msi` | If SmartScreen appears, press **More info**, then **Run anyway**. |
| Linux | `.AppImage` (make it executable), `.deb` or `.rpm` | Nothing extra. |

The extra step on Mac and Windows is because this build is not code signed yet.

### Use her

- Drag Sprig anywhere. Press her for the menu. Close Sprig from her menu.
- She opens on the **demo desk** (sample data on your computer). Press **Sign in for live sync** to connect her to your team's real desk.
- Links open in your browser on the same demo desk, so the counts match.

**Prefer no download?** Open [hr-initiative-mvp.vercel.app/sprig?demo=1](https://hr-initiative-mvp.vercel.app/sprig?demo=1) in Chrome or Edge and press **Float on top**, or **Install Sprig** to add her to your apps.

### For builders

Tauri 2 shell around `https://hr-initiative-mvp.vercel.app/sprig/desktop` (`src/components/desk/SprigApp.tsx`). `npm ci && npx tauri dev` here. Bump `version` in `src-tauri/tauri.conf.json`, `package.json` and `Cargo.toml` and push: `.github/workflows/sprig-desktop.yml` builds every platform into release `sprig-v<version>`.
