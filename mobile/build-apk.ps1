# Сборка подписанного release-APK приложения «Витрина» на этом компьютере.
# Использует портативные JDK/Android SDK/Gradle из G:\AndroidBuild (или переменные окружения).
$ErrorActionPreference = "Stop"

$mobileDir = $PSScriptRoot
$frontendDir = Join-Path (Split-Path -Parent $mobileDir) "frontend"
$androidDir = Join-Path $mobileDir "android"
$toolRoot = "G:\AndroidBuild"

if (Test-Path $toolRoot) {
    $env:GRADLE_USER_HOME = Join-Path $toolRoot "gradle-home"
    if (-not $env:JAVA_HOME) {
        $jdkDir = Get-ChildItem (Join-Path $toolRoot "jdk") -Directory -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($jdkDir) { $env:JAVA_HOME = $jdkDir.FullName }
    }
    if (-not $env:ANDROID_HOME) {
        $sdkDir = Join-Path $toolRoot "android-sdk"
        if (Test-Path $sdkDir) {
            $env:ANDROID_HOME = $sdkDir
            $env:ANDROID_SDK_ROOT = $sdkDir
        }
    }
}

if (-not $env:JAVA_HOME -or -not $env:ANDROID_HOME) {
    throw "Не найдены JDK/Android SDK: задайте JAVA_HOME и ANDROID_HOME или разместите их в G:\AndroidBuild"
}

$keystoreProps = Join-Path $androidDir "keystore.properties"
if (-not (Test-Path $keystoreProps)) {
    throw "Нет release-подписи: отсутствует $keystoreProps (скопируйте keystore.properties из G:\AndroidBuild\keystore)"
}

$env:PATH = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:PATH"

Write-Host "1/4 Сборка мобильного фронтенда (build:mobile)..." -ForegroundColor Cyan
Push-Location $frontendDir
try { & npm.cmd run build:mobile } finally { Pop-Location }

Write-Host "2/4 Синхронизация Capacitor..." -ForegroundColor Cyan
Push-Location $mobileDir
try {
    if (-not (Test-Path (Join-Path $mobileDir "node_modules\@capacitor\cli\bin\capacitor"))) {
        & npm.cmd install
    }
    & node "node_modules\@capacitor\cli\bin\capacitor" sync android
} finally { Pop-Location }

Write-Host "3/4 Сборка release-APK (Gradle)..." -ForegroundColor Cyan
Push-Location $androidDir
try { & .\gradlew.bat --no-daemon assembleRelease } finally { Pop-Location }

$apk = Join-Path $androidDir "app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path $apk)) { throw "APK не найден: $apk" }

Write-Host "4/4 Копирование APK..." -ForegroundColor Cyan
if (Test-Path $toolRoot) {
    Copy-Item $apk (Join-Path $toolRoot "Vitrina.apk") -Force
    Copy-Item $apk (Join-Path $toolRoot "Vitrina-release.apk") -Force
}
if (Test-Path "G:\") {
    Copy-Item $apk "G:\Vitrina.apk" -Force
    Copy-Item $apk "G:\Vitrina-release.apk" -Force
}
Get-Item $apk | ForEach-Object { Write-Host "Готово: $($_.FullName) ($([math]::Round($_.Length / 1MB, 2)) МБ)" -ForegroundColor Green }
