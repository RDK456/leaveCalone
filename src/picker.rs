//! The Windows "Select folder" dialog.
use windows::core::HSTRING;
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED};
use windows::Win32::UI::Shell::{FileOpenDialog, IFileOpenDialog, IShellItem, SHCreateItemFromParsingName, FOS_FORCEFILESYSTEM, FOS_PICKFOLDERS, SIGDN_FILESYSPATH};

/// Shows the dialog over window `owner`, opened at `start` when that exists. `None` when cancelled.
fn show(owner: isize, start: &str) -> windows::core::Result<Option<String>> {
    // SAFETY: plain COM calls on the thread that just entered its own apartment; the returned text is freed once.
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()?;
        let dialog: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
        dialog.SetOptions(dialog.GetOptions()? | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM)?;
        if let Ok(folder) = SHCreateItemFromParsingName::<_, _, IShellItem>(&HSTRING::from(start), None) {
            let _ = dialog.SetFolder(&folder);
        }
        if dialog.Show(Some(HWND(owner as _))).is_err() {
            return Ok(None);
        }
        let path = dialog.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
        let text = path.to_string().ok();
        CoTaskMemFree(Some(path.0 as _));
        Ok(text)
    }
}

#[tauri::command]
pub async fn pick_folder(window: tauri::WebviewWindow, start: String) -> Result<Option<String>, String> {
    let owner = window.hwnd().map_err(|e| e.to_string())?.0 as isize;
    // its own thread: the dialog needs a single-threaded apartment and blocks until closed
    super::blocking(move || std::thread::spawn(move || show(owner, &start).map_err(|e| e.to_string())).join().unwrap_or_else(|_| Err("The folder picker failed".into()))).await?
}
