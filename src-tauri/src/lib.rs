#[tauri::command]
fn backup_db(app: tauri::AppHandle, destination_path: String) -> Result<(), String> {
    use tauri::Manager;
    
    let db_path = if let Ok(mut path) = app.path().app_data_dir() {
        path.push("payroll.db");
        if path.exists() { Some(path) } else { None }
    } else { None }
    .or_else(|| {
        if let Ok(mut path) = app.path().app_local_data_dir() {
            path.push("payroll.db");
            if path.exists() { Some(path) } else { None }
        } else { None }
    })
    .or_else(|| {
        if let Ok(mut path) = app.path().app_config_dir() {
            path.push("payroll.db");
            if path.exists() { Some(path) } else { None }
        } else { None }
    });

    if let Some(path) = db_path {
        std::fs::copy(&path, &destination_path).map_err(|e| e.to_string())?;
        Ok(())
    } else {
        Err("Could not find payroll.db".into())
    }
}

#[tauri::command]
fn restore_db(app: tauri::AppHandle, source_path: String) -> Result<(), String> {
    use tauri::Manager;
    let db_path = if let Ok(mut path) = app.path().app_data_dir() {
        path.push("payroll.db");
        if path.exists() { Some(path) } else { None }
    } else { None }
    .or_else(|| {
        if let Ok(mut path) = app.path().app_local_data_dir() {
            path.push("payroll.db");
            if path.exists() { Some(path) } else { None }
        } else { None }
    })
    .or_else(|| {
        if let Ok(mut path) = app.path().app_config_dir() {
            path.push("payroll.db");
            if path.exists() { Some(path) } else { None }
        } else { None }
    });

    let final_path = match db_path {
        Some(p) => p,
        None => {
            let mut p = app.path().app_data_dir().map_err(|e| e.to_string())?;
            p.push("payroll.db");
            p
        }
    };

    std::fs::copy(&source_path, &final_path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn get_db_path(app: tauri::AppHandle) -> Result<String, String> {
    use tauri::Manager;
    let db_path = if let Ok(mut path) = app.path().app_data_dir() {
        path.push("payroll.db");
        if path.exists() { Some(path) } else { None }
    } else { None }
    .or_else(|| {
        if let Ok(mut path) = app.path().app_local_data_dir() {
            path.push("payroll.db");
            if path.exists() { Some(path) } else { None }
        } else { None }
    })
    .or_else(|| {
        if let Ok(mut path) = app.path().app_config_dir() {
            path.push("payroll.db");
            if path.exists() { Some(path) } else { None }
        } else { None }
    });

    if let Some(path) = db_path {
        Ok(path.to_string_lossy().to_string())
    } else {
        Err("Database not found".into())
    }
}

#[tauri::command]
fn open_db_folder(app: tauri::AppHandle) -> Result<(), String> {
    use tauri::Manager;
    let db_path = if let Ok(mut path) = app.path().app_data_dir() {
        path.push("payroll.db");
        if path.exists() { Some(path) } else { None }
    } else { None }
    .or_else(|| {
        if let Ok(mut path) = app.path().app_local_data_dir() {
            path.push("payroll.db");
            if path.exists() { Some(path) } else { None }
        } else { None }
    })
    .or_else(|| {
        if let Ok(mut path) = app.path().app_config_dir() {
            path.push("payroll.db");
            if path.exists() { Some(path) } else { None }
        } else { None }
    });

    if let Some(path) = db_path {
        #[cfg(target_os = "windows")]
        {
            if let Some(dir) = path.parent() {
                std::process::Command::new("explorer")
                    .arg(dir.as_os_str())
                    .spawn()
                    .map_err(|e| e.to_string())?;
            }
        }
        #[cfg(target_os = "macos")]
        {
            std::process::Command::new("open")
                .arg("-R")
                .arg(path.as_os_str())
                .spawn()
                .map_err(|e| e.to_string())?;
        }
        #[cfg(target_os = "linux")]
        {
            if let Some(dir) = path.parent() {
                std::process::Command::new("xdg-open")
                    .arg(dir.as_os_str())
                    .spawn()
                    .map_err(|e| e.to_string())?;
            }
        }
        Ok(())
    } else {
        Err("Database not found".into())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![backup_db, restore_db, get_db_path, open_db_folder])
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
