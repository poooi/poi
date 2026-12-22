import type { Breadcrumb, Event } from '@sentry/electron'

import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  FILTERED,
  scrubBreadcrumb,
  scrubEvent,
  scrubPath,
  scrubString,
  scrubUrl,
} from '../sentry-scrubber'

describe('sentry-scrubber', () => {
  describe('scrubPath', () => {
    it('strips configured Windows ROOT and APPDATA_PATH base paths', () => {
      const basePaths = [
        'C:\\Program Files\\poi\\resources\\app.asar',
        'C:\\Users\\alice\\AppData\\Roaming\\poi',
      ]

      expect(
        scrubPath('C:\\Program Files\\poi\\resources\\app.asar\\lib\\sentry.js', basePaths),
      ).toBe('lib/sentry.js')
      expect(
        scrubPath('C:\\Users\\alice\\AppData\\Roaming\\poi\\plugins\\foo\\index.js', basePaths),
      ).toBe('plugins/foo/index.js')
      expect(scrubPath('c:\\users\\alice\\AppData\\Roaming\\poi\\plugins\\bar.js', basePaths)).toBe(
        'plugins/bar.js',
      )
    })

    it('redacts Windows OS usernames outside configured base paths instead of keeping 3 trailing segments', () => {
      const basePaths = ['C:\\Program Files\\poi\\resources\\app.asar']

      expect(scrubPath('C:\\Users\\alice\\Desktop\\custom-plugin\\index.js', basePaths)).toBe(
        `C:\\Users\\${FILTERED}\\Desktop\\custom-plugin\\index.js`,
      )
      expect(scrubPath('C:\\Users\\John Doe\\Documents\\poi\\script.js', basePaths)).toBe(
        `C:\\Users\\${FILTERED}\\Documents\\poi\\script.js`,
      )
    })

    it('strips configured macOS base paths and redacts macOS /Users/<name> segments', () => {
      const basePaths = [
        '/Applications/poi.app/Contents/Resources/app.asar',
        '/Users/alice/Library/Application Support/poi',
      ]

      expect(
        scrubPath('/Applications/poi.app/Contents/Resources/app.asar/views/env.js', basePaths),
      ).toBe('views/env.js')
      expect(
        scrubPath('/Users/alice/Library/Application Support/poi/plugins/test/index.js', basePaths),
      ).toBe('plugins/test/index.js')
      expect(scrubPath('/Users/alice/Documents/dev/external-plugin/index.js', basePaths)).toBe(
        `/Users/${FILTERED}/Documents/dev/external-plugin/index.js`,
      )
    })

    it('strips configured Linux base paths and redacts Linux /home/<name> segments', () => {
      const basePaths = ['/opt/poi/resources/app.asar', '/home/alice/.config/poi']

      expect(scrubPath('/opt/poi/resources/app.asar/lib/proxy.js', basePaths)).toBe('lib/proxy.js')
      expect(scrubPath('/home/alice/.config/poi/plugins/custom/index.js', basePaths)).toBe(
        'plugins/custom/index.js',
      )
      expect(scrubPath('/home/alice/projects/plugin/src/main.ts', basePaths)).toBe(
        `/home/${FILTERED}/projects/plugin/src/main.ts`,
      )
    })

    it('handles file:// URIs on Windows, macOS, and Linux', () => {
      const basePaths = [
        '/Users/alice/Library/Application Support/poi',
        'C:\\Users\\alice\\AppData\\Roaming\\poi',
      ]

      expect(
        scrubPath(
          'file:///Users/alice/Library/Application%20Support/poi/plugins/foo.js',
          basePaths,
        ),
      ).toBe('plugins/foo.js')
      expect(
        scrubPath('file:///C:/Users/alice/AppData/Roaming/poi/plugins/bar.js', basePaths),
      ).toBe('plugins/bar.js')
      expect(scrubPath('file:///home/bob/custom/script.js', basePaths)).toBe(
        `file:///home/${FILTERED}/custom/script.js`,
      )
    })

    it('preserves app:// URLs, relative repository paths, and internal node/electron frames', () => {
      const basePaths = ['/opt/poi']

      expect(scrubPath('app:///views/env.js', basePaths)).toBe('app:///views/env.js')
      expect(scrubPath('lib/sentry.ts', basePaths)).toBe('lib/sentry.ts')
      expect(scrubPath('node:electron/js2c/renderer_init', basePaths)).toBe(
        'node:electron/js2c/renderer_init',
      )
      expect(scrubPath('<anonymous>', basePaths)).toBe('<anonymous>')
    })

    it('does not match partial base path prefixes across sibling directories', () => {
      const basePaths = ['/home/alice/poi']
      expect(scrubPath('/home/alice/poi-other/index.js', basePaths)).toBe(
        `/home/${FILTERED}/poi-other/index.js`,
      )
    })
  })

  describe('scrubUrl', () => {
    it('redacts embedded HTTP, HTTPS, and SOCKS proxy credentials', () => {
      expect(scrubUrl('http://alice:s3cr3t@127.0.0.1:8118')).toBe(
        `http://${FILTERED}@127.0.0.1:8118`,
      )
      expect(scrubUrl('http://alice:s3cr3t@127.0.0.1:8118,direct://')).toBe(
        `http://${FILTERED}@127.0.0.1:8118,direct://`,
      )
      expect(scrubUrl('https://user:pass@proxy.example.com:8443/path')).toBe(
        `https://${FILTERED}@proxy.example.com:8443/path`,
      )
      expect(scrubUrl('socks5://user:pass@127.0.0.1:1080')).toBe(
        `socks5://${FILTERED}@127.0.0.1:1080`,
      )
    })

    it('strips query parameters, fragments, and /=/path=... redirects from DMM URLs', () => {
      expect(
        scrubUrl(
          'https://accounts.dmm.com/service/login/password/=/path=DRVESRUMTh123456?token=secret&redirect=https%3A%2F%2Fplay.games.dmm.com#frag',
        ),
      ).toBe('https://accounts.dmm.com/service/login/password')

      expect(
        scrubUrl(
          'https://osapi.dmm.com/gadgets/ifr?synd=dmm&owner=123456&viewer=123456&st=super-secret-token',
        ),
      ).toBe('https://osapi.dmm.com/gadgets/ifr')

      expect(scrubUrl('https://accounts.dmm.co.jp/service/login/?session=xyz789')).toBe(
        'https://accounts.dmm.co.jp/service/login/',
      )
    })

    it('redacts sensitive query parameters on non-DMM URLs while preserving safe URLs', () => {
      expect(
        scrubUrl('https://203.104.209.71/kcsapi/api_port/port?api_token=abcdef123456&api_verno=1'),
      ).toBe(`https://203.104.209.71/kcsapi/api_port/port?api_token=${FILTERED}&api_verno=1`)

      expect(scrubUrl('https://ooi.moe/')).toBe('https://ooi.moe/')
      expect(scrubUrl('https://api.poi.moe/update/latest.json')).toBe(
        'https://api.poi.moe/update/latest.json',
      )
    })

    it('handles malformed URLs safely without throwing', () => {
      expect(() => scrubUrl('http://%zz:bad@[invalid')).not.toThrow()
      expect(scrubUrl('http://user:pass@[invalid')).toBe(`http://${FILTERED}@[invalid`)
      expect(
        scrubUrl('https://accounts.dmm.com/service/login/=/path=SECRET?token=abc[invalid'),
      ).toBe('https://accounts.dmm.com/service/login')
    })
  })

  describe('scrubString', () => {
    it('redacts api_token in query strings, JSON payloads, and URL-encoded strings', () => {
      expect(scrubString('POST body: api_token=deadbeef0123456789&api_verno=1')).toBe(
        `POST body: api_token=${FILTERED}&api_verno=1`,
      )
      expect(scrubString('{"api_token":"deadbeef0123456789","api_verno":1}')).toBe(
        `{"api_token":"${FILTERED}","api_verno":1}`,
      )
      expect(scrubString('payload api_token%3Dsecret999&foo=bar')).toBe(
        `payload api_token%3D${FILTERED}&foo=bar`,
      )
    })

    it('strips DMM login URLs inside POI-7VD style Electron error messages while preserving error context', () => {
      const msg =
        "Error invoking remote method 'GUEST_VIEW_MANAGER_CALL': Error: ERR_ABORTED (-3) loading 'https://accounts.dmm.com/service/login/password/=/path=ENCODED_SECRET?token=abc123&next=foo'"
      const scrubbed = scrubString(msg)

      expect(scrubbed).toBe(
        "Error invoking remote method 'GUEST_VIEW_MANAGER_CALL': Error: ERR_ABORTED (-3) loading 'https://accounts.dmm.com/service/login/password'",
      )
      expect(scrubbed).not.toContain('ENCODED_SECRET')
      expect(scrubbed).not.toContain('abc123')
      expect(scrubbed).not.toContain('?')
    })

    it('redacts proxy credentials in log/error strings', () => {
      expect(scrubString('Loading proxy: http://myuser:mypass@127.0.0.1:8118,direct://')).toBe(
        `Loading proxy: http://${FILTERED}@127.0.0.1:8118,direct://`,
      )
    })

    it('redacts Bearer and Basic authorization tokens', () => {
      expect(scrubString('Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig')).toBe(
        `Authorization: Bearer ${FILTERED}`,
      )
      expect(scrubString('Proxy-Authorization: Basic dXNlcjpwYXNz')).toBe(
        `Proxy-Authorization: Basic ${FILTERED}`,
      )
    })

    it('redacts OS usernames in embedded file paths while preserving error class names and line numbers', () => {
      expect(
        scrubString("ENOENT: no such file or directory, open 'C:\\Users\\alice\\secret.json'"),
      ).toBe(`ENOENT: no such file or directory, open 'C:\\Users\\${FILTERED}\\secret.json'`)
      expect(
        scrubString('TypeError: Cannot read properties of undefined at lib/sentry.ts:42:7'),
      ).toBe('TypeError: Cannot read properties of undefined at lib/sentry.ts:42:7')
    })
  })

  describe('scrubBreadcrumb', () => {
    it('drops console breadcrumbs', () => {
      const breadcrumb: Breadcrumb = {
        category: 'console',
        message: 'api_token=secret',
      }
      expect(scrubBreadcrumb(breadcrumb)).toBeNull()
    })

    it('scrubs URLs, headers, query strings, and sensitive fields on remaining breadcrumbs', () => {
      const breadcrumb: Breadcrumb = {
        category: 'fetch',
        type: 'http',
        message: 'Failed fetching http://user:pass@proxy.local:8118',
        data: {
          url: 'https://accounts.dmm.com/service/login/?token=secret123&next=game',
          from: 'https://osapi.dmm.com/gadgets/ifr?st=session_token&owner=999',
          to: 'https://203.104.209.71/kcsapi/api_start2/getData?api_token=tok123',
          headers: {
            Authorization: 'Bearer secret-jwt-token',
            'Proxy-Authorization': 'Basic dXNlcjpwYXNz',
            Cookie: 'ckcy=1; secid=abcdef',
            'Content-Type': 'application/json',
          },
          query_string: 'api_token=tok123&api_verno=1',
          api_token: 'raw-token',
        },
      }

      const scrubbed = scrubBreadcrumb(breadcrumb)
      expect(scrubbed).not.toBeNull()
      expect(scrubbed?.message).toBe(`Failed fetching http://${FILTERED}@proxy.local:8118`)
      expect(scrubbed?.data?.url).toBe('https://accounts.dmm.com/service/login/')
      expect(scrubbed?.data?.from).toBe('https://osapi.dmm.com/gadgets/ifr')
      expect(scrubbed?.data?.to).toBe(
        `https://203.104.209.71/kcsapi/api_start2/getData?api_token=${FILTERED}`,
      )
      expect(scrubbed?.data?.headers).toEqual({
        Authorization: FILTERED,
        'Proxy-Authorization': FILTERED,
        Cookie: FILTERED,
        'Content-Type': 'application/json',
      })
      expect(scrubbed?.data?.query_string).toBe(`api_token=${FILTERED}&api_verno=1`)
      expect(scrubbed?.data?.api_token).toBe(FILTERED)
    })
  })

  describe('scrubEvent', () => {
    it('scrubs stack frames (filename and abs_path), removes user.ip_address, and redacts sensitive payloads', () => {
      const basePaths = [
        'C:\\Program Files\\poi\\resources\\app.asar',
        'C:\\Users\\alice\\AppData\\Roaming\\poi',
      ]

      const event: Event = {
        message: 'Proxy error for http://alice:secret@127.0.0.1:8118,direct://',
        user: {
          id: 'anon-1',
          ip_address: '203.0.113.42',
        },
        tags: {
          build: '17147ba3',
          url: 'https://accounts.dmm.com/service/login/?token=abc',
          ip_address: '203.0.113.42',
          api_token: 'secret-token',
        },
        extra: {
          resolvedPostBody: {
            api_token: 'deadbeef1234',
            api_verno: '1',
          },
          proxyRules: 'http://user:pass@127.0.0.1:8118,direct://',
          note: 'File at /home/alice/secret/config.json',
        },
        request: {
          url: 'https://accounts.dmm.com/service/login/?st=secret',
          query_string: 'st=secret',
          headers: {
            Authorization: 'Bearer tok',
            Cookie: 'sid=123',
            'User-Agent': 'poi/12.0.1',
          },
          cookies: { sid: '123' },
          data: { api_token: 'deadbeef1234' },
        },
        exception: {
          values: [
            {
              type: 'Error',
              value:
                "Error invoking remote method 'GUEST_VIEW_MANAGER_CALL': Error: ERR_ABORTED (-3) loading 'https://accounts.dmm.com/service/login/password/=/path=SECRET?token=xyz'",
              stacktrace: {
                frames: [
                  {
                    filename: 'C:\\Program Files\\poi\\resources\\app.asar\\lib\\sentry.js',
                    abs_path: 'C:\\Program Files\\poi\\resources\\app.asar\\lib\\sentry.js',
                    lineno: 42,
                    colno: 11,
                  },
                  {
                    filename: 'C:\\Users\\alice\\Desktop\\plugin\\index.js',
                    abs_path: 'C:\\Users\\alice\\Desktop\\plugin\\index.js',
                    lineno: 10,
                    colno: 5,
                  },
                ],
              },
            },
          ],
        },
        breadcrumbs: [
          { category: 'console', message: 'should be dropped' },
          {
            category: 'xhr',
            data: {
              url: 'https://osapi.dmm.com/gadgets/ifr?st=token123',
              headers: { Authorization: 'Bearer abc' },
            },
          },
        ],
      }

      const scrubbed = scrubEvent(event, basePaths)

      expect(scrubbed.user?.ip_address).toBeUndefined()
      expect(scrubbed.user?.id).toBe('anon-1')
      expect(scrubbed.message).toBe(`Proxy error for http://${FILTERED}@127.0.0.1:8118,direct://`)

      expect(scrubbed.tags).toEqual({
        build: '17147ba3',
        url: 'https://accounts.dmm.com/service/login/',
        api_token: FILTERED,
      })

      expect(scrubbed.extra).toEqual({
        resolvedPostBody: {
          api_token: FILTERED,
          api_verno: '1',
        },
        proxyRules: `http://${FILTERED}@127.0.0.1:8118,direct://`,
        note: `File at /home/${FILTERED}/secret/config.json`,
      })

      expect(scrubbed.request?.url).toBe('https://accounts.dmm.com/service/login/')
      expect(scrubbed.request?.query_string).toBeUndefined()
      expect(scrubbed.request?.headers).toEqual({
        Authorization: FILTERED,
        Cookie: FILTERED,
        'User-Agent': 'poi/12.0.1',
      })
      expect(scrubbed.request?.cookies).toEqual({})
      expect(scrubbed.request?.data).toEqual({ api_token: FILTERED })

      const exc = scrubbed.exception?.values?.[0]
      expect(exc?.type).toBe('Error')
      expect(exc?.value).toBe(
        "Error invoking remote method 'GUEST_VIEW_MANAGER_CALL': Error: ERR_ABORTED (-3) loading 'https://accounts.dmm.com/service/login/password'",
      )
      expect(exc?.stacktrace?.frames?.[0]).toMatchObject({
        filename: 'lib/sentry.js',
        abs_path: 'lib/sentry.js',
        lineno: 42,
        colno: 11,
      })
      expect(exc?.stacktrace?.frames?.[1]).toMatchObject({
        filename: `C:\\Users\\${FILTERED}\\Desktop\\plugin\\index.js`,
        abs_path: `C:\\Users\\${FILTERED}\\Desktop\\plugin\\index.js`,
        lineno: 10,
        colno: 5,
      })

      expect(scrubbed.breadcrumbs).toHaveLength(1)
      expect(scrubbed.breadcrumbs?.[0].data).toEqual({
        url: 'https://osapi.dmm.com/gadgets/ifr',
        headers: { Authorization: FILTERED },
      })
    })

    it('safely handles circular references and deeply nested payloads without throwing', () => {
      const circular: Record<string, unknown> = { api_token: 'secret' }
      circular.self = circular

      let deep: Record<string, unknown> = { api_token: 'deep-secret' }
      for (let i = 0; i < 25; i += 1) {
        deep = { nested: deep }
      }

      const event: Event = {
        message: 'Safe event',
        extra: { circular, deep },
      }

      expect(() => scrubEvent(event)).not.toThrow()
      const scrubbed = scrubEvent(event)
      expect(scrubbed.message).toBe('Safe event')
      expect(scrubbed.extra).toMatchObject({
        circular: {
          api_token: FILTERED,
          self: '[Circular]',
        },
      })
    })
  })

  describe('versioned Sentry Relay PII config', () => {
    it('is valid JSON with expected rules and applications', () => {
      const configPath = path.resolve(process.cwd(), 'docs/sentry-relay-pii-config.json')
      const raw = fs.readFileSync(configPath, 'utf-8')
      const parsed: unknown = JSON.parse(raw)
      expect(parsed).toMatchObject({
        rules: {
          'redact-api-token': { type: 'pattern' },
          'redact-proxy-credentials': { type: 'pattern' },
          'redact-dmm-url-query': { type: 'pattern' },
          'redact-windows-user-path': { type: 'pattern' },
          'redact-posix-home-path': { type: 'pattern' },
        },
        applications: {
          '$user.ip_address': expect.arrayContaining(['@anything:remove']),
          $string: expect.arrayContaining([
            '@redact-api-token',
            '@redact-proxy-credentials',
            '@redact-dmm-url-query',
          ]),
        },
      })

      // Ensure Relay regex patterns do not use lookaheads/lookbehinds (unsupported by Rust regex crate)
      if (typeof parsed === 'object' && parsed !== null && 'rules' in parsed) {
        const rules = parsed.rules
        if (typeof rules === 'object' && rules !== null) {
          for (const rule of Object.values(rules)) {
            if (typeof rule === 'object' && rule !== null && 'pattern' in rule) {
              const pattern = rule.pattern
              if (typeof pattern === 'string') {
                expect(pattern).not.toMatch(/\(\?[=!<]/)
              }
            }
          }
        }
      }
    })
  })
})
