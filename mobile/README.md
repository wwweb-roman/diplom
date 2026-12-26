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

- `G:\AndroidBuild\Vitrina.apk`, `G:\AndroidBuild\Vitrina-release.apk` — подписанный **release**-APK (~4,4 МБ)
- `G:\Vitrina.apk`, `G:\Vitrina-release.apk` — копии для удобства
- `G:\AndroidBuild\Vitrina-debug.apk` — предыдущая debug-сборка (для отладки)
- `G:\AndroidBuild\` — портативные JDK 21, Android SDK (platform-tools, android-35, build-tools 35.0.0), кэш Gradle и `keystore\` с ключом release-подписи

Release-APK подписан собственным ключом `CN=Vitrina` (RSA 4096, схемы подписи v1+v2, zipalign). Keystore и пароли лежат локально в `G:\AndroidBuild\keystore\vitrina-release.p12` и `keystore.properties` (копия свойств — в `mobile/android/keystore.properties`, оба места в `.gitignore`). **Обязательно сохраните резервную копию keystore и паролей** — без них нельзя будет выпускать обновления приложения в RuStore. Сертификат SHA-256: `9bef78bbe61544448958faf7668bfbcf045375172ceacfca04b06947076148f7`.

## Как приложение подключается к магазину

Приложение открывает мобильный фронтенд по адресу из `capacitor.config.json`:

- фронтенд: `http://192.168.1.101:5173`
- backend API: определяется автоматически по хосту страницы — `http://192.168.1.101:3000` для LAN-адреса и `http://localhost:3000` для `localhost` (порт 3000). Поэтому сайт и вход работают и по `http://localhost:5173`, и по IP, и в APK; для отдельного домена API можно задать `VITE_API_URL` в `frontend/.env.mobile`.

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

1. `mobile/capacitor.config.json` → `server.url` и `server.allowNavigation` под новый IP
2. `backend/.env` → `CLIENT_URL` и `CORS_ORIGINS`

и пересоберите APK. `frontend/.env.mobile` менять не нужно: API берётся с того же хоста, что и страница (порт 3000).

## Установка с сайта (футер)

На всех страницах сайта в футере показывается карточка **«Приложение для Android»** с иконкой Android и кнопкой-бейджем в стиле сторов **«Скачать для Android»** (тёмная плашка, иконка робота Android, надпись в две строки). Кнопка ведёт на `GET /downloads/vitrina-android.apk` backend'а — он отдаёт APK как вложение (`application/vnd.android.package-archive`).

- Backend ищет APK в порядке: `ANDROID_APK_PATH` из `backend/.env`, `ANDROID_BUILD_DIR/Vitrina.apk`, `backend/downloads/vitrina-android.apk`, `mobile/android/app/build/outputs/apk/debug/app-debug.apk`.
- В текущем `backend/.env` прописан `ANDROID_APK_PATH=G:/AndroidBuild/Vitrina.apk`; после пересборки `build-apk.ps1` обновляет этот файл, и сайт сразу отдаёт новую версию.
- В самом установленном приложении (Capacitor WebView, `window.Capacitor.isNativePlatform() === true`) вместо кнопки скачивания выводится «Приложение установлено».
- Если APK не найден, endpoint возвращает `404` с текстом «APK пока не собран. Запустите mobile/build-apk.ps1».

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
.\gradlew.bat assembleRelease
# APK: android\app\build\outputs\apk\release\app-release.apk
```

## Ограничения и продакшен (важно для RuStore)

- Сейчас используется HTTP внутри локальной сети (`cleartext: true`, `server.url = http://192.168.1.101:5173`) — это работает только на демонстрационном ПК в одной Wi-Fi с телефоном. **Для публикации в RuStore такой APK не подойдёт:** проверяющие и пользователи не смогут открыть локальный адрес. Перед загрузкой в RuStore разверните фронтенд и backend на публичном HTTPS-домене, укажите этот адрес в `mobile/capacitor.config.json` (`server.url = https://...`, уберите `cleartext` и `allowMixedContent`, `allowNavigation` — домен), пересоберите фронтенд (`VITE_API_URL=https://api...`) и release-APK.
- После публикации приложения в RuStore в футер сайта можно добавить второй бейдж «Скачать в RuStore» со ссылкой на страницу приложения в RuStore.
- APK открывает удалённый фронтенд через `server.url` (WebView), поэтому приложение требует доступный сервер; полностью офлайн-режима и push-уведомлений нет.
