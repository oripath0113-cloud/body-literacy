import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { assetUrl } from '../lib/media'
import { formatPhone, koDate, won } from '../lib/rules'
import { blankCoupon, blankProduct, useStore } from '../store'
import type { Coupon, Faq, Product, ProofKind, ProofTemplate } from '../types'

const NAV_GROUPS = [
  { label: '현황', items: [['dashboard', '대시보드']] },
  { label: '고객', items: [['members', '회원 DB']] },
  { label: '판매', items: [['products', '챌린지'], ['templates', '인증 템플릿'], ['orders', '주문'], ['coupons', '쿠폰']] },
  { label: '알림', items: [['alerts', '알림톡']] },
  { label: '사이트', items: [['site', '사이트 문구'], ['settings', '설정']] },
] as const

export function AdminPage() {
  const { db, adminLogin } = useStore()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  if (!db.adminSession) {
    return (
      <main className="login-card">
        <p className="eyebrow">바디문해력</p>
        <h1 className="serif">운영 관리</h1>
        <p className="muted">처음 비밀번호는 bodyliteracy 입니다. 들어간 뒤 설정에서 바꾸세요. 이 화면의 회원과 주문은 지금 브라우저에만 저장됩니다.</p>
        <label className="field"><span>비밀번호</span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        {error && <p className="error">{error}</p>}
        <button className="btn-primary full" type="button" style={{ marginTop: 14 }} onClick={() => {
          const result = adminLogin(password)
          if (!result.ok) setError(result.error)
        }}>들어가기</button>
      </main>
    )
  }
  return <Console />
}

function Console() {
  const location = useLocation()
  const navigate = useNavigate()
  const productId = location.pathname.match(/^\/admin\/product\/([^/]+)/)?.[1]
  const rawSection = productId ? 'product' : (location.pathname.split('/')[2] || 'dashboard')
  const section = rawSection === 'leads' ? 'dashboard' : rawSection
  const active = section === 'product' ? 'products' : section

  useEffect(() => {
    if (rawSection === 'leads') navigate('/admin', { replace: true })
  }, [rawSection, navigate])

  return (
    <div className="admin">
      <aside className="side">
        <button className="brand" type="button" onClick={() => navigate('/admin')}>
          <span className="brand-mark" aria-hidden><span /></span>
          운영 관리
        </button>
        <nav className="side-nav" aria-label="운영 메뉴">
          {NAV_GROUPS.map((group) => (
            <div className="side-group" key={group.label}>
              <p className="side-label">{group.label}</p>
              {group.items.map(([id, label]) => (
                <button key={id} className={active === id ? 'on' : ''} type="button" onClick={() => navigate(id === 'dashboard' ? '/admin' : `/admin/${id}`)}>
                  {label}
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
        {section === 'site' && <SiteEditor />}
        {section === 'settings' && <Settings />}
      </main>
    </div>
  )
}

function Dashboard() {
  const { db, today, saveSettings } = useStore()
  const paid = db.orders.filter((order) => order.status === 'paid')
  const revenue = paid.reduce((sum, order) => sum + order.amount, 0)
  const active = db.enrollments.filter((item) => {
    const order = db.orders.find((entry) => entry.id === item.orderId)
    return order?.status === 'paid' && item.startDate && Object.keys(item.completed).length < (db.content.products.find((product) => product.id === item.productId)?.days.length ?? 99)
  }).length
  const max = Math.max(1, ...db.content.categories.map((category) => countCategory(db, category).total))

  return (
    <>
      <h1 className="serif">대시보드</h1>
      <p className="muted">기준일 {koDate(today)}. 날짜를 바꾸면 놓친 일차와 알림을 미리 볼 수 있어요.</p>
      <label className="field" style={{ maxWidth: 280 }}>
        <span>날짜 시뮬레이션</span>
        <input type="date" value={db.settings.simulatedToday ?? ''} onChange={(event) => saveSettings({ simulatedToday: event.target.value || null })} />
      </label>
      <div className="stat-grid" style={{ marginTop: 16 }}>
        <article className="stat"><span>회원</span><b>{db.users.length}</b></article>
        <article className="stat"><span>결제 합계</span><b>{won(revenue)}</b></article>
        <article className="stat"><span>진행 중</span><b>{active}</b></article>
        <article className="stat"><span>제출 기록</span><b>{db.submissions.length}</b></article>
        <article className="stat"><span>오늘 알림</span><b>{db.notifications.filter((notice) => notice.createdAt.startsWith(today)).length}</b></article>
      </div>
      <h2>카테고리별 DB</h2>
      <div className="cards">
        {db.content.categories.map((category) => {
          const count = countCategory(db, category)
          return (
            <article className="member-card" key={category}>
              <strong>{category}</strong>
              <p className="muted">구매 회원 {count.buyers}</p>
              <div className="bar"><span style={{ width: `${(count.total / max) * 100}%` }} /></div>
            </article>
          )
        })}
      </div>
    </>
  )
}

function Members() {
  const { db, deleteUser } = useStore()
  const [query, setQuery] = useState('')
  const rows = db.users.filter((user) => `${user.name} ${user.phone} ${user.email}`.includes(query.trim()))
  return (
    <>
      <div className="product-top">
        <h1 className="serif">회원 DB</h1>
        <button className="btn-line" type="button" onClick={() => download('members.csv', toCsv(['이름', '전화', '이메일', '가입', '개인정보동의', '광고동의', '구매'], rows.map((user) => {
          const bought = db.orders.filter((order) => order.userId === user.id && order.status === 'paid').map((order) => db.content.products.find((product) => product.id === order.productId)?.title ?? order.productId)
          return [user.name, formatPhone(user.phone), user.email, user.createdAt, user.consents.privacy ? 'Y' : 'N', user.consents.advertising ? 'Y' : 'N', bought.join(' | ')]
        })))}>CSV 받기</button>
      </div>
      <input placeholder="이름, 번호 검색" value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="table-wrap" style={{ marginTop: 12 }}>
        <table>
          <thead><tr><th>이름</th><th>전화</th><th>동의</th><th>가입</th><th></th></tr></thead>
          <tbody>
            {rows.map((user) => (
              <tr key={user.id}>
                <td>{user.name}<br /><span className="faint">{user.email}</span></td>
                <td>{formatPhone(user.phone)}</td>
                <td>{user.consents.privacy ? '개인정보' : ''} {user.consents.advertising ? '광고' : ''}<br /><span className="faint">{user.consents.agreedAt}</span></td>
                <td>{user.createdAt}</td>
                <td><button className="btn-danger" type="button" onClick={() => deleteUser(user.id)}>삭제</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>몸 기록</h2>
      <button className="btn-line" type="button" onClick={() => download('submissions.csv', toCsv(['이름', '전화', '카테고리', '일차', '메모', '시각'], db.submissions.map((item) => {
        const user = db.users.find((entry) => entry.id === item.userId)
        return [user?.name ?? '', user?.phone ?? '', item.category, String(item.day), item.note.startsWith('data:image') ? '사진' : item.note, item.createdAt]
      })))}>제출 CSV</button>
      <div className="table-wrap" style={{ marginTop: 12 }}>
        <table>
          <thead><tr><th>회원</th><th>카테고리</th><th>일차</th><th>메모</th></tr></thead>
          <tbody>
            {db.submissions.map((item) => (
              <tr key={item.id}>
                <td>{db.users.find((user) => user.id === item.userId)?.name}</td>
                <td>{item.category}</td>
                <td>{item.day}</td>
                <td>{item.note.startsWith('data:image') ? <img className="proof-shot" src={item.note} alt="인증 사진" /> : (item.note || '-')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Products() {
  const { db } = useStore()
  const navigate = useNavigate()
  return (
    <>
      <div className="product-top">
        <h1 className="serif">챌린지</h1>
        <button className="btn-primary" type="button" onClick={() => navigate('/admin/product/new')}>새 챌린지</button>
      </div>
      <div className="cards">
        {db.content.products.map((product) => (
          <article className="member-card" key={product.id}>
            {product.imageUrl && <img className="cover-preview" src={assetUrl(product.imageUrl)} alt="" />}
            <span className="pill">{statusLabel(product.status)} · {product.category}</span>
            <h3>{product.title}</h3>
            <p className="muted">{product.days.length}일 · {won(product.price)}</p>
            <button className="btn-line" type="button" onClick={() => navigate(`/admin/product/${product.id}`)}>템플릿 수정</button>
          </article>
        ))}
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
    <div className="editor">
      <div className="product-top">
        <h1 className="serif">챌린지 템플릿</h1>
        <button className="text-btn" type="button" onClick={() => navigate('/admin/products')}>목록</button>
      </div>
      <label className="field"><span>이름</span><input value={draft.title} onChange={(event) => patch({ title: event.target.value })} /></label>
      <label className="field"><span>주소 슬러그</span><input value={draft.slug} onChange={(event) => patch({ slug: event.target.value.trim() })} /></label>
      <label className="field"><span>한 줄 인용</span><input value={draft.quote} onChange={(event) => patch({ quote: event.target.value })} /></label>
      <label className="field"><span>부제</span><input value={draft.subtitle} onChange={(event) => patch({ subtitle: event.target.value })} /></label>
      <label className="field"><span>소개</span><textarea value={draft.description} onChange={(event) => patch({ description: event.target.value })} /></label>
      <div className="split">
        <label className="field"><span>판매가</span><input type="number" value={draft.price} onChange={(event) => patch({ price: Number(event.target.value) })} /></label>
        <label className="field"><span>정가 (없으면 비움)</span><input type="number" value={draft.compareAt ?? ''} onChange={(event) => patch({ compareAt: event.target.value === '' ? null : Number(event.target.value) })} /></label>
      </div>
      <div className="split">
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
      <div className="split">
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

      {draft.days.map((day, dayIndex) => (
        <section className="day-edit" key={`${day.day}-${dayIndex}`}>
          <div className="product-top">
            <strong>{dayIndex + 1}일차</strong>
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
            <div key={movement.id} className="panel" style={{ marginTop: 10 }}>
              <label className="field"><span>동작 이름</span><input value={movement.name} onChange={(event) => updateMovement(dayIndex, movementIndex, { name: event.target.value })} /></label>
              <label className="field"><span>유튜브, 비메오, mp4 주소</span><input value={movement.videoUrl} onChange={(event) => updateMovement(dayIndex, movementIndex, { videoUrl: event.target.value })} /></label>
              <label className="field"><span>영상 아래 설명</span><textarea value={movement.description} onChange={(event) => updateMovement(dayIndex, movementIndex, { description: event.target.value })} /></label>
              <label className="field"><span>직접 따라 하기</span><textarea value={movement.practice} onChange={(event) => updateMovement(dayIndex, movementIndex, { practice: event.target.value })} /></label>
              <button className="btn-danger" type="button" onClick={() => updateDay(dayIndex, { movements: day.movements.filter((_, index) => index !== movementIndex) })}>동작 삭제</button>
            </div>
          ))}
          <button className="btn-line" type="button" style={{ marginTop: 8 }} onClick={() => updateDay(dayIndex, { movements: [...day.movements, { id: `m_${Date.now()}`, name: '새 동작', videoUrl: '', description: '', practice: '' }] })}>동작 추가</button>
        </section>
      ))}
      <button className="btn-line" type="button" onClick={() => patch({ days: [...draft.days, { day: draft.days.length + 1, title: `${draft.days.length + 1}일차`, summary: '', templateId: db.content.templates[0]?.id ?? 'tpl-check', movements: [{ id: `m_${Date.now()}`, name: '오늘의 동작', videoUrl: '', description: '', practice: '' }] }] })}>일차 추가</button>
      {message && <p className={message === '저장했어요. 이 브라우저 판매 화면에 바로 반영돼요.' ? 'ok' : 'error'}>{message}</p>}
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
      <h1 className="serif">주문</h1>
      <div className="table-wrap">
        <table>
          <thead><tr><th>번호</th><th>회원</th><th>챌린지</th><th>금액</th><th>상태</th><th>시작 마감</th><th></th></tr></thead>
          <tbody>
            {db.orders.map((order) => {
              const user = db.users.find((item) => item.id === order.userId)
              const product = db.content.products.find((item) => item.id === order.productId)
              const enrollment = db.enrollments.find((item) => item.orderId === order.id)
              return (
                <tr key={order.id}>
                  <td>{order.no}<br /><span className="faint">{order.couponCode}</span></td>
                  <td>{user?.name}<br />{user ? formatPhone(user.phone) : ''}</td>
                  <td>{product?.title}</td>
                  <td>{won(order.amount)}{order.discount ? ` (-${won(order.discount)})` : ''}</td>
                  <td>{order.status === 'paid' ? '결제' : '환불'} · {order.method}</td>
                  <td>
                    {enrollment && (
                      <input type="date" value={enrollment.startDeadline} onChange={(event) => extendDeadline(enrollment.id, event.target.value)} />
                    )}
                    <div className="faint">시작 {enrollment?.startDate ?? '미정'} · {enrollment?.notifyTime}</div>
                  </td>
                  <td>{order.status === 'paid' && <button className="btn-danger" type="button" onClick={() => refundOrder(order.id)}>환불</button>}</td>
                </tr>
              )
            })}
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

function Templates() {
  const { db, saveTemplate, deleteTemplate } = useStore()
  const blank = (): ProofTemplate => ({ id: `tpl_${Date.now()}`, name: '', proof: 'check', label: '', hint: '' })
  const [draft, setDraft] = useState<ProofTemplate>(blank)
  const [message, setMessage] = useState('')
  return (
    <>
      <h1 className="serif">인증 템플릿</h1>
      <p className="muted">챌린지 일차마다 이 목록에서 인증 방식을 고릅니다. 방식은 확인 체크, 한 줄 기록, 반복 횟수, 사진 중에서 고르고, 고객에게 보이는 문구는 템플릿마다 따로 바꿉니다.</p>
      <div className="panel editor">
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
          <button className="btn-line" type="button" onClick={() => setDraft(blank())}>새로 만들기</button>
        </div>
      </div>
      <div className="cards" style={{ marginTop: 16 }}>
        {db.content.templates.map((template) => (
          <article className="member-card" key={template.id}>
            <span className="pill">{proofLabel(template.proof)}</span>
            <h3>{template.name}</h3>
            <p>{template.label}</p>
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
    </>
  )
}

function Coupons() {
  const { db, saveCoupon, deleteCoupon } = useStore()
  const [draft, setDraft] = useState<Coupon>(blankCoupon())
  const [message, setMessage] = useState('')
  return (
    <>
      <h1 className="serif">쿠폰</h1>
      <div className="panel editor">
        <label className="field"><span>코드</span><input value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value.toUpperCase() })} /></label>
        <div className="split">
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
      </div>
      <div className="table-wrap" style={{ marginTop: 14 }}>
        <table>
          <thead><tr><th>코드</th><th>할인</th><th>만료</th><th>사용</th><th></th></tr></thead>
          <tbody>
            {db.content.coupons.map((coupon) => (
              <tr key={coupon.id}>
                <td>{coupon.code}</td>
                <td>{coupon.type === 'percent' ? `${coupon.value}%` : won(coupon.value)}</td>
                <td>{coupon.expiresOn}</td>
                <td>{coupon.usedCount}{coupon.maxUses ? ` / ${coupon.maxUses}` : ''} · {coupon.active ? '사용' : '중지'}</td>
                <td>
                  <button className="btn-line" type="button" onClick={() => setDraft(coupon)}>수정</button>
                  <button className="btn-danger" type="button" onClick={() => deleteCoupon(coupon.id)}>삭제</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Alerts() {
  const { db, saveSettings } = useStore()
  const [daily, setDaily] = useState(db.settings.dailyTemplate)
  const [remind, setRemind] = useState(db.settings.remindTemplate)
  const [done, setDone] = useState(db.settings.doneTemplate)
  const [button, setButton] = useState(db.settings.buttonLabel)
  return (
    <>
      <h1 className="serif">알림톡</h1>
      <p className="muted">치환자: {'{name} {product} {day} {title} {time} {deadline}'}. 기본 문구에는 동작 이름을 넣지 않아서, 사이트에서 시작하기를 누른 뒤에 이름이 열립니다.</p>
      <label className="field"><span>일차 알림</span><textarea value={daily} onChange={(event) => setDaily(event.target.value)} /></label>
      <label className="field"><span>시작일 리마인드</span><textarea value={remind} onChange={(event) => setRemind(event.target.value)} /></label>
      <label className="field"><span>완주</span><textarea value={done} onChange={(event) => setDone(event.target.value)} /></label>
      <label className="field"><span>버튼 문구</span><input value={button} onChange={(event) => setButton(event.target.value)} /></label>
      <button className="btn-primary" type="button" onClick={() => saveSettings({ dailyTemplate: daily, remindTemplate: remind, doneTemplate: done, buttonLabel: button })}>문구 저장</button>
      <h2>발송 기록</h2>
      <div className="cards">
        {db.notifications.map((notice) => (
          <article className="member-card" key={notice.id}>
            <strong>{notice.title}</strong>
            <p className="muted">{notice.createdAt} · {notice.read ? '읽음' : '안 읽음'}</p>
            <p style={{ whiteSpace: 'pre-wrap' }}>{notice.body}</p>
          </article>
        ))}
        {db.notifications.length === 0 && <p>아직 만들어진 알림이 없어요.</p>}
      </div>
    </>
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
  const [faqs, setFaqs] = useState<Faq[]>(site.faqs)
  const [categories, setCategories] = useState(db.content.categories.join(', '))
  return (
    <>
      <h1 className="serif">사이트 문구</h1>
      <label className="field"><span>상단 배너</span><input value={banner} onChange={(event) => setBanner(event.target.value)} /></label>
      <label className="field"><span>히어로 작은 글</span><input value={heroEyebrow} onChange={(event) => setHeroEyebrow(event.target.value)} /></label>
      <label className="field"><span>히어로 제목 (줄바꿈은 \n)</span><textarea value={heroTitle} onChange={(event) => setHeroTitle(event.target.value)} /></label>
      <label className="field"><span>히어로 한 줄</span><input value={heroLead} onChange={(event) => setHeroLead(event.target.value)} /></label>
      <label className="field"><span>히어로 설명</span><textarea value={heroSubtitle} onChange={(event) => setHeroSubtitle(event.target.value)} /></label>
      <label className="field"><span>문의 이메일</span><input value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} /></label>
      <label className="field"><span>카카오톡 채널</span><input value={kakaoChannel} onChange={(event) => setKakaoChannel(event.target.value)} /></label>
      <label className="field"><span>카테고리, 쉼표로 구분</span><input value={categories} onChange={(event) => setCategories(event.target.value)} /></label>
      {faqs.map((faq, index) => (
        <div className="panel" key={`${faq.q}-${index}`}>
          <label className="field"><span>질문</span><input value={faq.q} onChange={(event) => setFaqs(faqs.map((item, inner) => inner === index ? { ...item, q: event.target.value } : item))} /></label>
          <label className="field"><span>답</span><textarea value={faq.a} onChange={(event) => setFaqs(faqs.map((item, inner) => inner === index ? { ...item, a: event.target.value } : item))} /></label>
          <button className="btn-danger" type="button" onClick={() => setFaqs(faqs.filter((_, inner) => inner !== index))}>질문 삭제</button>
        </div>
      ))}
      <button className="btn-line" type="button" onClick={() => setFaqs([...faqs, { q: '', a: '' }])}>질문 추가</button>
      <button className="btn-primary" type="button" onClick={() => saveSite({
        banner, heroEyebrow, heroTitle, heroLead, heroSubtitle, contactEmail, kakaoChannel, faqs,
        categories: categories.split(',').map((item) => item.trim()).filter(Boolean),
      })}>문구 저장</button>
    </>
  )
}

function Settings() {
  const { db, saveSettings, exportJson, importJson, resetAll, adminLogout } = useStore()
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  return (
    <>
      <h1 className="serif">설정</h1>
      <p className="note">광고성 정보 수신 동의를 가입 필수로 두면 개인정보보호법과 정보통신망법상 문제가 될 수 있습니다. 출시 전에 선택 동의로 바꿀지 검토하세요. 지금은 요청대로 필수입니다.</p>
      <label className="field"><span>카카오 JavaScript 키</span><input value={db.settings.kakaoJsKey} onChange={(event) => saveSettings({ kakaoJsKey: event.target.value.trim() })} placeholder="카카오 개발자 앱의 JavaScript 키" /></label>
      <p className="muted">키를 넣고 카카오 개발자 콘솔에 이 사이트 도메인을 등록하면 실제 카카오 로그인으로 바뀝니다. 비어 있으면 같은 동의 순서의 가입 화면을 씁니다.</p>
      <label className="field"><span>관리자 비밀번호 바꾸기</span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      <button className="btn-line" type="button" onClick={() => {
        if (password.trim().length < 4) {
          setMessage('비밀번호는 4자 이상으로 해 주세요.')
          return
        }
        saveSettings({ adminPassword: password.trim() })
        setPassword('')
        setMessage('비밀번호를 바꿨어요.')
      }}>비밀번호 저장</button>
      <div className="row-actions" style={{ marginTop: 18 }}>
        <button className="btn-line" type="button" onClick={() => download('bodyliteracy-db.json', exportJson(), 'application/json')}>전체 데이터 내려받기</button>
        <label className="btn-line">
          데이터 불러오기
          <input type="file" accept="application/json" hidden onChange={async (event) => {
            const file = event.target.files?.[0]
            if (!file) return
            const result = importJson(await file.text())
            setMessage(result.ok ? '불러왔어요.' : result.error)
          }} />
        </label>
        <button className="btn-danger" type="button" onClick={() => {
          if (window.confirm('이 브라우저의 회원, 주문, 상품 수정을 샘플로 되돌릴까요?')) resetAll()
        }}>샘플로 초기화</button>
        <button className="btn-line" type="button" onClick={adminLogout}>로그아웃</button>
      </div>
      {message && <p className="ok">{message}</p>}
      <p className="muted">상품 수정은 이 브라우저에 바로 보입니다. 깃허브 페이지의 다른 방문자에게도 보이게 하려면 전체 데이터를 내려받아 저장소의 시드에 반영한 뒤 다시 배포해야 합니다.</p>
    </>
  )
}

function countCategory(db: ReturnType<typeof useStore>['db'], category: string) {
  const ids = new Set(db.content.products.filter((product) => product.category === category).map((product) => product.id))
  const buyers = new Set(db.enrollments.filter((item) => ids.has(item.productId)).map((item) => item.userId))
  return { buyers: buyers.size, total: buyers.size }
}

function statusLabel(status: Product['status']) {
  if (status === 'published') return '판매 중'
  if (status === 'coming_soon') return '준비 중'
  return '숨김'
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
