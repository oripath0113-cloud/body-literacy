import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../store'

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
      <div className="top-banner">
        {db.content.site.banner}
        <button type="button" onClick={() => (user ? navigate('/me') : openAuth('/me'))}>
          {user ? '내 운동' : '운동 시작'}
        </button>
      </div>
      <header className="header">
        <button className="brand" type="button" onClick={() => navigate('/')}>바디문해력</button>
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
                <button type="button" onClick={() => navigate('/me')}>내 챌린지</button>
                <button type="button" onClick={() => navigate('/alerts')}>알림 {unread > 0 ? unread : ''}</button>
                <button type="button" onClick={logout}>로그아웃</button>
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
          <div>
            바디문해력
            <br />
            {db.content.site.contactEmail ? `문의 ${db.content.site.contactEmail}` : '문의 이메일은 운영 관리자에서 입력해요.'}
            <br />
            {db.content.site.kakaoChannel ? `카카오톡 채널 ${db.content.site.kakaoChannel}` : '카카오톡 채널 준비 중'}
            <br />
            © {new Date().getFullYear()} 바디문해력
          </div>
          <nav>
            <button type="button" onClick={() => navigate('/legal/terms')}>이용약관</button>
            <button type="button" onClick={() => navigate('/legal/privacy')}>개인정보처리방침</button>
            <button type="button" onClick={() => navigate('/legal/refund')}>환불 안내</button>
            <button type="button" onClick={() => navigate('/admin')}>운영 관리</button>
          </nav>
        </div>
      </footer>
      <nav className="bottom-nav" aria-label="바로가기">
        <button type="button" className={location.pathname === '/' ? 'active' : ''} onClick={() => navigate('/')}>홈</button>
        <button type="button" className={location.pathname === '/me' ? 'active' : ''} onClick={() => (user ? navigate('/me') : openAuth('/me'))}>내 운동</button>
        <button type="button" className={location.pathname === '/alerts' ? 'active' : ''} onClick={() => (user ? navigate('/alerts') : openAuth('/alerts'))}>
          알림{unread > 0 ? ` ${unread}` : ''}
        </button>
        <button type="button" onClick={() => go('challenges')}>둘러보기</button>
      </nav>
    </>
  )
}
