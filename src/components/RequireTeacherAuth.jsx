import { Navigate, useLocation } from 'react-router-dom'
import { isTeacherLoggedIn } from '../lib/teacherAuth'

export default function RequireTeacherAuth({ children }) {
  const location = useLocation()
  if (!isTeacherLoggedIn()) {
    return <Navigate to="/teacher/login" state={{ from: location.pathname }} replace />
  }
  return children
}
