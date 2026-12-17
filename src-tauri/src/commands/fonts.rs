use std::collections::BTreeMap;
use std::process::Command;
use std::sync::{Mutex, OnceLock};

/// Families are read once per session. Opening Preferencias repeatedly must not
/// spawn fontconfig over and over; `refresh` forces a new scan on demand.
static SYSTEM_FONTS: OnceLock<Mutex<Option<Vec<String>>>> = OnceLock::new();

fn cache() -> &'static Mutex<Option<Vec<String>>> {
    SYSTEM_FONTS.get_or_init(|| Mutex::new(None))
}

#[tauri::command]
pub fn list_system_fonts(refresh: Option<bool>) -> Vec<String> {
    let cache = cache();
    let mut guard = cache
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    if refresh.unwrap_or(false) {
        *guard = None;
    }
    if let Some(fonts) = guard.as_ref() {
        return fonts.clone();
    }

    let fonts = read_fontconfig_families();
    *guard = Some(fonts.clone());
    fonts
}

/// fontconfig is the exact source WebKitGTK uses to resolve `font-family`, so
/// querying it keeps the picker and the rendered result in sync. The command
/// only prints family names (never file paths) and is not user-controlled.
fn read_fontconfig_families() -> Vec<String> {
    let output = match Command::new("fc-list")
        .args(["--format", "%{family}\n"])
        .output()
    {
        Ok(output) if output.status.success() => output,
        Ok(_) | Err(_) => return Vec::new(),
    };

    parse_families(&String::from_utf8_lossy(&output.stdout))
}

/// `fc-list` may repeat a family for every style and expose several localized
/// names comma-separated. Keep one canonical name per case-insensitive family.
fn parse_families(raw: &str) -> Vec<String> {
    let mut by_key: BTreeMap<String, String> = BTreeMap::new();

    for line in raw.lines() {
        for family in line.split(',') {
            let name = family.trim();
            if name.is_empty() || name.contains('\u{fffd}') {
                continue;
            }
            by_key
                .entry(name.to_lowercase())
                .or_insert_with(|| name.to_string());
        }
    }

    by_key.into_values().collect()
}

#[cfg(test)]
mod tests {
    use super::parse_families;

    #[test]
    fn dedupes_sorts_and_flattens_family_lists() {
        let raw = "Noto Sans\nDejaVu Sans,DejaVu Sans Condensed\nnoto sans\n  JetBrains Mono \n\n";
        assert_eq!(
            parse_families(raw),
            vec![
                "DejaVu Sans",
                "DejaVu Sans Condensed",
                "JetBrains Mono",
                "Noto Sans"
            ]
        );
    }

    #[test]
    fn ignores_empty_and_malformed_lines() {
        assert!(parse_families("\n,,\n\u{fffd}\n").is_empty());
    }
}
