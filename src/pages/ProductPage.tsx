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
    <main className="wide page product-page">
      <button className="back" type="button" onClick={() => navigate('/')}>← 운동 목록</button>
      <div className="product-layout">
        {product.imageUrl
          ? <img className="hero-photo" src={assetUrl(product.imageUrl)} alt="" />
          : <div className="cover" style={{ background: product.accent }}>{product.emoji}</div>}
        <div className="product-copy">
          <span className="pill">{product.days.length}일 · {product.category}</span>
          <h1>{product.title}</h1>
          <p className="product-sub">{product.subtitle}</p>
          <p className="product-desc">{product.description}</p>
          <div className="product-offer">
            <div className="price">
              {product.compareAt && product.compareAt > product.price && <s>{won(product.compareAt)}</s>}
              <strong>{won(product.price)}</strong>
            </div>
            <span className="product-once">자동 결제 없음</span>
            {!coming && (
              <button
                className="btn-primary"
                type="button"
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
      </div>

      <section className="product-days">
        <header>
          <h2>이 운동의 일차</h2>
          <p>영상과 따라 하기는 해당 일차가 열린 뒤에만 볼 수 있어요.</p>
        </header>
        <ol className="day-list">
          {product.days.map((day) => (
            <li key={day.day}>
              <span className="num">{day.day}</span>
              <div>
                <strong>{day.title}</strong>
                <p>{day.summary}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {coming && (
        <form
          className="panel product-wait"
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
          <h2>열리면 알려 주세요</h2>
          <p className="product-desc">개인정보 수집은 필수예요. 광고 수신은 동의하지 않아도 신청할 수 있어요.</p>
          <label className="field"><span>이름</span><input value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="field"><span>휴대전화</span><input value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          <label className="field"><span>이메일 (선택)</span><input value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={privacy} onChange={(event) => setPrivacy(event.target.checked)} /><span>[필수] 개인정보 수집 및 이용에 동의합니다.</span></label>
          <label className="check"><input type="checkbox" checked={advertising} onChange={(event) => setAdvertising(event.target.checked)} /><span>[선택] 광고성 정보 수신에 동의합니다. 동의하지 않아도 신청할 수 있어요.</span></label>
          {message && <p className={message.includes('신청해') ? 'ok' : 'error'}>{message}</p>}
          <button className="btn-primary full" type="submit">사전 신청하기</button>
        </form>
      )}
    </main>
  )
}
