import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { assetUrl } from '../lib/media'
import { won } from '../lib/rules'
import { useStore } from '../store'

export function ProductPage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { db, user, openAuth, addLead } = useStore()
  const product = db.content.products.find((item) => item.slug === slug)
  const [name, setName] = useState(user?.name ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [privacy, setPrivacy] = useState(false)
  const [advertising, setAdvertising] = useState(false)
  const [message, setMessage] = useState('')

  if (!product || product.status === 'draft') {
    return (
      <main className="wrap page">
        <h1>판매 중인 챌린지가 아니에요.</h1>
        <button className="btn-line" type="button" onClick={() => navigate('/')}>홈으로</button>
      </main>
    )
  }

  const coming = product.status === 'coming_soon'

  return (
    <main className="wide page">
      <button className="back" type="button" onClick={() => navigate('/')}>← 운동 목록</button>
      <div className="product-layout">
        {product.imageUrl
          ? <img className="hero-photo" src={assetUrl(product.imageUrl)} alt="" />
          : <div className="cover" style={{ background: product.accent }}>{product.emoji}</div>}
        <div>
          <span className="pill">{product.days.length}일 운동 · {product.category}</span>
          <h1>{product.title}</h1>
          <p className="lead" style={{ marginTop: 0 }}>{product.subtitle}</p>
          <p className="muted">{product.description}</p>
          <div className="price">
            {product.compareAt && product.compareAt > product.price && <s>{won(product.compareAt)}</s>}
            <strong>{won(product.price)}</strong>
            <span className="faint">자동 결제 없음</span>
          </div>
          {!coming && (
            <button
              className="btn-primary"
              type="button"
              style={{ marginTop: 18 }}
              onClick={() => {
                if (!user) {
                  openAuth(`/checkout/${product.slug}`)
                  return
                }
                navigate(`/checkout/${product.slug}`)
              }}
            >
              {user ? '구매하고 시작일 정하기' : '카카오로 로그인하고 구매하기'}
            </button>
          )}
        </div>
      </div>

      <section style={{ marginTop: 28 }}>
        <h2 style={{ fontSize: 28 }}>이 운동의 일차</h2>
        <p className="muted">영상과 따라 하기는 해당 일차가 열린 뒤에만 볼 수 있어요. 여기에는 이름과 한 줄만 둡니다.</p>
        <ol className="day-list">
          {product.days.map((day) => (
            <li key={day.day}>
              <span className="num">{day.day}</span>
              <span>
                <strong>{day.title}</strong>
                <br />
                <span className="muted">{day.summary}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {coming && (
        <form
          className="panel"
          style={{ marginTop: 20 }}
          onSubmit={(event) => {
            event.preventDefault()
            const result = addLead({
              name,
              phone,
              email,
              productId: product.id,
              category: product.category,
              privacy,
              advertising,
            })
            setMessage(result.ok ? '신청해 두었어요. 열리면 이 번호로 안내해요.' : result.error)
          }}
        >
          <h2 style={{ marginTop: 0 }}>열리면 알려 주세요</h2>
          <p className="muted">개인정보와 광고성 정보 수신에 동의해야 신청할 수 있어요.</p>
          <label className="field"><span>이름</span><input value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="field"><span>휴대전화</span><input value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          <label className="field"><span>이메일 (선택)</span><input value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={privacy} onChange={(event) => setPrivacy(event.target.checked)} /><span>[필수] 개인정보 수집 및 이용에 동의합니다.</span></label>
          <label className="check"><input type="checkbox" checked={advertising} onChange={(event) => setAdvertising(event.target.checked)} /><span>[필수] 광고성 정보 수신에 동의합니다.</span></label>
          {message && <p className={message.includes('신청해') ? 'ok' : 'error'}>{message}</p>}
          <button className="btn-primary full" type="submit" style={{ marginTop: 14 }}>사전 신청하기</button>
        </form>
      )}
    </main>
  )
}
