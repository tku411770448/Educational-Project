const TOKEN_KEY = 'teacher_token'

export function getTeacherToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setTeacherToken(token) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearTeacherToken() {
  localStorage.removeItem(TOKEN_KEY)
}

export function isTeacherLoggedIn() {
  return !!getTeacherToken()
}

export async function teacherFetch(url, options = {}) {
  const token = getTeacherToken()
  const res = await fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${token}`,
    },
  })
  if (res.status === 401) {
    clearTeacherToken()
  }
  return res
}
