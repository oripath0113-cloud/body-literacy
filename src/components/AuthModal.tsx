import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, apiReady } from '../lib/api'
import { normalizePhone, phoneOk } from '../lib/rules'
import { useStore, type ProfileInput } from '../store'
import type { User } from '../types'

type Step = 'start' | 'sim' | 'consent'

export function AuthModal() {
  const { authOpen, authNext, closeAuth, db, signup, loginExisting, enterDemo, adoptUser } = useStore()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('start')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [terms, setTerms] = useState(false)
  const [privacy, setPrivacy] = useState(false)
  const [advertising, setAdvertising] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<ProfileInput | null>(null)
  const kakaoToken = useRef('')

  useEffect(() => {
    if (authOpen) return
    setStep('start')
    setError('')
    setPending(null)
    setTerms(false)
    setPrivacy(false)
    setAdvertising(false)
    kakaoToken.current = ''
  }, [authOpen])

  if (!authOpen) return null

  const finish = (path = authNext) => {
    closeAuth()
    setStep('start')
    setError('')
    navigate(path || '/me')
  }

  const resolveProfile = (profile: ProfileInput) => {
    const existing = loginExisting(profile)
    if (existing.ok) {
      finish()
      return
    }
    setPending({ ...profile, phone: normalizePhone(profile.phone) })
    setName(profile.name)
    setPhone(profile.phone)
    setEmail(profile.email)
    setStep('consent')
  }

  const startKakao = async () => {
    setError('')
    const key = db.settings.kakaoJsKey.trim()
    if (!key) {
      setStep('sim')
      return
    }
    const health = await apiReady()
    if (!health) {
      setError('로그인 서버가 꺼져 있어 카카오 계정을 확인하지 못했어요.')
      return
    }
    try {
      await loadKakao(key)
      window.Kakao?.Auth.login({
        scope: 'profile_nickname,account_email,phone_number',
        success: () => {
          void (async () => {
            const token = window.Kakao?.Auth.getAccessToken?.() || ''
            if (!token) {
              setError('카카오 로그인 정보를 받지 못했어요.')
              return
            }
            try {
              const result = await api<{ user?: User; needsConsent?: boolean; profile?: ProfileInput }>('/api/session/kakao', {
                method: 'POST',
                body: JSON.stringify({ accessToken: token }),
              })
              if (result.user) {
                adoptUser(result.user)
                finish()
                return
              }
              if (result.needsConsent && result.profile) {
                kakaoToken.current = token
                setPending({ ...result.profile, phone: normalizePhone(result.profile.phone) })
                setName(result.profile.name)
                setPhone(result.profile.phone)
                setEmail(result.profile.email)
                setStep('consent')
                return
              }
              setError('카카오 회원 정보를 가져오지 못했어요.')
            } catch (error) {
              setError(error instanceof Error ? error.message : '카카오 계정을 확인하지 못했어요.')
            }
          })()
        },
        fail: () => setError('카카오 로그인이 취소되었어요.'),
      })
    } catch {
      setError('카카오 로그인 키를 확인한 뒤 다시 시도해 주세요.')
    }
  }

  return (
    <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <div className="sheet">
        {step === 'start' && (
          <>
            <div className="kakao-head">
              <h2 id="auth-title">카카오 계정으로 시작</h2>
              <p>한 번 로그인하면 이 브라우저에서는 유지돼요.</p>
            </div>
            <button className="btn-kakao" type="button" onClick={() => void startKakao()}>카카오로 계속하기</button>
            <p className="details">
              {db.settings.kakaoJsKey
                ? '등록된 카카오 앱으로 로그인해요. 처음이라면 이용약관과 개인정보 동의가 이어지고, 광고 수신은 선택이에요.'
                : '카카오 개발자 키를 넣기 전에는 같은 순서의 가입 화면으로 진행해요. 키는 운영 관리자의 설정에 있어요.'}
            </p>
            {error && <p className="error">{error}</p>}
            <button
              className="btn-line full"
              type="button"
              style={{ marginTop: 10 }}
              onClick={() => {
                enterDemo()
                finish('/me')
              }}
            >
              체험 계정으로 2일차 살펴보기
            </button>
            <button className="text-btn" type="button" onClick={closeAuth}>닫기</button>
          </>
        )}

        {step === 'sim' && (
          <>
            <div className="kakao-head">
              <h2 id="auth-title">카카오 계정 확인</h2>
              <p>알림톡을 받을 이름과 번호를 입력해요.</p>
            </div>
            <label className="field"><span>이름</span><input value={name} onChange={(event) => setName(event.target.value)} /></label>
            <label className="field"><span>휴대전화</span><input inputMode="tel" placeholder="01012345678" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
            <label className="field"><span>이메일 (선택)</span><input value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            {error && <p className="error">{error}</p>}
            <button
              className="btn-kakao"
              type="button"
              style={{ marginTop: 14 }}
              onClick={() => {
                if (!name.trim()) {
                  setError('이름을 입력해 주세요.')
                  return
                }
                if (!phoneOk(normalizePhone(phone))) {
                  setError('휴대전화 번호를 확인해 주세요.')
                  return
                }
                setError('')
                resolveProfile({ kakaoId: `sim:${normalizePhone(phone)}`, name, phone, email })
              }}
            >
              동의 단계로
            </button>
          </>
        )}

        {step === 'consent' && pending && (
          <>
            <h2 id="auth-title">가입 동의</h2>
            <p className="muted">이용약관과 개인정보 수집은 필수예요. 광고 수신은 동의하지 않아도 가입할 수 있어요.</p>
            {!pending.name && (
              <label className="field"><span>이름</span><input value={name} onChange={(event) => setName(event.target.value)} /></label>
            )}
            {!pending.phone && (
              <label className="field"><span>휴대전화</span><input value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
            )}
            <label className="check">
              <input type="checkbox" checked={terms} onChange={(event) => setTerms(event.target.checked)} />
              <span>[필수] 서비스 이용약관에 동의합니다.</span>
            </label>
            <label className="check">
              <input type="checkbox" checked={privacy} onChange={(event) => setPrivacy(event.target.checked)} />
              <span>
                [필수] 개인정보 수집 및 이용에 동의합니다. 이름, 휴대전화, 이메일, 구매·진행 기록, 몸 상태 메모를 챌린지 제공과 일차 알림, 고객 관리에 사용합니다.
              </span>
            </label>
            <label className="check">
              <input type="checkbox" checked={advertising} onChange={(event) => setAdvertising(event.target.checked)} />
              <span>
                [선택] 광고성 정보 수신에 동의합니다. 이벤트와 혜택 안내를 카카오톡·문자로 받습니다. 동의하지 않아도 가입과 아침 운동 알림은 그대로예요.
              </span>
            </label>
            {error && <p className="error">{error}</p>}
            <button
              className="btn-primary full"
              type="button"
              style={{ marginTop: 16 }}
              onClick={() => {
                const profile = { ...pending, name: pending.name || name, phone: pending.phone || phone, email: pending.email || email }
                void (async () => {
                  if (kakaoToken.current) {
                    try {
                      const result = await api<{ user?: User }>('/api/session/kakao', {
                        method: 'POST',
                        body: JSON.stringify({
                          accessToken: kakaoToken.current,
                          name: profile.name,
                          consents: { terms, privacy, advertising },
                        }),
                      })
                      if (!result.user) {
                        setError('이용약관과 개인정보 수집에 동의해야 가입할 수 있어요.')
                        return
                      }
                      adoptUser(result.user)
                      finish()
                    } catch (error) {
                      setError(error instanceof Error ? error.message : '가입을 끝내지 못했어요.')
                    }
                    return
                  }
                  const result = signup(profile, { terms, privacy, advertising })
                  if (!result.ok) {
                    setError(result.error)
                    return
                  }
                  finish()
                })()
              }}
            >
              동의하고 가입하기
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function loadKakao(key: string): Promise<void> {
  const boot = () => {
    if (!window.Kakao) throw new Error('sdk')
    if (!window.Kakao.isInitialized()) window.Kakao.init(key)
  }
  if (window.Kakao) {
    boot()
    return Promise.resolve()
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.2/kakao.min.js'
    script.onload = () => {
      try {
        boot()
        resolve()
      } catch (error) {
        reject(error)
      }
    }
    script.onerror = () => reject(new Error('sdk'))
    document.head.appendChild(script)
  })
}
