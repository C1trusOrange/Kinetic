//! Steamworks for the KINETIC desktop shell: a Node addon loaded by desktop/steam.js in the Electron main process
//! (built by native/steam/build.js to desktop/native/kinetic_steam.node, next to steam_api64.dll).
//!
//! Every function runs on the JS thread that loaded the addon; the Steam client lives in a thread-local, so there is
//! no locking. Functions that need Steam throw "Steam is not initialized" before `init` succeeds. Steam IDs cross as
//! decimal strings (a u64 does not fit a JS number).

use napi::bindgen_prelude::*;
use napi_derive::napi;
use std::cell::RefCell;
use std::ffi::CString;
use steamworks::{AppId, Client};
use steamworks_sys as sys;

thread_local! {
    static CLIENT: RefCell<Option<Client>> = const { RefCell::new(None) };
}

fn with_client<T>(f: impl FnOnce(&Client) -> T) -> Result<T> {
    CLIENT.with(|c| match c.borrow().as_ref() {
        Some(client) => Ok(f(client)),
        None => Err(Error::from_reason("Steam is not initialized")),
    })
}

fn c_name(name: &str) -> Result<CString> {
    CString::new(name).map_err(|_| Error::from_reason("name contains a NUL byte"))
}

#[napi(object)]
pub struct InitInfo {
    pub app_id: u32,
    pub steam_id: String,
    pub name: String,
    pub language: String,
}

/// True when the game was started outside Steam and Steam is relaunching it: quit right away. False when it was
/// launched by Steam, when steam_appid.txt / the SteamAppId variable is set, or for App 480. Call before `init`.
#[napi]
pub fn restart_app_if_necessary(app_id: u32) -> bool {
    steamworks::restart_app_if_necessary(AppId(app_id))
}

/// Connect to the running Steam client as `app_id`. Throws with Steam's reason when Steam is not running, the user
/// does not own the app, etc. A second call while initialized returns the same info.
#[napi]
pub fn init(app_id: u32) -> Result<InitInfo> {
    let initialized = CLIENT.with(|c| c.borrow().is_some());
    if !initialized {
        let client = Client::init_app(AppId(app_id)).map_err(|e| Error::from_reason(e.to_string()))?;
        CLIENT.with(|c| *c.borrow_mut() = Some(client));
    }
    with_client(|client| InitInfo {
        app_id: client.utils().app_id().0,
        steam_id: client.user().steam_id().raw().to_string(),
        name: client.friends().name(),
        language: client.apps().current_game_language(),
    })
}

#[napi]
pub fn is_ready() -> bool {
    CLIENT.with(|c| c.borrow().is_some())
}

/// Dispatch Steam callbacks; call often (the shell does it on a timer).
#[napi]
pub fn run_callbacks() {
    CLIENT.with(|c| {
        if let Some(client) = c.borrow().as_ref() {
            client.run_callbacks();
        }
    });
}

/// Disconnect from Steam (the API shuts down when the last handle goes).
#[napi]
pub fn shutdown() {
    CLIENT.with(|c| *c.borrow_mut() = None);
}

// ------------------------------------------------------------------------------------------- achievements and stats

/// API names of every achievement the app defines in Steamworks.
#[napi]
pub fn achievement_names() -> Result<Vec<String>> {
    with_client(|client| client.user_stats().get_achievement_names().unwrap_or_default())
}

/// Whether the achievement is unlocked; null when the app does not define it.
#[napi]
pub fn achievement_state(name: String) -> Result<Option<bool>> {
    with_client(|client| client.user_stats().achievement(&name).get().ok())
}

/// Unlock locally; it reaches Steam (and shows the toast) on the next `storeStats`. False when undefined.
#[napi]
pub fn unlock_achievement(name: String) -> Result<bool> {
    with_client(|client| client.user_stats().achievement(&name).set().is_ok())
}

/// Lock it again (development only). False when undefined.
#[napi]
pub fn clear_achievement(name: String) -> Result<bool> {
    with_client(|client| client.user_stats().achievement(&name).clear().is_ok())
}

/// Show Steam's "progress" toast (e.g. 50 / 100). Does not unlock.
#[napi]
pub fn indicate_achievement_progress(name: String, current: u32, max: u32) -> Result<bool> {
    let name = c_name(&name)?;
    with_client(|_| unsafe {
        sys::SteamAPI_ISteamUserStats_IndicateAchievementProgress(sys::SteamAPI_SteamUserStats_v013(), name.as_ptr(), current, max)
    })
}

/// An INT stat; null when the app does not define it.
#[napi]
pub fn get_stat_int(name: String) -> Result<Option<i32>> {
    with_client(|client| client.user_stats().get_stat_i32(&name).ok())
}

/// Set an INT stat locally (sent on the next `storeStats`). False when undefined or refused (e.g. decreasing an
/// increment-only stat).
#[napi]
pub fn set_stat_int(name: String, value: i32) -> Result<bool> {
    with_client(|client| client.user_stats().set_stat_i32(&name, value).is_ok())
}

/// Send changed stats and achievements to Steam (rate-limited by Steam: call at match end / after an unlock).
#[napi]
pub fn store_stats() -> Result<bool> {
    with_client(|client| client.user_stats().store_stats().is_ok())
}

// ------------------------------------------------------------------------------------------- overlay

/// Open a Steam overlay dialog: "friends", "community", "players", "settings", "officialgamegroup", "stats",
/// "achievements".
#[napi]
pub fn activate_overlay(dialog: String) -> Result<()> {
    let dialog = c_name(&dialog)?;
    with_client(|_| unsafe { sys::SteamAPI_ISteamFriends_ActivateGameOverlay(sys::SteamAPI_SteamFriends_v018(), dialog.as_ptr()) })
}

/// Whether the Steam overlay is enabled and hooked into this process.
#[napi]
pub fn overlay_enabled() -> Result<bool> {
    with_client(|_| unsafe { sys::SteamAPI_ISteamUtils_IsOverlayEnabled(sys::SteamAPI_SteamUtils_v010()) })
}
