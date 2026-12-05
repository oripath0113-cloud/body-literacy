import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { CourseCard } from './HomePage'

export function BrowsePage() {
  const { db } = useStore()
  const navigate = useNavigate()
  const products = useMemo(
    () => db.content.products.filter((product) => product.status !== 'draft'),
    [db.content.products],
  )
  const categories = ['전체', ...new Set(products.map((item) => item.category))]
  const [category, setCategory] = useState('전체')
  const shown = category === '전체' ? products : products.filter((item) => item.category === category)

  return (
    <main className="browse-page">
      <div className="wrap-wide">
        <p className="section-kicker">둘러보기</p>
        <h1>요즘 어디가 제일 불편해요?</h1>
        <p className="browse-lead">챌린지만 모아 두었어요. 불편한 곳부터 고르면 됩니다.</p>
        <div className="chips" role="tablist" aria-label="운동 분류">
          {categories.map((item) => (
            <button
              key={item}
              className={item === category ? 'chip on' : 'chip'}
              type="button"
              role="tab"
              aria-selected={item === category}
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <p className="browse-empty">이 분류에는 아직 열린 챌린지가 없어요.</p>
        ) : (
          <div className="browse-grid">
            {shown.map((product) => (
              <CourseCard key={product.id} product={product} onOpen={() => navigate(`/c/${product.slug}`)} />
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
