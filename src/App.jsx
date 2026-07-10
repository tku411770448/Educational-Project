import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import { StudentProvider } from './contexts/StudentContext'
import SelectPage          from './pages/SelectPage'
import UploadPage          from './pages/UploadPage'
import WaitingPage         from './pages/WaitingPage'
import ResultPage          from './pages/ResultPage'
import RebirthPage         from './pages/RebirthPage'
import BlurPage            from './pages/BlurPage'
import TeacherPage         from './pages/TeacherPage'
import TeacherLoginPage    from './pages/TeacherLoginPage'
import TeacherStudentsPage  from './pages/TeacherStudentsPage'
import TeacherAnswerKeysPage from './pages/TeacherAnswerKeysPage'
import TeacherAnswerKeyReviewPage from './pages/TeacherAnswerKeyReviewPage'
import BaselineUploadPage  from './pages/BaselineUploadPage'
import BaselineListPage    from './pages/BaselineListPage'
import BaselineDetailPage  from './pages/BaselineDetailPage'
import BaselineReportPage  from './pages/BaselineReportPage'
import BlueprintReviewPage from './pages/BlueprintReviewPage'
import ShopPage            from './pages/ShopPage'
import FridayEventPage     from './pages/FridayEventPage'
import RequireTeacherAuth  from './components/RequireTeacherAuth'
import './App.css'

function NavBar() {
  const location = useLocation()
  // 老師相關頁面和活動頁面隱藏導航
  if (location.pathname.startsWith('/teacher') || location.pathname === '/friday-event') return null
  return (
    <nav className="navbar">
      <Link to="/"             className="nav-link">🏠 首頁</Link>
      <Link to="/upload"       className="nav-link">📷 上傳</Link>
      <Link to="/shop"         className="nav-link">🛒 商店</Link>
      <Link to="/friday-event" className="nav-link">⚡ 活動</Link>
      <Link to="/teacher"      className="nav-link teacher-link">👨‍🏫 老師</Link>
    </nav>
  )
}

export default function App() {
  return (
    <StudentProvider>
      <BrowserRouter>
        <NavBar/>
        <Routes>
          <Route path="/"             element={<SelectPage/>}/>
          <Route path="/upload"       element={<UploadPage/>}/>
          <Route path="/waiting"      element={<WaitingPage/>}/>
          <Route path="/result"       element={<ResultPage/>}/>
          <Route path="/rebirth"      element={<RebirthPage/>}/>
          <Route path="/blur"         element={<BlurPage/>}/>
          <Route path="/teacher/login"    element={<TeacherLoginPage/>}/>
          <Route path="/teacher"          element={<RequireTeacherAuth><TeacherPage/></RequireTeacherAuth>}/>
          <Route path="/teacher/students"    element={<RequireTeacherAuth><TeacherStudentsPage/></RequireTeacherAuth>}/>
          <Route path="/teacher/answer-keys" element={<RequireTeacherAuth><TeacherAnswerKeysPage/></RequireTeacherAuth>}/>
          <Route path="/teacher/answer-keys/:id" element={<RequireTeacherAuth><TeacherAnswerKeyReviewPage/></RequireTeacherAuth>}/>
          <Route path="/teacher/baseline/upload" element={<RequireTeacherAuth><BaselineUploadPage/></RequireTeacherAuth>}/>
          <Route path="/teacher/baseline/list"   element={<RequireTeacherAuth><BaselineListPage/></RequireTeacherAuth>}/>
          <Route path="/teacher/baseline/report" element={<RequireTeacherAuth><BaselineReportPage/></RequireTeacherAuth>}/>
          <Route path="/teacher/baseline/:id"    element={<RequireTeacherAuth><BaselineDetailPage/></RequireTeacherAuth>}/>
          <Route path="/teacher/review"          element={<RequireTeacherAuth><BlueprintReviewPage/></RequireTeacherAuth>}/>
          <Route path="/shop"         element={<ShopPage/>}/>
          <Route path="/friday-event" element={<FridayEventPage/>}/>
        </Routes>
      </BrowserRouter>
    </StudentProvider>
  )
}
