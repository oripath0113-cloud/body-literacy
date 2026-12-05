import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { assetUrl } from '../lib/media'
import { useStore } from '../store'

function TabIcon({ name }: { name: 'home' | 'challenge' | 'bell' | 'browse' }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
      {name === 'home' && (
        <>
          <path d="M4 10.6 12 4.2l8 6.4" />
          <path d="M6.8 10v8.2h10.4V10" />
        </>
      )}
      {name === 'challenge' && (
        <>
          <path d="M7 4.8h10a1.6 1.6 0 0 1 1.6 1.6V19a1.6 1.6 0 0 1-1.6 1.6H7A1.6 1.6 0 0 1 5.4 19V6.4A1.6 1.6 0 0 1 7 4.8Z" />
          <path d="M8.2 3.6v2.6M15.8 3.6v2.6M5.4 9h13.2" />
          <path d="M8.8 14.2 11 16.3l4.2-4.2" />
        </>
      )}
      {name === 'bell' && (
        <>
          <path d="M6.2 16.4h11.6l-1.15-2V10.2a4.65 4.65 0 0 0-9.3 0v4.2l-1.15 2Z" />
          <path d="M10 18.3a2 2 0 0 0 4 0" />
        </>
      )}
      {name === 'browse' && (
        <>
          <rect x="4" y="4" width="6.6" height="6.6" rx="1.6" />
          <rect x="13.4" y="4" width="6.6" height="6.6" rx="1.6" />
          <rect x="4" y="13.4" width="6.6" height="6.6" rx="1.6" />
          <rect x="13.4" y="13.4" width="6.6" height="6.6" rx="1.6" />
        </>
      )}
    </svg>
  )
}

function FooterFacts() {
  const { db } = useStore()
  const site = db.content.site
  const business = site.business
  const showEmpty = db.adminSession
  const text = (value: string | undefined, label: string, withLabel: boolean) => {
    const filled = value?.trim() ?? ''
    if (!filled && !showEmpty) return null
    return { text: filled ? (withLabel ? `${label} ${filled}` : filled) : `${label} 미입력`, empty: !filled }
  }
  const lines = [
    [text(business?.name, '상호', false), text(business?.representative, '대표', true), text(business?.registrationNo, '사업자등록번호', true)],
    [text(business?.mailOrderNo, '통신판매업', true), text(business?.address, '주소', !business?.address?.trim())],
    [text(business?.phone, '전화', true), text(site.contactEmail, '이메일', true), text(business?.privacyOfficer, '개인정보 보호책임자', true)],
    [text(site.kakaoChannel, '카카오톡 채널', true)],
  ].map((line) => line.filter((item): item is { text: string; empty: boolean } => item != null)).filter((line) => line.length > 0)
  const brand = business?.name?.trim() || '바디문해력'
  return (
    <div className="footer-lines">
      {lines.map((line) => (
        <p key={line.map((item) => item.text).join('|')}>
          {line.map((item, index) => (
            <span key={item.text}>
              {index > 0 && <span className="footer-bar"> | </span>}
              <span className={item.empty ? 'is-empty' : undefined}>{item.text}</span>
            </span>
          ))}
        </p>
      ))}
      <span className="footer-copy">© {new Date().getFullYear()} {brand}</span>
    </div>
  )
}

export function MarketingShell() {
  const { db, user, openAuth, logout } = useStore()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const unread = db.notifications.filter((notice) => notice.userId === user?.id && !notice.read).length

  useEffect(() => {
    window.scrollTo(0, 0)
    setOpen(false)
  }, [location.pathname])

  const go = (id: string) => {
    setOpen(false)
    if (location.pathname === '/') {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
      return
    }
    navigate(`/?to=${id}`)
  }

  return (
    <>
      {!user && (
        <div className="top-banner">
          <button className="banner-kakao" type="button" onClick={() => openAuth('/me')}>
            카카오로 3초만에 가입하기
          </button>
        </div>
      )}
      <header className="header">
        <button className="brand" type="button" aria-label="바디문해력" onClick={() => navigate('/')}>
          <img src={assetUrl('brand-wordmark.png')} alt="" />
        </button>
        <nav className={open ? 'nav open' : 'nav'}>
          <div className="nav-links">
            <button type="button" onClick={() => go('challenges')}>챌린지</button>
            <button type="button" onClick={() => go('method')}>진행</button>
            <button type="button" onClick={() => go('preview')}>하루</button>
            <button type="button" onClick={() => go('faq')}>질문</button>
          </div>
          <div className="nav-auth">
            {user ? (
              <>
                <button className="account-link" type="button" onClick={() => navigate('/me')}>MY</button>
                <button className="account-link" type="button" onClick={logout}>로그아웃</button>
              </>
            ) : (
              <>
                <button className="nav-login" type="button" onClick={() => openAuth('/me')}>로그인</button>
                <button className="nav-join" type="button" onClick={() => openAuth('/me')}>회원가입</button>
              </>
            )}
          </div>
        </nav>
        <button className="menu-toggle btn-line" type="button" onClick={() => setOpen((value) => !value)}>
          메뉴
        </button>
      </header>
      <Outlet />
      <footer className="footer">
        <div className="wide">
          <FooterFacts />
          <nav>
            <button type="button" onClick={() => navigate('/legal/terms')}>이용약관</button>
            <button type="button" onClick={() => navigate('/legal/privacy')}>개인정보처리방침</button>
            <button type="button" onClick={() => navigate('/legal/refund')}>환불 안내</button>
          </nav>
        </div>
      </footer>
      <nav className="bottom-nav" aria-label="바로가기">
        <button type="button" className={location.pathname === '/' ? 'active' : ''} onClick={() => navigate('/')}>
          <span className="tab-ico"><TabIcon name="home" /></span>
          홈
        </button>
        <button type="button" className={location.pathname === '/me' ? 'active' : ''} onClick={() => (user ? navigate('/me') : openAuth('/me'))}>
          <span className="tab-ico"><TabIcon name="challenge" /></span>
          내 챌린지
        </button>
        <button
          type="button"
          className={location.pathname === '/alerts' ? 'active' : ''}
          aria-label={unread > 0 ? `알림 ${unread}개` : '알림'}
          onClick={() => (user ? navigate('/alerts') : openAuth('/alerts'))}
        >
          <span className="tab-ico">
            <TabIcon name="bell" />
            {unread > 0 && <em>{unread}</em>}
          </span>
          알림
        </button>
        <button type="button" className={location.pathname === '/browse' ? 'active' : ''} onClick={() => navigate('/browse')}>
          <span className="tab-ico"><TabIcon name="browse" /></span>
          둘러보기
        </button>
      </nav>
    </>
  )
}
