import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Donut, Sparkline, TrendChart } from '../components/AdminCharts'
import { publishLocalPassword, publishedPasswordOk } from '../lib/adminGate'
import { api, apiAt, apiOrigin, ApiError, loginAdmin, type Delivery } from '../lib/api'
import { assetUrl } from '../lib/media'
import { sendLedger, type SendStatus } from '../lib/notify'
import { addDays, formatPhone, koDate, todayLocal, won } from '../lib/rules'
import { blankCoupon, blankProduct, useStore } from '../store'
import type { BusinessProfile, Coupon, Faq, Product, ProofKind, ProofTemplate, BreathKind, BreathPhase } from '../types'

const NAV_GROUPS = [
  { label: '현황', items: [['dashboard', '대시보드']] },
  { label: '고객', items: [['members', '회원 DB']] },
  { label: '판매', items: [['products', '챌린지'], ['templates', '인증 템플릿'], ['orders', '주문'], ['coupons', '쿠폰']] },
  { label: '알림', items: [['alerts', '알림톡'], ['replies', '1주차 댓글']] },
  { label: '사이트', items: [['site', '사이트 문구'], ['settings', '설정']] },
] as const

const ICONS: Record<string, string> = {
  dashboard: 'M4 4h7v7H4zM13 4h7v4h-7zM13 12h7v8h-7zM4 15h7v5H4z',
  members: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 19.5c.5-3 2.7-4.8 5.5-4.8s5 1.8 5.5 4.8M16.2 8.2a2.4 2.4 0 1 1 0 4.8M16.6 15.2c1.6.4 2.9 1.5 3.4 3.3',
  products: 'M4.5 8 12 4.5 19.5 8v8L12 19.5 4.5 16zM12 12.2V19.5M4.5 8 12 12.2 19.5 8',
  templates: 'M7 3.5h8l4 4V20a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 5.5 20V5A1.5 1.5 0 0 1 7 3.5zM15 3.5V8h4.5M8 12h8M8 16h6',
  orders: 'M6 7h12l-1 12H7L6 7zM9 7V6a3 3 0 0 1 6 0v1',
  coupons: 'M4 9.2A2.2 2.2 0 0 1 6.2 7h11.6A2.2 2.2 0 0 1 20 9.2v1a1.8 1.8 0 0 0 0 3.6v1A2.2 2.2 0 0 1 17.8 17H6.2A2.2 2.2 0 0 1 4 14.8v-1a1.8 1.8 0 0 0 0-3.6zM12 9v6',
  alerts: 'M6 16.5h12l-1.1-2A6.2 6.2 0 0 1 12 4.5a6.2 6.2 0 0 1-4.9 10L6 16.5zM10 18.5a2 2 0 0 0 4 0',
  replies: 'M5 6h14a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 19 16H10l-4 3.2V16H5a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 5 6z',
  site: 'M4 6h16v12H4zM4 10h16',
  settings: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM12 3.8v2.1M12 18.1v2.1M4.7 6.2l1.5 1.5M17.8 16.3l1.5 1.5M3.8 12h2.1M18.1 12h2.1M4.7 17.8l1.5-1.5M17.8 7.7l1.5-1.5',
}

function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
      <path d={ICONS[name] ?? ''} />
    </svg>
  )
}

function PageHead({ kicker, title, text, children }: { kicker: string; title: string; text?: string; children?: ReactNode }) {
  return (
    <header className="admin-head">
      <div>
        <p className="admin-kicker">{kicker}</p>
        <h1>{title}</h1>
        {text && <p>{text}</p>}
      </div>
      {children ? <div className="admin-head-actions">{children}</div> : null}
    </header>
  )
}

function shortWhen(value: string) {
  return value.replace('T', ' ').slice(0, 16)
}

function Empty({ children }: { children: string }) {
  return <p className="admin-empty">{children}</p>
}

export function AdminPage() {
  const { db, adminLogin, saveSettings } = useStore()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  if (!db.adminSession) {
    return (
      <main className="login-screen">
        <section className="login-card">
        <div className="login-brand">
          <span className="side-logo">바디문해력</span>
          <span className="side-role">운영 관리</span>
        </div>
        <h1>운영 관리</h1>
        <p className="muted">대표와 직원이 같이 쓰는 비밀번호입니다. 브라우저마다 다른 비밀번호는 쓰지 않아요.</p>
        <label className="field"><span>비밀번호</span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        {error && <p className="error">{error}</p>}
        <button className="btn-primary full" type="button" style={{ marginTop: 14 }} onClick={() => {
          void (async () => {
            const remote = await loginAdmin(password)
            const shared = remote === 'ok' || (remote !== 'bad' && (await publishedPasswordOk(password)))
            if (!shared) {
              setError('비밀번호가 맞지 않아요.')
              return
            }
            sessionStorage.setItem('bl-admin-password', password)
            saveSettings({ adminPassword: password })
            const result = adminLogin()
            if (!result.ok) setError(result.error)
          })()
        }}>들어가기</button>
        </section>
      </main>
    )
  }
  return <Console />
}

function Console() {
  const location = useLocation()
  const navigate = useNavigate()
  const { db } = useStore()
  const productId = location.pathname.match(/^\/admin\/product\/([^/]+)/)?.[1]
  const rawSection = productId ? 'product' : (location.pathname.split('/')[2] || 'dashboard')
  const section = rawSection === 'leads' ? 'dashboard' : rawSection
  const active = section === 'product' ? 'products' : section
  const waitingReplies = (db.weekComments ?? []).filter((item) => !item.comment.trim()).length

  useEffect(() => {
    if (rawSection === 'leads') navigate('/admin', { replace: true })
  }, [rawSection, navigate])

  return (
    <div className="admin">
      <aside className="side">
        <button className="side-brand" type="button" onClick={() => navigate('/admin')}>
          <span className="side-logo">바디문해력</span>
          <span className="side-role">운영 관리</span>
        </button>
        <nav className="side-nav" aria-label="운영 메뉴">
          {NAV_GROUPS.map((group) => (
            <div className="side-group" key={group.label}>
              <p className="side-label">{group.label}</p>
              {group.items.map(([id, label]) => (
                <button key={id} className={active === id ? 'on' : ''} type="button" onClick={() => navigate(id === 'dashboard' ? '/admin' : `/admin/${id}`)}>
                  <Icon name={id} />
                  <span>{label}</span>
                  {id === 'replies' && waitingReplies > 0 && <em className="nav-count">{waitingReplies}</em>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <button type="button" onClick={() => navigate('/')}>판매 사이트 보기</button>
        </div>
      </aside>
      <main className="admin-main">
        {section === 'dashboard' && <Dashboard />}
        {section === 'members' && <Members />}
        {section === 'products' && <Products />}
        {section === 'product' && productId && <ProductEditor key={productId} productId={productId} />}
        {section === 'orders' && <Orders />}
        {section === 'templates' && <Templates />}
        {section === 'coupons' && <Coupons />}
        {section === 'alerts' && <Alerts />}
        {section === 'replies' && <WeekReplies />}
        {section === 'site' && <SiteEditor />}
        {section === 'settings' && <Settings />}
      </main>
    </div>
  )
}

function Dashboard() {
  const { db, today, saveSettings } = useStore()
  const navigate = useNavigate()
  const paid = db.orders.filter((order) => order.status === 'paid')
  const revenue = paid.reduce((sum, order) => sum + order.amount, 0)
  const days = lastDays(today, 14)
  const revenueSeries = days.map((day) => ({ ...day, value: paid.filter((order) => onDay(order.purchasedOn || order.createdAt, day.day)).reduce((sum, order) => sum + order.amount, 0) }))
  const memberSeries = days.map((day) => db.users.filter((user) => onDay(user.createdAt, day.day)).length)
  const proofSeries = days.map((day) => db.submissions.filter((item) => onDay(item.createdAt, day.day)).length)
  const noticeSeries = days.map((day) => db.notifications.filter((notice) => onDay(notice.createdAt, day.day)).length)
  const progress = enrollmentProgress(db)
  const recent = [...db.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)
  const productRows = db.content.products.map((product) => {
    const orders = paid.filter((order) => order.productId === product.id)
    return {
      product,
      buyers: new Set(orders.map((order) => order.userId)).size,
      amount: orders.reduce((sum, order) => sum + order.amount, 0),
    }
  })
  const maxAmount = Math.max(1, ...productRows.map((row) => row.amount))

  return (
    <>
      <PageHead kicker="현황" title="대시보드" text={`기준일 ${koDate(today)}. 날짜를 바꾸면 아래 그래프와 표가 그 날을 끝으로 다시 집계됩니다.`}>
        <label className="admin-date">
          <span>날짜 시뮬레이션</span>
          <input type="date" value={db.settings.simulatedToday ?? ''} onChange={(event) => saveSettings({ simulatedToday: event.target.value || null })} />
        </label>
      </PageHead>
      <section className="admin-stats">
        <article className="admin-stat">
          <span>결제 합계</span>
          <b>{won(revenue)}</b>
          <em>결제 완료 {paid.length}건</em>
          <Sparkline values={revenueSeries.map((point) => point.value)} />
        </article>
        <article className="admin-stat">
          <span>회원</span>
          <b>{db.users.length}</b>
          <em>최근 14일 가입 {memberSeries.reduce((sum, value) => sum + value, 0)}</em>
          <Sparkline values={memberSeries} color="#3d8fbe" />
        </article>
        <article className="admin-stat">
          <span>오늘 인증</span>
          <b>{proofSeries.at(-1) ?? 0}</b>
          <em>14일 동안 {proofSeries.reduce((sum, value) => sum + value, 0)}건</em>
          <Sparkline values={proofSeries} color="#8fbe4a" />
        </article>
        <article className="admin-stat">
          <span>오늘 알림</span>
          <b>{noticeSeries.at(-1) ?? 0}</b>
          <em>안 읽음 {db.notifications.filter((notice) => !notice.read).length}</em>
          <Sparkline values={noticeSeries} color="#e0a04a" />
        </article>
      </section>
      <section className="admin-section">
        <div className="admin-section-head">
          <h2>결제 추이</h2>
          <span className="admin-meta">최근 14일 · 그날 결제액</span>
        </div>
        <TrendChart points={revenueSeries} formatValue={(value) => value >= 10000 ? `${Math.round(value / 1000) / 10}만` : won(value).replace('원', '')} formatTip={won} />
      </section>
      <div className="admin-board">
        <section className="admin-section">
          <div className="admin-section-head">
            <h2>챌린지 진행</h2>
            <span className="admin-meta">결제된 참여</span>
          </div>
          <Donut
            caption="참여"
            parts={[
              { label: '시작 전', value: progress.waiting, color: '#c5d0c8' },
              { label: '진행 중', value: progress.active, color: '#1c6b45' },
              { label: '완주', value: progress.done, color: '#b7d34a' },
            ]}
          />
        </section>
        <section className="admin-section">
          <div className="admin-section-head">
            <h2>최근 주문</h2>
            <button className="text-btn" type="button" onClick={() => navigate('/admin/orders')}>전체</button>
          </div>
          {recent.length === 0 ? <Empty>아직 주문이 없어요.</Empty> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>회원</th><th>챌린지</th><th>금액</th><th>상태</th></tr></thead>
                <tbody>
                  {recent.map((order) => {
                    const user = db.users.find((item) => item.id === order.userId)
                    const product = db.content.products.find((item) => item.id === order.productId)
                    return (
                      <tr key={order.id}>
                        <td>{user?.name ?? '-'}<br /><span className="faint">{shortWhen(order.createdAt || order.purchasedOn)}</span></td>
                        <td>{product?.title}</td>
                        <td>{won(order.amount)}</td>
                        <td><span className={`admin-badge ${order.status === 'paid' ? 'is-paid' : 'is-refund'}`}>{order.status === 'paid' ? '결제' : '환불'}</span></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      <section className="admin-section">
        <div className="admin-section-head">
          <h2>챌린지별 매출</h2>
          <span className="admin-meta">결제 완료 기준</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>챌린지</th><th>분류</th><th>구매</th><th>매출</th><th>비중</th></tr></thead>
            <tbody>
              {productRows.map((row) => (
                <tr key={row.product.id}>
                  <td>{row.product.title}</td>
                  <td>{row.product.category}</td>
                  <td>{row.buyers}명</td>
                  <td>{won(row.amount)}</td>
                  <td className="share-cell"><div className="bar" aria-hidden><span style={{ width: `${(row.amount / maxAmount) * 100}%` }} /></div></td>
                </tr>
              ))}
              {productRows.length === 0 && <tr><td colSpan={5}><Empty>챌린지가 없어요.</Empty></td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

function Members() {
  const { db, deleteUser } = useStore()
  const [query, setQuery] = useState('')
  const rows = db.users.filter((user) => `${user.name} ${user.phone} ${user.email}`.includes(query.trim()))
  return (
    <>
      <PageHead kicker="고객" title="회원 DB" text="이름과 번호로 찾고, 보이는 목록만 CSV로 받습니다.">
        <button className="btn-line" type="button" onClick={() => download('members.csv', toCsv(['이름', '전화', '이메일', '가입', '개인정보동의', '광고동의', '구매'], rows.map((user) => {
          const bought = db.orders.filter((order) => order.userId === user.id && order.status === 'paid').map((order) => db.content.products.find((product) => product.id === order.productId)?.title ?? order.productId)
          return [user.name, formatPhone(user.phone), user.email, user.createdAt, user.consents.privacy ? 'Y' : 'N', user.consents.advertising ? 'Y' : 'N', bought.join(' | ')]
        })))}>CSV 받기</button>
      </PageHead>
      <div className="admin-toolbar">
        <label className="admin-search">
          <span>검색</span>
          <input placeholder="이름, 번호, 이메일" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <span className="admin-count">{rows.length}명</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>이름</th><th>전화</th><th>동의</th><th>가입</th><th></th></tr></thead>
          <tbody>
            {rows.map((user) => (
              <tr key={user.id}>
                <td><strong>{user.name}</strong><br /><span className="faint">{user.email}</span></td>
                <td>{formatPhone(user.phone)}</td>
                <td>
                  <span className="admin-pills">
                    {user.consents.privacy && <span className="admin-badge is-paid">개인정보</span>}
                    {user.consents.advertising && <span className="admin-badge is-soon">광고</span>}
                  </span>
                  <span className="faint">{shortWhen(user.consents.agreedAt)}</span>
                </td>
                <td>{shortWhen(user.createdAt)}</td>
                <td><button className="btn-danger" type="button" onClick={() => deleteUser(user.id)}>삭제</button></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5}><Empty>찾는 회원이 없어요.</Empty></td></tr>}
          </tbody>
        </table>
      </div>
      <section className="admin-section">
        <div className="admin-section-head">
          <h2>몸 기록</h2>
          <button className="btn-line" type="button" onClick={() => download('submissions.csv', toCsv(['이름', '전화', '카테고리', '일차', '메모', '시각'], db.submissions.map((item) => {
            const user = db.users.find((entry) => entry.id === item.userId)
            return [user?.name ?? '', user?.phone ?? '', item.category, String(item.day), item.note.startsWith('data:image') ? '사진' : item.note, item.createdAt]
          })))}>제출 CSV</button>
        </div>
        {db.submissions.length === 0 ? <Empty>아직 제출된 기록이 없어요.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>회원</th><th>카테고리</th><th>일차</th><th>메모</th></tr></thead>
              <tbody>
                {db.submissions.map((item) => (
                  <tr key={item.id}>
                    <td>{db.users.find((user) => user.id === item.userId)?.name}</td>
                    <td>{item.category}</td>
                    <td><span className="admin-badge">{item.day}일차</span></td>
                    <td>{item.note.startsWith('data:image') ? <img className="proof-shot" src={item.note} alt="인증 사진" /> : (item.note || '-')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

function Products() {
  const { db } = useStore()
  const navigate = useNavigate()
  return (
    <>
      <PageHead kicker="판매" title="챌린지" text="판매 중인 프로그램과 준비 중인 프로그램을 한 목록에서 고칩니다.">
        <button className="btn-primary" type="button" onClick={() => navigate('/admin/product/new')}>새 챌린지</button>
      </PageHead>
      <div className="admin-catalog">
        {db.content.products.map((product) => (
          <article className="admin-card admin-product" key={product.id}>
            {product.imageUrl
              ? <img src={assetUrl(product.imageUrl)} alt="" />
              : <div className="admin-cover-fallback" aria-hidden>{product.emoji || '운동'}</div>}
            <div className="admin-card-body">
              <div className="admin-pills">
                <StatusBadge status={product.status} />
                <span className="admin-badge">{product.category}</span>
              </div>
              <h3>{product.title}</h3>
              <p className="admin-price">{won(product.price)} <em>{product.days.length}일</em></p>
              <button className="btn-line" type="button" onClick={() => navigate(`/admin/product/${product.id}`)}>템플릿 수정</button>
            </div>
          </article>
        ))}
        {db.content.products.length === 0 && <Empty>아직 챌린지가 없어요.</Empty>}
      </div>
    </>
  )
}

function ProductEditor({ productId }: { productId: string }) {
  const { db, saveProduct, deleteProduct } = useStore()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Product>(() => {
    if (productId === 'new') return blankProduct()
    const found = db.content.products.find((item) => item.id === productId)
    return found ? structuredClone(found) : blankProduct()
  })
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (productId === 'new') return
    const found = db.content.products.find((item) => item.id === productId)
    if (found) setDraft(structuredClone(found))
    // 다른 상품을 열 때만 초안을 다시 불러옵니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId])

  const patch = (partial: Partial<Product>) => setDraft((current) => ({ ...current, ...partial }))
  const imageUrl = draft.imageUrl || ''

  return (
    <div className="admin-editor">
      <PageHead kicker="판매" title="챌린지 템플릿" text="이름, 가격, 일차와 호흡을 고친 뒤 아래에 저장하면 이 브라우저 판매 화면에 바로 반영됩니다.">
        <button className="btn-line" type="button" onClick={() => navigate('/admin/products')}>목록</button>
      </PageHead>
      <section className="admin-section">
        <h2>기본 정보</h2>
      <label className="field"><span>이름</span><input value={draft.title} onChange={(event) => patch({ title: event.target.value })} /></label>
      <label className="field"><span>주소 슬러그</span><input value={draft.slug} onChange={(event) => patch({ slug: event.target.value.trim() })} /></label>
      <label className="field"><span>한 줄 인용</span><input value={draft.quote} onChange={(event) => patch({ quote: event.target.value })} /></label>
      <label className="field"><span>부제</span><input value={draft.subtitle} onChange={(event) => patch({ subtitle: event.target.value })} /></label>
      <label className="field"><span>소개</span><textarea value={draft.description} onChange={(event) => patch({ description: event.target.value })} /></label>
      </section>
      <section className="admin-section">
        <h2>판매</h2>
      <div className="admin-pair">
        <label className="field"><span>판매가</span><input type="number" value={draft.price} onChange={(event) => patch({ price: Number(event.target.value) })} /></label>
        <label className="field"><span>정가 (없으면 비움)</span><input type="number" value={draft.compareAt ?? ''} onChange={(event) => patch({ compareAt: event.target.value === '' ? null : Number(event.target.value) })} /></label>
      </div>
      <div className="admin-pair">
        <label className="field">
          <span>상태</span>
          <select value={draft.status} onChange={(event) => patch({ status: event.target.value as Product['status'] })}>
            <option value="published">판매 중</option>
            <option value="coming_soon">준비 중</option>
            <option value="draft">숨김</option>
          </select>
        </label>
        <label className="field">
          <span>카테고리</span>
          <input list="category-list" value={draft.category} onChange={(event) => patch({ category: event.target.value })} />
          <datalist id="category-list">{db.content.categories.map((category) => <option key={category} value={category} />)}</datalist>
        </label>
      </div>
      </section>
      <section className="admin-section">
        <h2>카드</h2>
      <div className="admin-pair">
        <label className="field"><span>이모지</span><input value={draft.emoji} onChange={(event) => patch({ emoji: event.target.value })} /></label>
        <label className="field"><span>카드 색</span><input value={draft.accent} onChange={(event) => patch({ accent: event.target.value })} /></label>
      </div>
      <label className="field">
        <span>카드 사진 주소</span>
        <input
          value={imageUrl.startsWith('data:') ? '' : imageUrl}
          placeholder={imageUrl.startsWith('data:') ? '올린 사진이 들어 있어요' : 'https:// 또는 covers/photo.jpg'}
          onChange={(event) => patch({ imageUrl: event.target.value.trim() })}
        />
      </label>
      <div className="row-actions">
        <label className="btn-line">
          사진 올리기
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              void coverDataUrl(file).then((imageUrl) => patch({ imageUrl })).catch(() => setMessage('사진을 읽지 못했어요.'))
            }}
          />
        </label>
        {imageUrl && <button className="btn-line" type="button" onClick={() => patch({ imageUrl: '' })}>사진 지우기</button>}
      </div>
      {imageUrl && <img className="cover-preview" src={assetUrl(imageUrl)} alt="" />}
      <label className="field"><span>태그, 쉼표로 구분</span><input value={draft.tags.join(', ')} onChange={(event) => patch({ tags: event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean) })} /></label>
      </section>

      <section className="admin-section">
        <div className="admin-section-head">
          <h2>일차</h2>
          <button className="btn-line" type="button" onClick={() => patch({ days: [...draft.days, { day: draft.days.length + 1, title: `${draft.days.length + 1}일차`, summary: '', templateId: db.content.templates[0]?.id ?? 'tpl-check', movements: [{ id: `m_${Date.now()}`, name: '오늘의 동작', videoUrl: '', description: '', practice: '' }] }] })}>일차 추가</button>
        </div>
      {draft.days.map((day, dayIndex) => (
        <section className="day-edit" key={`${day.day}-${dayIndex}`}>
          <div className="day-edit-head">
            <span className="day-index">{dayIndex + 1}</span>
            <strong>{day.title || `${dayIndex + 1}일차`}</strong>
            <div className="row-actions">
              <button className="btn-line" type="button" onClick={() => navigate(`/preview/${draft.id}/${dayIndex + 1}`)}>미리보기</button>
              <button className="btn-line" type="button" onClick={() => moveDay(dayIndex, -1)}>위로</button>
              <button className="btn-line" type="button" onClick={() => moveDay(dayIndex, 1)}>아래로</button>
              <button className="btn-danger" type="button" onClick={() => patch({ days: draft.days.filter((_, index) => index !== dayIndex).map(renumber) })}>삭제</button>
            </div>
          </div>
          <label className="field"><span>동작 묶음 이름</span><input value={day.title} onChange={(event) => updateDay(dayIndex, { title: event.target.value })} /></label>
          <label className="field"><span>한 줄 요약</span><input value={day.summary} onChange={(event) => updateDay(dayIndex, { summary: event.target.value })} /></label>
          <label className="field">
            <span>인증 템플릿</span>
            <select value={day.templateId || db.content.templates[0]?.id || ''} onChange={(event) => updateDay(dayIndex, { templateId: event.target.value })}>
              {db.content.templates.map((template) => (
                <option key={template.id} value={template.id}>{template.name === proofLabel(template.proof) ? template.name : `${template.name} · ${proofLabel(template.proof)}`}</option>
              ))}
            </select>
          </label>
          {day.movements.map((movement, movementIndex) => (
            <div key={movement.id} className="move-edit">
              <p className="move-index">동작 {movementIndex + 1}</p>
              <label className="field"><span>동작 이름</span><input value={movement.name} onChange={(event) => updateMovement(dayIndex, movementIndex, { name: event.target.value })} /></label>
              <label className="field"><span>유튜브, 비메오, mp4 주소</span><input value={movement.videoUrl} onChange={(event) => updateMovement(dayIndex, movementIndex, { videoUrl: event.target.value })} /></label>
              <label className="field"><span>영상 아래 설명</span><textarea value={movement.description} onChange={(event) => updateMovement(dayIndex, movementIndex, { description: event.target.value })} /></label>
              <label className="field"><span>직접 따라 하기</span><textarea value={movement.practice} onChange={(event) => updateMovement(dayIndex, movementIndex, { practice: event.target.value })} /></label>
              <div className="breath-edit">
                <div className="day-edit-head">
                  <strong>호흡</strong>
                  <button className="btn-line" type="button" onClick={() => updateMovement(dayIndex, movementIndex, { breath: [...(movement.breath ?? []), { kind: 'in', seconds: 4, beats: 1 }], breathSets: movement.breathSets ?? 3 })}>구간 추가</button>
                </div>
                {(movement.breath?.length ?? 0) > 0 && (
                  <label className="breath-sets-field"><span>세트</span><input type="number" min={1} value={movement.breathSets ?? 3} onChange={(event) => updateMovement(dayIndex, movementIndex, { breathSets: Math.max(1, Number(event.target.value) || 1) })} /></label>
                )}
                {(movement.breath ?? []).map((phase, phaseIndex) => (
                  <div className="breath-row" key={`${movement.id}-${phaseIndex}`}>
                    <select value={phase.kind} onChange={(event) => updateBreath(dayIndex, movementIndex, phaseIndex, { kind: event.target.value as BreathKind })}>
                      <option value="in">들숨</option>
                      <option value="hold">정지</option>
                      <option value="out">날숨</option>
                    </select>
                    <label className="breath-cut">
                      <input type="number" min={1} aria-label="초" value={phase.seconds} onChange={(event) => updateBreath(dayIndex, movementIndex, phaseIndex, { seconds: Math.max(1, Number(event.target.value) || 1) })} />
                      <span>초</span>
                    </label>
                    <label className="breath-cut">
                      <span>끊기</span>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        aria-label="끊어서 쉬는 횟수"
                        disabled={phase.kind === 'hold'}
                        value={phase.kind === 'hold' ? 1 : phase.beats ?? 1}
                        onChange={(event) => updateBreath(dayIndex, movementIndex, phaseIndex, { beats: Math.min(8, Math.max(1, Number(event.target.value) || 1)) })}
                      />
                    </label>
                    <button className="btn-danger" type="button" onClick={() => updateMovement(dayIndex, movementIndex, { breath: (movement.breath ?? []).filter((_, index) => index !== phaseIndex) })}>삭제</button>
                  </div>
                ))}
                {(movement.breath?.length ?? 0) > 0 && (
                  <p className="breath-hint">끊기 1은 그 시간 동안 한 번에 쉽니다. 4로 두면 들숨이나 날숨을 네 번 끊어서 쉬고, 원이 그 횟수만큼 나뉘어 움직입니다.</p>
                )}
                {!movement.breath?.length && (
                  <button className="btn-line" type="button" onClick={() => updateMovement(dayIndex, movementIndex, { breath: [{ kind: 'in', seconds: 7, beats: 2 }, { kind: 'hold', seconds: 2 }, { kind: 'out', seconds: 8 }], breathSets: 3 })}>7초 들숨, 2초 정지, 8초 날숨 · 3세트</button>
                )}
              </div>
              <button className="btn-danger" type="button" onClick={() => updateDay(dayIndex, { movements: day.movements.filter((_, index) => index !== movementIndex) })}>동작 삭제</button>
            </div>
          ))}
          <button className="btn-line" type="button" onClick={() => updateDay(dayIndex, { movements: [...day.movements, { id: `m_${Date.now()}`, name: '새 동작', videoUrl: '', description: '', practice: '' }] })}>동작 추가</button>
        </section>
      ))}
      </section>
      <div className="admin-save">
        {message ? <p className={message === '저장했어요. 이 브라우저 판매 화면에 바로 반영돼요.' ? 'ok' : 'error'}>{message}</p> : <span className="admin-meta">저장하면 이 브라우저에 바로 반영됩니다.</span>}
        <div className="row-actions">
          <button className="btn-primary" type="button" onClick={() => {
            const result = saveProduct(draft)
            setMessage(result.ok ? '저장했어요. 이 브라우저 판매 화면에 바로 반영돼요.' : result.error)
            if (result.ok && productId === 'new') navigate(`/admin/product/${draft.id}`)
          }}>저장</button>
          {productId !== 'new' && (
            <button className="btn-danger" type="button" onClick={() => {
              const result = deleteProduct(draft.id)
              if (!result.ok) setMessage(result.error)
              else navigate('/admin/products')
            }}>삭제</button>
          )}
        </div>
      </div>
    </div>
  )

  function updateDay(index: number, partial: Partial<Product['days'][number]>) {
    setDraft((current) => ({
      ...current,
      days: current.days.map((day, dayIndex) => dayIndex === index ? { ...day, ...partial } : day),
    }))
  }
  function updateMovement(dayIndex: number, movementIndex: number, partial: Partial<Product['days'][number]['movements'][number]>) {
    setDraft((current) => ({
      ...current,
      days: current.days.map((day, index) => index === dayIndex ? {
        ...day,
        movements: day.movements.map((movement, inner) => inner === movementIndex ? { ...movement, ...partial } : movement),
      } : day),
    }))
  }
  function updateBreath(dayIndex: number, movementIndex: number, phaseIndex: number, partial: Partial<BreathPhase>) {
    setDraft((current) => ({
      ...current,
      days: current.days.map((day, index) => index === dayIndex ? {
        ...day,
        movements: day.movements.map((movement, inner) => inner === movementIndex ? {
          ...movement,
          breath: (movement.breath ?? []).map((phase, cursor) => cursor === phaseIndex ? { ...phase, ...partial } : phase),
        } : movement),
      } : day),
    }))
  }
  function moveDay(index: number, direction: -1 | 1) {
    setDraft((current) => {
      const next = current.days.slice()
      const target = index + direction
      if (target < 0 || target >= next.length) return current
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return { ...current, days: next.map(renumber) }
    })
  }
}

function Orders() {
  const { db, refundOrder, extendDeadline } = useStore()
  return (
    <>
      <PageHead kicker="판매" title="주문" text="결제일, 환불, 시작 마감을 한 표에서 봅니다." />
      <div className="table-wrap orders-table">
        <table>
          <thead><tr><th>번호</th><th>회원</th><th>챌린지</th><th>금액</th><th>상태</th><th>결제일</th><th>시작 마감</th><th></th></tr></thead>
          <tbody>
            {db.orders.map((order) => {
              const user = db.users.find((item) => item.id === order.userId)
              const product = db.content.products.find((item) => item.id === order.productId)
              const enrollment = db.enrollments.find((item) => item.orderId === order.id)
              return (
                <tr key={order.id}>
                  <td className="order-no"><strong>{order.no}</strong><br /><span className="faint">{order.couponCode || '쿠폰 없음'}</span></td>
                  <td className="order-who">{user?.name}<br /><span className="faint">{user ? formatPhone(user.phone) : ''}</span></td>
                  <td>{product?.title}</td>
                  <td className="order-money">{won(order.amount)}{order.discount ? <span className="faint"><br />-{won(order.discount)}</span> : ''}</td>
                  <td>
                    <span className={`admin-badge ${order.status === 'paid' ? 'is-paid' : 'is-refund'}`}>{order.status === 'paid' ? '결제' : '환불'}</span>
                    <span className="faint">{order.method === 'card' ? '카드' : order.method === 'free' ? '무료' : order.method === 'demo' ? '데모' : order.method}</span>
                  </td>
                  <td className="pay-when">{(() => {
                    const [day, time] = shortWhen(order.createdAt || order.purchasedOn).split(' ')
                    return <><strong>{day}</strong>{time && <span className="faint">{time}</span>}</>
                  })()}</td>
                  <td>
                    {enrollment && (
                      <input type="date" value={enrollment.startDeadline} onChange={(event) => extendDeadline(enrollment.id, event.target.value)} />
                    )}
                    <div className="faint">시작 {enrollment?.startDate ?? '미정'} · {enrollment?.notifyTime}</div>
                  </td>
                  <td>{order.status === 'paid' && <button className="btn-danger" type="button" onClick={() => {
                    void (async () => {
                      try {
                        await api('/api/admin/refund', { method: 'POST', body: JSON.stringify({ orderId: order.id }) })
                      } catch (reason) {
                        if (order.paymentKey || order.method === 'card') {
                          window.alert(reason instanceof Error ? reason.message : '환불에 실패했어요.')
                          return
                        }
                      }
                      refundOrder(order.id)
                    })()
                  }}>환불</button>}</td>
                </tr>
              )
            })}
            {db.orders.length === 0 && <tr><td colSpan={8}><Empty>아직 주문이 없어요.</Empty></td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}

const PROOF_OPTIONS: Array<[ProofKind, string]> = [
  ['check', '확인 체크'],
  ['note', '한 줄 기록'],
  ['count', '반복 횟수'],
  ['photo', '사진'],
]

function proofLabel(kind: ProofKind) {
  return PROOF_OPTIONS.find((item) => item[0] === kind)?.[1] ?? kind
}

function proofTone(kind: ProofKind) {
  if (kind === 'check') return 'is-paid'
  if (kind === 'note') return 'is-soon'
  if (kind === 'count') return 'is-count'
  return 'is-draft'
}

function Templates() {
  const { db, saveTemplate, deleteTemplate } = useStore()
  const blank = (): ProofTemplate => ({ id: `tpl_${Date.now()}`, name: '', proof: 'check', label: '', hint: '' })
  const [draft, setDraft] = useState<ProofTemplate>(blank)
  const [message, setMessage] = useState('')
  return (
    <>
      <PageHead kicker="판매" title="인증 템플릿" text="일차마다 인증 방식을 고릅니다. 확인 체크, 한 줄 기록, 반복 횟수, 사진 중에서 고르고 고객 문구는 템플릿마다 바꿉니다." />
      <div className="admin-split-layout">
        <section className="admin-section">
          <h2>{draft.name ? '템플릿 수정' : '새 템플릿'}</h2>
          <label className="field"><span>템플릿 이름</span><input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
          <label className="field">
            <span>인증 방식</span>
            <select value={draft.proof} onChange={(event) => setDraft({ ...draft, proof: event.target.value as ProofKind })}>
              {PROOF_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label className="field"><span>고객에게 보일 문구</span><input value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value })} /></label>
          <label className="field"><span>안내 문장</span><textarea value={draft.hint} onChange={(event) => setDraft({ ...draft, hint: event.target.value })} /></label>
          {message && <p className={message === '저장했어요.' ? 'ok' : 'error'}>{message}</p>}
          <div className="row-actions">
            <button className="btn-primary" type="button" onClick={() => {
              const result = saveTemplate(draft)
              setMessage(result.ok ? '저장했어요.' : result.error)
              if (result.ok) setDraft(blank())
            }}>템플릿 저장</button>
            <button className="btn-line" type="button" onClick={() => { setDraft(blank()); setMessage('') }}>새로 만들기</button>
          </div>
        </section>
        <div className="admin-catalog">
          {db.content.templates.map((template) => (
            <article className={`admin-card ${draft.id === template.id ? 'is-current' : ''}`} key={template.id}>
              <span className={`admin-badge ${proofTone(template.proof)}`}>{proofLabel(template.proof)}</span>
              <h3>{template.name}</h3>
              <p className="admin-quote">{template.label}</p>
              <p className="muted">{template.hint}</p>
              <div className="row-actions">
                <button className="btn-line" type="button" onClick={() => { setDraft(template); setMessage('') }}>수정</button>
                <button className="btn-danger" type="button" onClick={() => {
                  const result = deleteTemplate(template.id)
                  setMessage(result.ok ? '저장했어요.' : result.error)
                }}>삭제</button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  )
}

function Coupons() {
  const { db, saveCoupon, deleteCoupon } = useStore()
  const [draft, setDraft] = useState<Coupon>(blankCoupon())
  const [message, setMessage] = useState('')
  return (
    <>
      <PageHead kicker="판매" title="쿠폰" text="코드, 할인, 만료와 적용 챌린지를 정합니다." />
      <section className="admin-section">
        <label className="field"><span>코드</span><input value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value.toUpperCase() })} /></label>
        <div className="admin-pair">
          <label className="field">
            <span>종류</span>
            <select value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value as Coupon['type'] })}>
              <option value="percent">퍼센트</option>
              <option value="amount">정액</option>
            </select>
          </label>
          <label className="field"><span>값</span><input type="number" value={draft.value} onChange={(event) => setDraft({ ...draft, value: Number(event.target.value) })} /></label>
        </div>
        <label className="field"><span>만료일</span><input type="date" value={draft.expiresOn} onChange={(event) => setDraft({ ...draft, expiresOn: event.target.value })} /></label>
        <label className="field"><span>최대 사용 (0이면 제한 없음)</span><input type="number" value={draft.maxUses} onChange={(event) => setDraft({ ...draft, maxUses: Number(event.target.value) })} /></label>
        <label className="check"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} /><span>사용</span></label>
        <label className="field">
          <span>적용 챌린지 (비우면 전체)</span>
          <select value={draft.productIds[0] ?? ''} onChange={(event) => setDraft({ ...draft, productIds: event.target.value ? [event.target.value] : [] })}>
            <option value="">전체</option>
            {db.content.products.map((product) => <option key={product.id} value={product.id}>{product.title}</option>)}
          </select>
        </label>
        {message && <p className={message === '저장했어요.' ? 'ok' : 'error'}>{message}</p>}
        <button className="btn-primary" type="button" onClick={() => {
          const result = saveCoupon(draft)
          setMessage(result.ok ? '저장했어요.' : result.error)
          if (result.ok) setDraft(blankCoupon())
        }}>쿠폰 저장</button>
      </section>
      <hr className="admin-rule" />
      <section className="admin-section">
        <div className="admin-section-head">
          <h2>등록된 쿠폰</h2>
          <span className="admin-meta">{db.content.coupons.length}개</span>
        </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>코드</th><th>할인</th><th>만료</th><th>사용</th><th></th></tr></thead>
          <tbody>
            {db.content.coupons.map((coupon) => (
              <tr key={coupon.id}>
                <td><strong>{coupon.code}</strong></td>
                <td>{coupon.type === 'percent' ? `${coupon.value}%` : won(coupon.value)}</td>
                <td>{coupon.expiresOn}</td>
                <td>
                  <span className={`admin-badge ${coupon.active ? 'is-paid' : 'is-draft'}`}>{coupon.active ? '사용' : '중지'}</span>
                  <span className="faint">{coupon.usedCount}{coupon.maxUses ? ` / ${coupon.maxUses}` : ' · 제한 없음'}</span>
                </td>
                <td>
                  <button className="btn-line" type="button" onClick={() => setDraft(coupon)}>수정</button>
                  <button className="btn-danger" type="button" onClick={() => deleteCoupon(coupon.id)}>삭제</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </section>
    </>
  )
}

function WeekReplies() {
  const { db, saveWeekComment } = useStore()
  const items = [...(db.weekComments ?? [])].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [note, setNote] = useState('')
  const waiting = items.filter((item) => !item.comment.trim()).length

  return (
    <>
      <PageHead
        kicker="알림"
        title="1주차 댓글"
        text="챌린지의 처음 7일을 마치면 이 목록에 알림이 들어와요. 7일보다 짧은 챌린지는 전체를 마친 때입니다. 여기서 적은 말은 그 회원의 알림과 내 챌린지로 전달됩니다."
      >
        <span className="admin-meta">댓글 대기 {waiting}</span>
      </PageHead>
      {items.length === 0 ? (
        <section className="admin-section">
          <Empty>아직 1주차를 마친 회원이 없어요.</Empty>
        </section>
      ) : (
        <div className="reply-list">
          {items.map((item) => {
            const member = db.users.find((entry) => entry.id === item.userId)
            const product = db.content.products.find((entry) => entry.id === item.productId)
            const value = drafts[item.id] ?? item.comment
            const sent = Boolean(item.comment.trim())
            return (
              <article className="reply-card" key={item.id}>
                <header>
                  <div>
                    <strong>{member?.name ?? '회원'}</strong>
                    <span>{member ? formatPhone(member.phone) : ''}</span>
                  </div>
                  <span className={`admin-badge ${sent ? 'is-paid' : 'is-soon'}`}>{sent ? '전달됨' : '댓글 대기'}</span>
                </header>
                <p className="faint">{product?.title ?? '챌린지'} · 1–{item.throughDay}일차 · {item.completedOn ? koDate(item.completedOn) : '날짜 없음'} 마침</p>
                <label className="field">
                  <span>이 회원에게 남길 말</span>
                  <textarea
                    maxLength={500}
                    value={value}
                    placeholder="1주차를 마친 몸 상태를 보고, 다음 주에 챙기면 좋은 말을 적어 주세요."
                    onChange={(event) => setDrafts((current) => ({ ...current, [item.id]: event.target.value }))}
                  />
                </label>
                <div className="row-actions">
                  <button
                    className="btn-primary"
                    type="button"
                    onClick={() => {
                      const result = saveWeekComment(item.id, value)
                      setNote(result.ok ? `${member?.name ?? '회원'}님에게 댓글을 보냈어요.` : result.error)
                    }}
                  >
                    {sent ? '댓글 수정' : '댓글 보내기'}
                  </button>
                  <span className="faint">{value.trim().length}/500{item.commentedAt ? ` · ${shortWhen(item.commentedAt)}` : ''}</span>
                </div>
              </article>
            )
          })}
        </div>
      )}
      {note && <p className="admin-meta">{note}</p>}
    </>
  )
}

const SEND_STATUS: { id: 'all' | SendStatus; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'missed', label: '미발송' },
  { id: 'unread', label: '안 읽음' },
  { id: 'read', label: '읽음' },
  { id: 'scheduled', label: '예정' },
]

function sendLabel(kind: 'daily' | 'remind-start' | 'done' | 'reply') {
  if (kind === 'remind-start') return '시작일'
  if (kind === 'done') return '완주'
  if (kind === 'reply') return '1주차'
  return '오늘 운동'
}

function sendBadge(status: SendStatus) {
  if (status === 'missed') return { text: '미발송', tone: 'is-refund' }
  if (status === 'unread') return { text: '안 읽음', tone: 'is-paid' }
  if (status === 'scheduled') return { text: '예정', tone: 'is-soon' }
  return { text: '읽음', tone: 'is-draft' }
}

function Alerts() {
  const { db, today, saveSettings } = useStore()
  const [daily, setDaily] = useState(db.settings.dailyTemplate)
  const [remind, setRemind] = useState(db.settings.remindTemplate)
  const [done, setDone] = useState(db.settings.doneTemplate)
  const [button, setButton] = useState(db.settings.buttonLabel)
  const [who, setWho] = useState('all')
  const [status, setStatus] = useState<(typeof SEND_STATUS)[number]['id']>('all')
  const minutes = useMemo(() => {
    const real = todayLocal()
    if (db.settings.simulatedToday && db.settings.simulatedToday !== real) return 23 * 60 + 59
    const now = new Date()
    return now.getHours() * 60 + now.getMinutes()
  }, [db.settings.simulatedToday])
  const records = useMemo(() => sendLedger({
    today,
    minutes,
    users: db.users,
    products: db.content.products,
    orders: db.orders,
    enrollments: db.enrollments,
    dailyTemplate: db.settings.dailyTemplate,
    remindTemplate: db.settings.remindTemplate,
    doneTemplate: db.settings.doneTemplate,
    buttonLabel: db.settings.buttonLabel,
  }, db.notifications), [db, today, minutes])
  const people = useMemo(() => {
    const ids = [...new Set(records.map((row) => row.userId))]
    return ids.map((id) => {
      const member = db.users.find((item) => item.id === id)
      const mine = records.filter((row) => row.userId === id)
      return {
        id,
        name: member?.name ?? '없는 회원',
        phone: member ? formatPhone(member.phone) : '',
        missed: mine.filter((row) => row.status === 'missed').length,
        unread: mine.filter((row) => row.status === 'unread').length,
        read: mine.filter((row) => row.status === 'read').length,
        scheduled: mine.filter((row) => row.status === 'scheduled').length,
      }
    }).sort((a, b) => (b.missed - a.missed) || (b.unread - a.unread) || a.name.localeCompare(b.name, 'ko'))
  }, [records, db.users])
  const counts = {
    all: records.length,
    missed: records.filter((row) => row.status === 'missed').length,
    unread: records.filter((row) => row.status === 'unread').length,
    read: records.filter((row) => row.status === 'read').length,
    scheduled: records.filter((row) => row.status === 'scheduled').length,
  }
  const shownPeople = who === 'all' ? people : people.filter((person) => person.id === who)

  return (
    <>
      <PageHead kicker="알림" title="알림톡" text="치환자 {name} {product} {day} {title} {time} {deadline}. 기본 문구에는 동작 이름을 넣지 않아서, 시작하기를 누른 뒤에 이름이 열립니다." />
      <div className="admin-templates">
        <label className="field admin-sheet"><span>일차 알림</span><textarea value={daily} onChange={(event) => setDaily(event.target.value)} /></label>
        <label className="field admin-sheet"><span>시작일 리마인드</span><textarea value={remind} onChange={(event) => setRemind(event.target.value)} /></label>
        <label className="field admin-sheet"><span>완주</span><textarea value={done} onChange={(event) => setDone(event.target.value)} /></label>
      </div>
      <section className="admin-section">
        <label className="field"><span>버튼 문구</span><input value={button} onChange={(event) => setButton(event.target.value)} /></label>
        <button className="btn-primary" type="button" onClick={() => saveSettings({ dailyTemplate: daily, remindTemplate: remind, doneTemplate: done, buttonLabel: button })}>문구 저장</button>
        <p className="muted">아침 알림톡은 고객이 고른 시각에 서버가 이 문구의 이름, 챌린지, 일차를 넣어 보냅니다. 카카오에 심사받은 템플릿과 치환자가 같아야 하고, 키가 없으면 발송 결과에 대기로 남습니다.</p>
      </section>
      <AdSend />
      <section className="admin-section">
        <div className="admin-section-head">
          <h2>발송 기록</h2>
          <span className="admin-meta">{counts.all}건</span>
        </div>
        <p className="send-lead">고객별로 모았습니다. 기록이 없는 아침은 미발송, 도착했지만 열지 않은 알림은 안 읽음입니다.</p>
        <div className="send-filters" role="tablist" aria-label="발송 상태">
          {SEND_STATUS.map((item) => (
            <button className={status === item.id ? 'on' : ''} key={item.id} type="button" onClick={() => setStatus(item.id)}>
              {item.label}<b>{counts[item.id]}</b>
            </button>
          ))}
        </div>
        <div className="send-people">
          <button className={who === 'all' ? 'on' : ''} type="button" onClick={() => setWho('all')}>
            <strong>전체 고객</strong>
            <span>{people.length}명</span>
          </button>
          {people.map((person) => (
            <button className={who === person.id ? 'on' : ''} key={person.id} type="button" onClick={() => setWho(person.id)}>
              <strong>{person.name}</strong>
              <span>{person.phone}</span>
              <em>
                {person.missed > 0 && <i className="is-missed">미발송 {person.missed}</i>}
                {person.unread > 0 && <i className="is-unread">안 읽음 {person.unread}</i>}
                {person.missed === 0 && person.unread === 0 && <i>읽음 {person.read}</i>}
              </em>
            </button>
          ))}
        </div>
        {shownPeople.length === 0 && <Empty>아직 발송할 알림이 없어요.</Empty>}
        {shownPeople.map((person) => {
          const rows = records.filter((row) => row.userId === person.id && (status === 'all' || row.status === status))
          if (rows.length === 0 && who === 'all') return null
          return (
            <section className="send-group" key={person.id}>
              <header>
                <div>
                  <strong>{person.name}</strong>
                  <span>{person.phone}</span>
                </div>
                <p>미발송 {person.missed} · 안 읽음 {person.unread} · 읽음 {person.read}{person.scheduled > 0 ? ` · 예정 ${person.scheduled}` : ''}</p>
              </header>
              {rows.length === 0 ? <Empty>이 상태의 기록이 없어요.</Empty> : (
                <div className="send-list">
                  {rows.map((row) => {
                    const badge = sendBadge(row.status)
                    return (
                      <article className={`is-${row.status}`} key={row.id}>
                        <div className="admin-log-top">
                          <strong>{row.title}</strong>
                          <span className={`admin-badge ${badge.tone}`}>{badge.text}</span>
                        </div>
                        <p className="faint">{sendLabel(row.kind)} · {shortWhen(row.at)}</p>
                        {row.status === 'missed' && <p className="send-gap">기록이 없어요. 아래는 그때 나갔어야 할 문구예요.</p>}
                        {row.status === 'scheduled' && <p className="send-gap">알림 시각 전이라 아직 나가지 않았어요.</p>}
                        <p className="admin-log-body">{row.body}</p>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
          )
        })}
        {who === 'all' && shownPeople.length > 0 && !records.some((row) => status === 'all' || row.status === status) && (
          <Empty>이 조건에 해당하는 기록이 없어요.</Empty>
        )}
      </section>
    </>
  )
}

function AdSend() {
  const { db } = useStore()
  const audience = db.users.filter((user) => user.consents.advertising)
  const [picked, setPicked] = useState<string[]>([])
  const [body, setBody] = useState('')
  const [channel, setChannel] = useState<'sms' | 'friend'>('sms')
  const [message, setMessage] = useState('')
  const [logs, setLogs] = useState<Delivery[]>([])

  const loadLogs = () => {
    void api<{ messages: Delivery[] }>('/api/admin/messages')
      .then((result) => setLogs(result.messages))
      .catch(() => setLogs([]))
  }

  useEffect(() => {
    loadLogs()
  }, [])

  return (
    <section className="admin-section">
      <div className="admin-section-head">
        <h2>광고 메시지</h2>
        <span className="admin-meta">동의한 {audience.length}명</span>
      </div>
      <p className="send-lead">이벤트와 혜택은 알림톡이 아니라 문자나 친구톡으로, 광고 수신에 동의한 사람에게만 갑니다.</p>
      <label className="field">
        <span>보내는 방법</span>
        <select value={channel} onChange={(event) => setChannel(event.target.value === 'friend' ? 'friend' : 'sms')}>
          <option value="sms">문자</option>
          <option value="friend">친구톡</option>
        </select>
      </label>
      <label className="field"><span>문구</span><textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder="이번 주 호흡 챌린지를 열었어요." /></label>
      <div className="ad-people">
        {audience.length === 0 && <p className="admin-empty">광고 수신에 동의한 회원이 아직 없어요.</p>}
        {audience.map((user) => (
          <label className="check" key={user.id}>
            <input
              type="checkbox"
              checked={picked.includes(user.id)}
              onChange={(event) => setPicked((current) => event.target.checked ? [...current, user.id] : current.filter((id) => id !== user.id))}
            />
            <span>{user.name} · {formatPhone(user.phone)}</span>
          </label>
        ))}
      </div>
      <div className="row-actions">
        <button className="btn-line" type="button" onClick={() => setPicked(audience.map((user) => user.id))}>동의한 사람 전체</button>
        <button className="btn-primary" type="button" onClick={() => {
          void (async () => {
            try {
              await api('/api/admin/ads', { method: 'POST', body: JSON.stringify({ userIds: picked, body, channel }) })
              setMessage('발송 요청을 기록했어요.')
              setBody('')
              loadLogs()
            } catch (reason) {
              setMessage(reason instanceof Error ? reason.message : '보내지 못했어요.')
            }
          })()
        }}>선택한 사람에게 보내기</button>
      </div>
      {message && <p className={message.includes('기록') ? 'ok' : 'error'}>{message}</p>}
      {logs.length > 0 && (
        <div className="ad-log">
          {logs.map((row) => (
            <article key={row.id}>
              <div className="admin-log-top">
                <strong>{row.name || '회원'} · {row.channel === 'alimtalk' ? '알림톡' : row.channel === 'friend' ? '친구톡' : '문자'}</strong>
                <span className={`admin-badge ${row.status === 'sent' ? 'is-paid' : row.status === 'failed' ? 'is-refund' : 'is-soon'}`}>
                  {row.status === 'sent' ? '발송' : row.status === 'failed' ? '실패' : '대기'}
                </span>
              </div>
              <p className="faint">{row.title} · {row.detail}</p>
              <p className="admin-log-body">{row.body}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

function SiteEditor() {
  const { db, saveSite } = useStore()
  const site = db.content.site
  const [banner, setBanner] = useState(site.banner)
  const [heroEyebrow, setHeroEyebrow] = useState(site.heroEyebrow)
  const [heroTitle, setHeroTitle] = useState(site.heroTitle)
  const [heroLead, setHeroLead] = useState(site.heroLead ?? '')
  const [heroSubtitle, setHeroSubtitle] = useState(site.heroSubtitle)
  const [contactEmail, setContactEmail] = useState(site.contactEmail)
  const [kakaoChannel, setKakaoChannel] = useState(site.kakaoChannel)
  const [business, setBusiness] = useState<BusinessProfile>(() => ({
    name: site.business?.name ?? '',
    representative: site.business?.representative ?? '',
    registrationNo: site.business?.registrationNo ?? '',
    mailOrderNo: site.business?.mailOrderNo ?? '',
    address: site.business?.address ?? '',
    phone: site.business?.phone ?? '',
    privacyOfficer: site.business?.privacyOfficer ?? '',
  }))
  const setBusinessField = (key: keyof BusinessProfile, value: string) => setBusiness((current) => ({ ...current, [key]: value }))
  const [faqs, setFaqs] = useState<Faq[]>(site.faqs)
  const [categories, setCategories] = useState(db.content.categories.join(', '))
  return (
    <>
      <PageHead kicker="사이트" title="사이트 문구" text="판매 페이지의 배너, 첫 화면, 질문과 하단 사업자 정보를 고칩니다." />
      <section className="admin-section">
        <h2>첫 화면</h2>
        <label className="field"><span>상단 배너</span><input value={banner} onChange={(event) => setBanner(event.target.value)} /></label>
        <label className="field"><span>히어로 작은 글</span><input value={heroEyebrow} onChange={(event) => setHeroEyebrow(event.target.value)} /></label>
        <label className="field"><span>히어로 제목 (줄바꿈은 \n)</span><textarea value={heroTitle} onChange={(event) => setHeroTitle(event.target.value)} /></label>
        <label className="field"><span>히어로 한 줄</span><input value={heroLead} onChange={(event) => setHeroLead(event.target.value)} /></label>
        <label className="field"><span>히어로 설명</span><textarea value={heroSubtitle} onChange={(event) => setHeroSubtitle(event.target.value)} /></label>
      </section>
      <section className="admin-section">
        <h2>하단 정보</h2>
        <p className="muted">통신판매 화면에 적는 항목입니다. 저장하면 모든 페이지 하단에 나옵니다. 비어 있는 항목은 고객에게 숨기고, 관리자로 볼 때만 미입력으로 보여요.</p>
        <div className="admin-pair">
          <label className="field"><span>상호</span><input value={business.name} onChange={(event) => setBusinessField('name', event.target.value)} /></label>
          <label className="field"><span>대표자</span><input value={business.representative} onChange={(event) => setBusinessField('representative', event.target.value)} /></label>
          <label className="field"><span>사업자등록번호</span><input value={business.registrationNo} onChange={(event) => setBusinessField('registrationNo', event.target.value)} placeholder="000-00-00000" /></label>
          <label className="field"><span>통신판매업 신고번호</span><input value={business.mailOrderNo} onChange={(event) => setBusinessField('mailOrderNo', event.target.value)} placeholder="제0000-지역-0000호" /></label>
          <label className="field"><span>전화번호</span><input value={business.phone} onChange={(event) => setBusinessField('phone', event.target.value)} /></label>
          <label className="field"><span>이메일</span><input value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} /></label>
          <label className="field"><span>개인정보 보호책임자</span><input value={business.privacyOfficer} onChange={(event) => setBusinessField('privacyOfficer', event.target.value)} /></label>
          <label className="field"><span>카카오톡 채널</span><input value={kakaoChannel} onChange={(event) => setKakaoChannel(event.target.value)} /></label>
        </div>
        <label className="field"><span>사업장 주소</span><input value={business.address} onChange={(event) => setBusinessField('address', event.target.value)} /></label>
      </section>
      <section className="admin-section">
        <h2>분류</h2>
        <label className="field"><span>카테고리, 쉼표로 구분</span><input value={categories} onChange={(event) => setCategories(event.target.value)} /></label>
      </section>
      <section className="admin-section">
        <div className="admin-section-head">
          <h2>질문</h2>
          <button className="btn-line" type="button" onClick={() => setFaqs([...faqs, { q: '', a: '' }])}>질문 추가</button>
        </div>
      {faqs.map((faq, index) => (
        <div className="move-edit" key={`${faq.q}-${index}`}>
          <p className="move-index">질문 {index + 1}</p>
          <label className="field"><span>질문</span><input value={faq.q} onChange={(event) => setFaqs(faqs.map((item, inner) => inner === index ? { ...item, q: event.target.value } : item))} /></label>
          <label className="field"><span>답</span><textarea value={faq.a} onChange={(event) => setFaqs(faqs.map((item, inner) => inner === index ? { ...item, a: event.target.value } : item))} /></label>
          <button className="btn-danger" type="button" onClick={() => setFaqs(faqs.filter((_, inner) => inner !== index))}>질문 삭제</button>
        </div>
      ))}
      </section>
      <div className="admin-save">
        <span className="admin-meta">판매 페이지 문구에 바로 반영됩니다.</span>
      <button className="btn-primary" type="button" onClick={() => saveSite({
        banner, heroEyebrow, heroTitle, heroLead, heroSubtitle, contactEmail, kakaoChannel, business, faqs,
        categories: categories.split(',').map((item) => item.trim()).filter(Boolean),
      })}>문구 저장</button>
      </div>
    </>
  )
}

function Settings() {
  const { db, saveSettings, exportJson, importJson, resetAll, adminLogout } = useStore()
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const tell = (text: string, bad = false) => {
    setMessage(text)
    setFailed(bad)
  }
  return (
    <>
      <PageHead kicker="사이트" title="설정" text="로그인 키, 관리자 비밀번호, 이 브라우저에 저장된 데이터를 다룹니다." />
      <p className="admin-callout">광고성 정보 수신은 선택 동의입니다. 이벤트와 혜택 안내는 동의한 사람에게만 보낼 수 있습니다. 아침 운동 알림은 구매한 챌린지의 알림이라 이 동의와 따로 갑니다.</p>
      <div className="admin-settings">
        <section className="admin-section">
          <h2>카카오 로그인</h2>
          <label className="field"><span>JavaScript 키</span><input value={db.settings.kakaoJsKey} onChange={(event) => saveSettings({ kakaoJsKey: event.target.value.trim() })} placeholder="카카오 개발자 앱의 JavaScript 키" /></label>
          <p className="muted">이 키는 카카오 창을 여는 공개 키입니다. 이름과 번호는 서버가 카카오에 다시 물어본 뒤 저장합니다. 결제 비밀키와 발송 비밀키는 서버 환경 변수에만 둡니다. 키가 비어 있으면 같은 동의 순서의 가입 화면을 씁니다.</p>
        </section>
        <section className="admin-section">
          <h2>관리자 비밀번호</h2>
          <label className="field"><span>새 비밀번호</span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <p className="muted">저장하면 이 비밀번호가 사이트 비밀번호가 됩니다. 대표와 직원도 다른 브라우저에서 이 비밀번호로 들어갑니다.</p>
          <button className="btn-line" type="button" onClick={() => {
            const next = password.trim()
            if (next.length < 8) {
              tell('비밀번호는 8자 이상으로 해 주세요.', true)
              return
            }
            void (async () => {
              const current = sessionStorage.getItem('bl-admin-password') || db.settings.adminPassword
              const bases = [...new Set([apiOrigin(), 'http://127.0.0.1:8787'].filter(Boolean))]
              let stored = false
              let reason: unknown
              for (const base of bases) {
                try {
                  await apiAt(base, '/api/admin/password', { method: 'POST', body: JSON.stringify({ password: next, current }) })
                  stored = true
                  break
                } catch (error) {
                  reason = error
                  const missing = !(error instanceof ApiError) || error.status === 404 || error.message === '요청이 거절됐어요.'
                  if (!missing) break
                }
              }
              if (!stored) stored = await publishLocalPassword(next)
              if (!stored) {
                tell(reason instanceof Error && reason.message !== '요청이 거절됐어요.' ? reason.message : '비밀번호를 사이트에 올리지 못했어요. 이 화면에서 한 번 더 저장해 주세요.', true)
                return
              }
              sessionStorage.setItem('bl-admin-password', next)
              saveSettings({ adminPassword: next })
              setPassword('')
              tell('비밀번호를 바꿨어요. 사이트에 올리는 중이에요. 잠시 뒤 다른 브라우저에서도 이 비밀번호로 들어갑니다.')
            })()
          }}>비밀번호 저장</button>
        </section>
        <section className="admin-section">
          <h2>데이터</h2>
          <p className="muted">상품 수정은 이 브라우저에 바로 보입니다. 깃허브 페이지의 다른 방문자에게도 보이게 하려면 전체 데이터를 내려받아 저장소의 시드에 반영한 뒤 다시 배포해야 합니다.</p>
          <div className="row-actions">
            <button className="btn-line" type="button" onClick={() => download('bodyliteracy-db.json', exportJson(), 'application/json')}>전체 데이터 내려받기</button>
            <label className="btn-line">
              데이터 불러오기
              <input type="file" accept="application/json" hidden onChange={async (event) => {
                const file = event.target.files?.[0]
                if (!file) return
                const result = importJson(await file.text())
                tell(result.ok ? '불러왔어요.' : result.error, !result.ok)
              }} />
            </label>
            <button className="btn-line" type="button" onClick={adminLogout}>로그아웃</button>
            <button className="btn-danger" type="button" onClick={() => {
              if (window.confirm('이 브라우저의 회원, 주문, 상품 수정을 샘플로 되돌릴까요?')) resetAll()
            }}>샘플로 초기화</button>
          </div>
        </section>
      </div>
      {message && <p className={failed ? 'error' : 'ok'}>{message}</p>}
    </>
  )
}

function lastDays(today: string, count: number) {
  return Array.from({ length: count }, (_, index) => {
    const day = addDays(today, index - (count - 1))
    return { day, label: `${Number(day.slice(5, 7))}.${Number(day.slice(8, 10))}` }
  })
}

function onDay(value: string, day: string) {
  return value.startsWith(day)
}

function enrollmentProgress(db: ReturnType<typeof useStore>['db']) {
  let waiting = 0
  let active = 0
  let done = 0
  for (const enrollment of db.enrollments) {
    const order = db.orders.find((item) => item.id === enrollment.orderId)
    if (order?.status !== 'paid') continue
    const total = db.content.products.find((product) => product.id === enrollment.productId)?.days.length ?? 0
    const finished = Object.keys(enrollment.completed).length
    if (!enrollment.startDate) waiting += 1
    else if (total > 0 && finished >= total) done += 1
    else active += 1
  }
  return { waiting, active, done }
}

function statusLabel(status: Product['status']) {
  if (status === 'published') return '판매 중'
  if (status === 'coming_soon') return '준비 중'
  return '숨김'
}

function StatusBadge({ status }: { status: Product['status'] }) {
  const tone = status === 'published' ? 'is-paid' : status === 'coming_soon' ? 'is-soon' : 'is-draft'
  return <span className={`admin-badge ${tone}`}>{statusLabel(status)}</span>
}

function coverDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const source = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      const max = 1400
      const scale = Math.min(1, max / Math.max(image.width, 1))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      const context = canvas.getContext('2d')
      if (!context) {
        URL.revokeObjectURL(source)
        reject(new Error('canvas'))
        return
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(source)
      resolve(canvas.toDataURL('image/jpeg', 0.82))
    }
    image.onerror = () => {
      URL.revokeObjectURL(source)
      reject(new Error('image'))
    }
    image.src = source
  })
}

function renumber(day: Product['days'][number], index: number) {
  return { ...day, day: index + 1 }
}

function toCsv(headers: string[], rows: string[][]) {
  const escape = (value: string) => `"${value.replaceAll('"', '""')}"`
  return `\uFEFF${[headers, ...rows].map((row) => row.map((cell) => escape(cell ?? '')).join(',')).join('\n')}`
}

function download(filename: string, text: string, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
