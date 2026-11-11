use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

/// Clave pública minisign del publisher de Nodus.
const PUBLIC_KEY: &str = "RWQoFx4W02RNLHeRrz0vazN3+t4rXK6ICVig62A/hg/BeWr/l5YrvKKY";

const SIGNATURE_FILENAME: &str = ".signature.json";

/// Verifica que el plugin en `plugin_dir` está firmado por el publisher
/// y que el contenido no ha sido modificado desde la firma.
pub fn verify_plugin(plugin_dir: &Path) -> Result<(), String> {
    let sig_path = plugin_dir.join(SIGNATURE_FILENAME);
    let sig_text = std::fs::read_to_string(&sig_path)
        .map_err(|_| "missing signature file".to_string())?;

    let sig_json: serde_json::Value = serde_json::from_str(&sig_text)
        .map_err(|_| "invalid signature file".to_string())?;

    let expected_hash = sig_json["sha256"]
        .as_str()
        .ok_or("signature missing sha256")?;
    let signature_b64 = sig_json["signature"]
        .as_str()
        .ok_or("signature missing signature block")?;

    let actual_hash = compute_dir_hash(plugin_dir)?;
    if actual_hash != expected_hash {
        // 🔍 Detalle solo en debug
        #[cfg(debug_assertions)]
        eprintln!(
            "[signature] hash mismatch: expected {}, got {}",
            expected_hash, actual_hash
        );
        return Err("content modified since signing".to_string());
    }

    let pk = minisign_verify::PublicKey::from_base64(PUBLIC_KEY)
        .map_err(|_| "invalid embedded public key".to_string())?;
    let sig = minisign_verify::Signature::decode(signature_b64)
        .map_err(|_| "malformed signature".to_string())?;

    pk.verify(expected_hash.as_bytes(), &sig, true)
        .map_err(|_| "signature verification failed".to_string())?;

    Ok(())
}

/// Calcula el hash determinista del contenido del plugin.
/// Ordena los archivos por path relativo, normaliza separadores a "/",
/// y hashea `path\0contenido\0` por cada archivo.
/// El propio `.signature.json` queda excluido.
pub fn compute_dir_hash(plugin_dir: &Path) -> Result<String, String> {
    let mut entries: Vec<PathBuf> = WalkDir::new(plugin_dir)
        .into_iter()
        .filter_entry(|e| !is_signature_file(e.path()))
        .filter_map(|e| e.ok())
        .filter(|e| e.file_type().is_file())
        .map(|e| e.path().to_path_buf())
        .collect();
    entries.sort();

    let mut hasher = Sha256::new();
    for path in entries {
        let rel = path
            .strip_prefix(plugin_dir)
            .map_err(|e| format!("strip_prefix: {e}"))?
            .to_string_lossy()
            .replace('\\', "/");
        let bytes = std::fs::read(&path)
            .map_err(|e| format!("read {}: {e}", path.display()))?;

        hasher.update(rel.as_bytes());
        hasher.update(b"\0");
        hasher.update(&bytes);
        hasher.update(b"\0");
    }

    Ok(hex::encode(hasher.finalize()))
}

fn is_signature_file(path: &Path) -> bool {
    path.file_name()
        .map(|n| n == SIGNATURE_FILENAME)
        .unwrap_or(false)
}