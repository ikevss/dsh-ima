const assert = require('node:assert/strict')
const test = require('node:test')
const ima = require('../lib/ima-client')
const { userMessage } = require('../lib/user-error')

test('ima.validate preserves TLS cause details when fetch fails with ERR_TLS_CERT_ALTNAME_INVALID', async () => {
  const origFetch = globalThis.fetch
  const tlsCause = Object.assign(
    new Error("Hostname/IP does not match certificate's altnames: Host: ima.qq.com. is not in the cert's altnames: DNS:*.ias.tencent-cloud.net"),
    { code: 'ERR_TLS_CERT_ALTNAME_INVALID' }
  )
  const fetchErr = new TypeError('fetch failed', { cause: tlsCause })
  globalThis.fetch = async () => { throw fetchErr }
  try {
    await assert.rejects(
      () => ima.validate({ clientId: 'a'.repeat(32), apiKey: 'b'.repeat(64) }),
      (err) => {
        assert.equal(err.name, 'ImaError')
        assert.equal(err.code, 'ERR_TLS_CERT_ALTNAME_INVALID')
        assert.match(err.message, /ERR_TLS_CERT_ALTNAME_INVALID/)
        assert.equal(err.cause, fetchErr)
        const friendly = userMessage(err, { action: '验证凭证' })
        assert.match(friendly, /TLS|证书|代理|网络/)
        assert.doesNotMatch(friendly, /fetch failed/)
        return true
      }
    )
  } finally {
    globalThis.fetch = origFetch
  }
})

test('userMessage maps TLS and generic fetch errors to actionable Chinese hints instead of raw fetch failed', () => {
  const netErr = new ima.ImaError('网络请求失败：fetch failed', 'NETWORK')
  const msg = userMessage(netErr, { action: '验证凭证' })
  assert.doesNotMatch(msg, /fetch failed/)
  assert.match(msg, /网络/)
})
