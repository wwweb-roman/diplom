const fs = require("fs")
const path = require("path")

const APK_FILENAME = "vitrina-android.apk"

// Где искать APK для скачивания с сайта:
// 1) явный путь ANDROID_APK_PATH (например, G:/AndroidBuild/Vitrina.apk)
// 2) готовая сборка в ANDROID_BUILD_DIR/Vitrina.apk
// 3) backend/downloads/vitrina-android.apk
// 4) результат мобильной сборки в репозитории (mobile/android/app/build/...)
const getApkCandidates = (env = process.env) => {
    const candidates = []
    if (env.ANDROID_APK_PATH) candidates.push(env.ANDROID_APK_PATH)
    if (env.ANDROID_BUILD_DIR) candidates.push(path.join(env.ANDROID_BUILD_DIR, "Vitrina.apk"))

    candidates.push(path.join(__dirname, "..", "downloads", APK_FILENAME))
    candidates.push(
        path.join(__dirname, "..", "..", "mobile", "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk")
    )

    return candidates.map((candidate) => path.resolve(String(candidate)))
}

const findAndroidApk = (env = process.env) => {
    for (const candidate of getApkCandidates(env)) {
        try {
            const stat = fs.statSync(candidate)
            if (stat.isFile() && stat.size > 0) return { path: candidate, size: stat.size }
        } catch {
            // путь не существует или недоступен — проверяем следующий
        }
    }
    return null
}

module.exports = { APK_FILENAME, getApkCandidates, findAndroidApk }
