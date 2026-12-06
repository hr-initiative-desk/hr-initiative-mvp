// Sprig on the desktop: one see-through, frameless, always-on-top window that shows the desk's /sprig/desktop page.
// Everything Sprig knows comes from that page (counts only, never a card title); this shell holds no data and no secrets.
// The page may call only the window permissions in capabilities/main.json (size, place, drag, close) and open links
// in the person's own browser.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Manager, PhysicalPosition};

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            // She opens in the bottom right corner of the screen, clear of the taskbar or Dock, like a desk buddy.
            if let Some(win) = app.get_webview_window("main") {
                // The size from tauri.conf.json (300 by 270): outer_size is not settled yet on every system at setup.
                if let Ok(Some(mon)) = win.current_monitor() {
                    let scale = mon.scale_factor();
                    let (w, h) = ((300.0 * scale) as i32, (270.0 * scale) as i32);
                    let (mx, my) = (mon.position().x, mon.position().y);
                    let (mw, mh) = (mon.size().width as i32, mon.size().height as i32);
                    let x = mx + mw - w - (24.0 * scale) as i32;
                    let y = my + mh - h - (96.0 * scale) as i32;
                    let _ = win.set_position(PhysicalPosition::new(x.max(mx), y.max(my)));
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Sprig could not start");
}
