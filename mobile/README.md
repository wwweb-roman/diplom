# Мобильное приложение «Витрина» (Android, Capacitor)

Android-приложение упаковывает мобильную версию магазина в нативный WebView через Capacitor 7.

- **Package ID:** `ru.diplom.vitrina`
- **Название:** Витрина
- **Версия:** 1.0 (versionCode 1)
- **Android:** minSdk 23 (Android 6.0), target/compile SDK 35 (Android 15)
- **Иконка и splash:** фирменные (зелёный `#0E5C44`, сумка, жёлтая точка), сгенерированы из `assets/logo.svg`
- **Разрешения:** только `INTERNET`

## Готовый APK

На этом компьютере диска `D:` нет, поэтому инструменты и APK лежат на диске `G:`:

- `G:\AndroidBuild\Vitrina.apk` — установочный файл (debug-подпись, ~5,9 МБ)
- `G:\Vitrina.apk` — копия для удобства
- `G:\AndroidBuild\` — портативные JDK 21, Android SDK (platform-tools, android-35, build-tools 35.0.0) и кэш Gradle

APK подписан стандартным debug-ключом Android — подходит для установки на телефон и демонстрации (включите «Установка из неизвестных источников»). Для Google Play нужна release-подпись своим keystore.

## Как приложение подключается к магазину

Приложение открывает мобильный фронтенд по адресу из `capacitor.config.json`:

- фронтенд: `http://192.168.1.101:5173`
- backend API: `http://192.168.1.101:3000` (зашит при сборке из `frontend/.env.mobile`)

Поэтому для работы APK телефон и компьютер должны быть в одной Wi-Fi-сети, а на компьютере должны быть запущены PostgreSQL, backend и preview-сервер фронтенда:

```powershell
# 1. Backend (в backend/.env должны быть CLIENT_URL и CORS_ORIGINS = http://192.168.1.101:5173)
cd backend
npm start

# 2. Frontend: сборка под мобильный API и раздача по сети
cd frontend
npm run build:mobile
npm run preview:mobile   # слушает 0.0.0.0:5173 и проксирует /uploads на backend
```

Если с телефона не открывается — разрешите Node.js в брандмауэре Windows (частные сети) или добавьте правила для входящих TCP-портов `3000` и `5173`; сетевой профиль Windows желательно переключить на «Частная сеть». При смене IP компьютера обновите:

1. `frontend/.env.mobile` → `VITE_API_URL=http://<IP>:3000`
2. `mobile/capacitor.config.json` → `server.url`, `server.allowNavigation` и `allowNavigation` под новый IP
3. `backend/.env` → `CLIENT_URL` и `CORS_ORIGINS`

и пересоберите APK.

## Пересборка APK на этом компьютере

```powershell
cd mobile
.\build-apk.ps1
```

Скрипт собирает фронтенд с `--mode mobile`, выполняет `cap sync android`, запускает Gradle (JDK/SDK/кэш берутся из `G:\AndroidBuild`) и копирует готовый APK в `G:\AndroidBuild\Vitrina.apk` и `G:\Vitrina.apk`. Если `G:\AndroidBuild` нет, скрипт использует переменные `JAVA_HOME`, `ANDROID_HOME` и обычный `GRADLE_USER_HOME`.

Ручная сборка:

```powershell
cd frontend
npm run build:mobile
cd ..\mobile
npm install
npx cap sync android
cd android
.\gradlew.bat assembleDebug
# APK: android\app\build\outputs\apk\debug\app-debug.apk
```

## Ограничения и продакшен

- Сейчас используется HTTP внутри локальной сети (`cleartext: true`) — только для учебной демонстрации. Для публикации разверните фронтенд и backend на HTTPS-домене, поменяйте `server.url` на `https://...`, уберите `cleartext`/`allowMixedContent` и соберите release-APK со своим keystore.
- APK открывает удалённый фронтенд через `server.url` (WebView), поэтому приложение требует доступный сервер; полностью офлайн-режима и push-уведомлений нет.
