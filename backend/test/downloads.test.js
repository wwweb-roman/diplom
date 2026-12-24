const { describe, test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("fs")
const os = require("os")
const path = require("path")
const { startTestServer } = require("./helpers/server")

let app
let apkPath
const APK_BYTES = Buffer.from("PK\u0003\u0004test-android-apk-bytes")

before(async () => {
    apkPath = path.join(os.tmpdir(), `vitrina-download-test-${process.pid}.apk`)
    fs.writeFileSync(apkPath, APK_BYTES)
    process.env.ANDROID_APK_PATH = apkPath
    app = await startTestServer()
})

after(async () => {
    delete process.env.ANDROID_APK_PATH
    await app.close()
    try { fs.unlinkSync(apkPath) } catch {}
})

describe("Android APK download", () => {
    test("GET /downloads/vitrina-android.apk returns the APK as an attachment", async () => {
        const res = await fetch(`${app.baseUrl}/downloads/vitrina-android.apk`)
        assert.equal(res.status, 200)
        assert.match(res.headers.get("content-type") || "", /application\/vnd\.android\.package-archive/)
        assert.match(res.headers.get("content-disposition") || "", /attachment; filename="vitrina-android\.apk"/)
        assert.equal(res.headers.get("x-content-type-options"), "nosniff")
        assert.deepEqual(Buffer.from(await res.arrayBuffer()), APK_BYTES)
    })
})
