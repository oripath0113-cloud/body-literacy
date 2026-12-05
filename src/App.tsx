import { Route, Routes } from 'react-router-dom'
import { AuthModal } from './components/AuthModal'
import { MarketingShell } from './components/Shell'
import { AdminPage } from './pages/AdminPage'
import { BrowsePage } from './pages/BrowsePage'
import { HomePage } from './pages/HomePage'
import { LegalPage } from './pages/LegalPage'
import { AlertsPage, BasketPage, CheckoutPage, GoPage, MyPage, PayFail, PaySuccess, RecordsPage, SchedulePage } from './pages/MemberPages'
import { PlayerPage } from './pages/PlayerPage'
import { ProductPage } from './pages/ProductPage'

export function App() {
  return (
    <>
      <AuthModal />
      <Routes>
        <Route element={<MarketingShell />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/browse" element={<BrowsePage />} />
          <Route path="/c/:slug" element={<ProductPage />} />
          <Route path="/checkout/:slug" element={<CheckoutPage />} />
          <Route path="/pay/success" element={<PaySuccess />} />
          <Route path="/pay/fail" element={<PayFail />} />
          <Route path="/legal/:doc" element={<LegalPage />} />
          <Route path="/me" element={<MyPage />} />
          <Route path="/records" element={<RecordsPage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="/start/:enrollmentId" element={<SchedulePage />} />
          <Route path="/basket/:enrollmentId" element={<BasketPage />} />
        </Route>
        <Route path="/go/:enrollmentId" element={<GoPage />} />
        <Route path="/play/:enrollmentId/:day" element={<PlayerPage />} />
        <Route path="/preview/:productId/:day" element={<PlayerPage preview />} />
        <Route path="/admin/*" element={<AdminPage />} />
        <Route
          path="*"
          element={
            <main className="wrap page">
              <h1>페이지를 찾지 못했어요.</h1>
              <a href="#/">홈으로</a>
            </main>
          }
        />
      </Routes>
    </>
  )
}
