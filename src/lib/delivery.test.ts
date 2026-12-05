import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { adCopy, consentedIds } from './delivery.ts'

describe('광고 발송', () => {
  it('동의하지 않은 회원은 대상에서 빠진다', () => {
    const result = consentedIds(
      [
        { id: 'a', advertising: true },
        { id: 'b', advertising: false },
      ],
      ['a', 'b', 'missing'],
    )
    assert.deepEqual(result.allowed, ['a'])
    assert.deepEqual(result.blocked, ['b'])
  })

  it('광고 표기와 수신거부 번호를 붙인다', () => {
    const text = adCopy('이번 주 호흡 챌린지', '080-000-0000')
    assert.match(text, /^\(광고\) 바디문해력/)
    assert.match(text, /무료수신거부 080-000-0000/)
  })
})
