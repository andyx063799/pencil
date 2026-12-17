use serde::Serialize;
use std::{
    env, fs,
    path::{Path, PathBuf},
    sync::OnceLock,
};

/// What the renderer was actually started with. WebKitGTK reads its
/// compositing switches only when the web process starts, so changing the
/// preference later requires a restart.
static APPLIED_ACCELERATION: OnceLock<bool> = OnceLock::new();

const DISABLE_COMPOSITING_ENV: &str = "WEBKIT_DISABLE_COMPOSITING_MODE";
const POLICY_ENV_KEYS: [&str; 2] = ["PENCIL_GPU_ACCEL", "LOOMVAULT_GPU_ACCEL"];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuDevice {
    pub name: String,
    pub vendor: String,
    pub driver: String,
    pub dedicated: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuInfo {
    pub platform: String,
    pub has_gpu: bool,
    pub has_dedicated_gpu: bool,
    pub has_integrated_gpu: bool,
    pub devices: Vec<GpuDevice>,
    /// `auto`, `enabled` or `disabled`.
    pub policy: String,
    /// What the selected policy wants right now.
    pub acceleration_enabled: bool,
    /// What the current process was launched with.
    pub applied_acceleration: bool,
    pub restart_required: bool,
    pub env_override: Option<String>,
    pub reason: String,
}

#[derive(Debug, Clone)]
struct Detection {
    platform: String,
    has_gpu: bool,
    has_dedicated_gpu: bool,
    has_integrated_gpu: bool,
    devices: Vec<GpuDevice>,
    reason: String,
}

impl Detection {
    fn none(platform: &str, reason: &str) -> Self {
        Self {
            platform: platform.to_string(),
            has_gpu: false,
            has_dedicated_gpu: false,
            has_integrated_gpu: false,
            devices: Vec::new(),
            reason: reason.to_string(),
        }
    }
}

fn vendor_name(vendor_id: &str) -> &'static str {
    match vendor_id.to_ascii_lowercase().as_str() {
        "0x10de" | "10de" => "NVIDIA",
        "0x1002" | "1002" => "AMD",
        "0x8086" | "8086" => "Intel",
        _ => "Otro",
    }
}

fn parse_hex_file(path: &Path) -> Option<String> {
    fs::read_to_string(path)
        .ok()
        .map(|value| value.trim().to_ascii_lowercase())
}

/// Linux exposes the useful PCI facts as tiny text files in sysfs. Reading a
/// handful of them takes a couple of milliseconds and adds no dependencies.
fn is_behind_pci_bridge(device_path: &Path) -> bool {
    let Ok(canonical) = fs::canonicalize(device_path) else {
        return false;
    };
    let mut current = canonical.as_path();
    // Walk up to /sys/devices; every PCI function directory contains a
    // `class` file. A 0x0604xx class means the display device sits behind a
    // PCI-to-PCI bridge, which is how discrete GPUs are attached.
    while let Some(parent) = current.parent() {
        let class_file = parent.join("class");
        if let Some(class) = parse_hex_file(&class_file) {
            let class = class.trim_start_matches("0x");
            if class.starts_with("0604") {
                return true;
            }
        }
        if parent == Path::new("/sys/devices") || parent == Path::new("/") {
            break;
        }
        current = parent;
    }
    false
}

fn vram_bytes(device_path: &Path) -> u64 {
    if let Ok(total) = fs::read_to_string(device_path.join("mem_info_vram_total")) {
        if let Ok(bytes) = total.trim().parse::<u64>() {
            return bytes;
        }
    }
    // Some amdgpu versions expose the attribute through the DRM card link.
    if let Ok(entries) = fs::read_dir(device_path.join("drm")) {
        for entry in entries.flatten() {
            let file = entry.path().join("device/mem_info_vram_total");
            if let Ok(total) = fs::read_to_string(file) {
                if let Ok(bytes) = total.trim().parse::<u64>() {
                    return bytes;
                }
            }
        }
    }
    0
}

fn driver_name(device_path: &Path) -> String {
    fs::read_link(device_path.join("driver"))
        .ok()
        .and_then(|path| {
            path.file_name()
                .map(|name| name.to_string_lossy().to_string())
        })
        .unwrap_or_default()
}

fn detect_linux() -> Detection {
    let Ok(entries) = fs::read_dir("/sys/bus/pci/devices") else {
        return Detection::none("linux", "No se pudo leer sysfs para detectar la GPU");
    };

    let mut devices = Vec::new();
    for entry in entries.flatten() {
        let device_path = entry.path();
        let Some(class) = parse_hex_file(&device_path.join("class")) else {
            continue;
        };
        let class = class.trim_start_matches("0x");
        // 0x0300xx = VGA compatible, 0x0380xx = display controller,
        // 0x0302xx = 3D controller (NVIDIA Optimus style GPUs).
        if !class.starts_with("0300") && !class.starts_with("0302") && !class.starts_with("0380") {
            continue;
        }

        let vendor_id = parse_hex_file(&device_path.join("vendor")).unwrap_or_default();
        let device_id = parse_hex_file(&device_path.join("device")).unwrap_or_default();
        let vendor = vendor_name(&vendor_id);
        let driver = driver_name(&device_path);
        let vram = vram_bytes(&device_path);
        let behind_bridge = is_behind_pci_bridge(&device_path);

        // NVIDIA adds cards as discrete/3D controllers. AMD and Intel ship
        // both integrated and discrete GPUs, so a PCI bridge ancestor or a
        // large dedicated VRAM pool identifies the dedicated part.
        let dedicated = match vendor {
            "NVIDIA" => true,
            "AMD" | "Intel" | "Otro" => behind_bridge || vram >= 1024 * 1024 * 1024,
            _ => false,
        };

        let clean_vendor = vendor_id.trim_start_matches("0x");
        let clean_device = device_id.trim_start_matches("0x");
        let name = if vendor == "Otro" {
            format!("GPU PCI {clean_vendor}:{clean_device}")
        } else {
            format!("{vendor} {clean_vendor}:{clean_device}")
        };

        devices.push(GpuDevice {
            name,
            vendor: vendor.to_string(),
            driver,
            dedicated,
        });
    }

    if devices.is_empty() {
        return Detection::none("linux", "No se detectaron GPUs PCI de salida gráfica");
    }

    let has_dedicated = devices.iter().any(|device| device.dedicated);
    let has_integrated = devices.iter().any(|device| !device.dedicated);
    let reason = if has_dedicated {
        if has_integrated {
            "GPU dedicada detectada junto a una integrada; aceleración por GPU recomendada"
                .to_string()
        } else {
            "GPU dedicada detectada; aceleración por GPU recomendada".to_string()
        }
    } else {
        "Solo se detectó GPU integrada o render por software; se recomienda render por software"
            .to_string()
    };

    Detection {
        platform: "linux".to_string(),
        has_gpu: true,
        has_dedicated_gpu: has_dedicated,
        has_integrated_gpu: has_integrated,
        devices,
        reason,
    }
}

fn detect() -> Detection {
    #[cfg(target_os = "linux")]
    {
        detect_linux()
    }
    #[cfg(not(target_os = "linux"))]
    {
        let platform = env::consts::OS.to_string();
        Detection {
            platform,
            has_gpu: true,
            has_dedicated_gpu: true,
            has_integrated_gpu: false,
            devices: Vec::new(),
            reason: "La política de composición WebKitGTK solo se aplica en Linux".to_string(),
        }
    }
}

fn app_data_dir() -> Option<PathBuf> {
    let identifier = "com.loomvault.desktop";
    #[cfg(target_os = "windows")]
    {
        return env::var_os("APPDATA")
            .map(PathBuf::from)
            .map(|base| base.join(identifier));
    }
    #[cfg(target_os = "macos")]
    {
        return env::var_os("HOME")
            .map(PathBuf::from)
            .map(|home| home.join("Library/Application Support").join(identifier));
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Some(xdg) = env::var_os("XDG_DATA_HOME").filter(|value| !value.is_empty()) {
            return Some(PathBuf::from(xdg).join(identifier));
        }
        return env::var_os("HOME")
            .map(PathBuf::from)
            .map(|home| home.join(".local/share").join(identifier));
    }
    #[allow(unreachable_code)]
    None
}

fn settings_file_path() -> Option<PathBuf> {
    app_data_dir().map(|dir| dir.join("loomvault.json"))
}

fn normalize_policy(raw: &str) -> Option<&'static str> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "auto" | "automatic" | "automatico" | "automático" => Some("auto"),
        "enabled" | "on" | "true" | "1" | "activada" => Some("enabled"),
        "disabled" | "off" | "false" | "0" | "desactivada" => Some("disabled"),
        _ => None,
    }
}

fn read_policy_from_disk() -> String {
    let Some(path) = settings_file_path() else {
        return "auto".to_string();
    };
    let Ok(raw) = fs::read_to_string(path) else {
        return "auto".to_string();
    };
    let Ok(json) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return "auto".to_string();
    };
    json.get("loomvault_settings")
        .and_then(|settings| settings.get("gpuAcceleration"))
        .and_then(|value| value.as_str())
        .and_then(normalize_policy)
        .unwrap_or("auto")
        .to_string()
}

fn env_override() -> Option<bool> {
    for key in POLICY_ENV_KEYS {
        if let Ok(raw) = env::var(key) {
            if let Some(policy) = normalize_policy(&raw) {
                return match policy {
                    "enabled" => Some(true),
                    "disabled" => Some(false),
                    _ => None,
                };
            }
        }
    }
    None
}

/// Decide whether WebKitGTK should keep its GPU compositor enabled.
fn resolve(
    detection: &Detection,
    requested_policy: &str,
) -> (String, bool, Option<String>, String) {
    let policy = normalize_policy(requested_policy)
        .unwrap_or("auto")
        .to_string();

    if let Some(forced) = env_override() {
        let reason = if forced {
            "Forzada por variable de entorno".to_string()
        } else {
            "Desactivada por variable de entorno".to_string()
        };
        return (policy, forced, Some(forced.to_string()), reason);
    }

    let enabled = match policy.as_str() {
        "enabled" => true,
        "disabled" => false,
        _ => detection.has_dedicated_gpu,
    };
    let reason = match policy.as_str() {
        "enabled" => "Aceleración GPU activada manualmente en Preferencias".to_string(),
        "disabled" => "Render por software activado manualmente en Preferencias".to_string(),
        _ => detection.reason.clone(),
    };
    (policy, enabled, None, reason)
}

/// Apply the startup GPU policy before Tauri creates its WebKitGTK window.
pub fn apply_startup_policy() {
    let detection = detect();
    let (_, enabled, _, _) = resolve(&detection, &read_policy_from_disk());

    #[cfg(target_os = "linux")]
    {
        // On a machine with a discrete GPU WebKitGTK already accelerates by
        // default, so we never force extra switches. On integrated-only
        // machines the compositor is disabled to avoid slow software GL paths.
        if !enabled {
            env::set_var(DISABLE_COMPOSITING_ENV, "1");
        }
    }

    let _ = APPLIED_ACCELERATION.set(enabled);
}

#[tauri::command]
pub fn get_gpu_info(policy: Option<String>) -> GpuInfo {
    let detection = detect();
    let requested = policy.unwrap_or_else(read_policy_from_disk);
    let (effective_policy, enabled, env_forced, reason) = resolve(&detection, &requested);

    let applied = APPLIED_ACCELERATION.get().copied().unwrap_or(enabled);
    let restart_required = cfg!(target_os = "linux") && applied != enabled;

    GpuInfo {
        platform: detection.platform,
        has_gpu: detection.has_gpu,
        has_dedicated_gpu: detection.has_dedicated_gpu,
        has_integrated_gpu: detection.has_integrated_gpu,
        devices: detection.devices,
        policy: effective_policy,
        acceleration_enabled: enabled,
        applied_acceleration: applied,
        restart_required,
        env_override: env_forced,
        reason,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn auto_policy_uses_gpu_only_with_discrete_device() {
        let with_dgpu = Detection {
            platform: "linux".to_string(),
            has_gpu: true,
            has_dedicated_gpu: true,
            has_integrated_gpu: true,
            devices: vec![],
            reason: "test".to_string(),
        };
        assert!(resolve(&with_dgpu, "auto").1);
        assert!(!resolve(&with_dgpu, "disabled").1);
        assert!(resolve(&with_dgpu, "enabled").1);

        let igpu_only = Detection {
            has_dedicated_gpu: false,
            reason: "test".to_string(),
            ..with_dgpu
        };
        assert!(!resolve(&igpu_only, "auto").1);
        assert!(resolve(&igpu_only, "enabled").1);
    }
}
