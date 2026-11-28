//! One running copy per Windows session. A second launch passes its folder to the first and exits.
use std::{
    fs,
    path::Path,
    sync::atomic::{AtomicIsize, Ordering},
};

#[link(name = "kernel32")]
extern "system" {
    fn CreateMutexW(security: *const u8, owner: i32, name: *const u16) -> isize;
    fn CreateEventW(security: *const u8, manual: i32, set: i32, name: *const u16) -> isize;
    fn SetEvent(h: isize) -> i32;
    fn WaitForSingleObject(h: isize, ms: u32) -> u32;
    fn CloseHandle(h: isize) -> i32;
    fn GetLastError() -> u32;
}
#[link(name = "user32")]
extern "system" {
    fn AllowSetForegroundWindow(pid: u32) -> i32;
}
const ACCESS_DENIED: u32 = 5;
const ALREADY_EXISTS: u32 = 183;

static LOCK: AtomicIsize = AtomicIsize::new(0);

/// Held by the first copy.
pub struct First {
    event: isize,
}

/// None: another copy is running. It has been told to show its window and open `folder`.
pub fn claim(name: &str, handoff: &Path, folder: Option<&str>) -> Option<First> {
    let wide = |s: String| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
    // the event comes first, so whoever finds the lock taken knows the first copy already holds the event
    let event = unsafe { CreateEventW(std::ptr::null(), 0, 0, wide(format!("Local\\{name}.show")).as_ptr()) };
    let lock = unsafe { CreateMutexW(std::ptr::null(), 0, wide(format!("Local\\{name}.lock")).as_ptr()) };
    let error = unsafe { GetLastError() };
    let taken = if lock == 0 { error == ACCESS_DENIED } else { error == ALREADY_EXISTS };
    if !taken {
        let _ = fs::remove_file(handoff);
        LOCK.store(lock, Ordering::SeqCst);
        return Some(First { event });
    }
    match folder {
        Some(f) => drop(fs::write(handoff, f)),
        None => drop(fs::remove_file(handoff)),
    }
    unsafe {
        AllowSetForegroundWindow(u32::MAX); // this launch may take the foreground; pass that on
        SetEvent(event);
        CloseHandle(event);
        CloseHandle(lock);
    }
    None
}

impl First {
    /// Blocks until another launch. Some(folder) names what it asked to open; None means waiting failed.
    // shortcut: a folder sent while the first window is still loading is dropped; queue it if that happens in use
    pub fn wait(&self, handoff: &Path) -> Option<Option<String>> {
        if unsafe { WaitForSingleObject(self.event, u32::MAX) } != 0 {
            return None;
        }
        let asked = fs::read_to_string(handoff).ok();
        let _ = fs::remove_file(handoff);
        // the file sits in a user-writable folder, so check it like any other input
        Some(asked.filter(|p| Path::new(p).is_absolute() && Path::new(p).is_dir()))
    }
}

/// Lets a replacement start while this copy is still closing (used by Install).
pub fn release() {
    let lock = LOCK.swap(0, Ordering::SeqCst);
    if lock != 0 {
        unsafe { CloseHandle(lock) };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_second_launch_hands_over_its_folder() {
        let name = format!("lighten-single-test-{}", std::process::id());
        let handoff = std::env::temp_dir().join(&name);
        let folder = std::env::temp_dir().to_string_lossy().to_string();
        let first = claim(&name, &handoff, None).expect("nothing else holds the name");
        assert!(claim(&name, &handoff, Some(&folder)).is_none());
        assert_eq!(first.wait(&handoff), Some(Some(folder)));
        assert!(claim(&name, &handoff, Some("not a folder")).is_none());
        assert_eq!(first.wait(&handoff), Some(None));
        release();
        assert!(claim(&name, &handoff, None).is_some());
        release();
    }
}
